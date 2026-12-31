'use strict';
// annulus: nights from open_health drawn as a wavetable. Line height is heart rate,
// colour is sleep stage. All data comes from the local open_health dashboard through
// serve.py; nothing is sent anywhere else.

const STAGE = { 1: 'deep', 2: 'light', 3: 'rem', 4: 'awake' };
const NAME = { deep: 'deep', light: 'light', rem: 'REM', awake: 'awake', day: 'daytime' };
const LEVEL = { awake: 0, rem: 1, light: 2, deep: 3 };
const DOW = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MAX_NIGHTS = 21;
const GAP_S = 750; // two readings further apart than this are not joined by a line
const LIVE_SECONDS = 120;
const STALE_S = 30 * 60; // older than this when the page opens, and it syncs by itself
const MIN_NIGHT_S = 3 * 3600; // a shorter sleep is a nap, not a night

const $ = (id) => document.getElementById(id);
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hm = (min) => { const m = ((Math.round(min) % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
const dur = (sec) => { const m = Math.round(sec / 60); return Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'm'; };

const state = { nights: [], bins: [], tz: 0, summary: null, sel: 0, span: 'night', frac: 0.5, syncedAt: null, syncedHm: '', syncNote: '', autoSynced: false, sleeps: [] };

// ---------- data ----------

async function getJson(path) {
  const r = await fetch(path, { cache: 'no-store' });
  if (!r.ok) throw new Error(path + ' answered ' + r.status);
  return r.json();
}

function prepareNight(n, tz) {
  const codes = n.stages_full;
  const t0 = n.stages_t0_unix || n.start_unix;
  const epoch = (n.end_unix - t0) / codes.length;
  const [y, mo, d] = String(n.wake_ymd || '').split('-').map(Number);
  // local midnight at the start of the day the night ends on, as unix seconds
  const anchor = y ? Date.UTC(y, mo - 1, d) / 1000 - tz * 3600
    : Math.floor((n.end_unix + tz * 3600) / 86400) * 86400 - tz * 3600;
  // a night is named for the evening it began on, even when bedtime was after midnight
  const bedDay = new Date((n.start_unix + tz * 3600 - 12 * 3600) * 1000);
  const count = { deep: 0, light: 0, rem: 0, awake: 0 };
  codes.forEach((c) => { if (STAGE[c]) count[STAGE[c]]++; });
  // wakings: awake stretches of two minutes or more, away from the very start and end
  const wakes = [];
  for (let i = 0; i < codes.length;) {
    let j = i;
    while (j < codes.length && codes[j] === codes[i]) j++;
    if (codes[i] === 4 && (j - i) * epoch >= 120 && i * epoch > 300 && (codes.length - j) * epoch > 300) wakes.push(t0 + i * epoch);
    i = j;
  }
  const hr = ((n.series_t && n.series_t.hr) || []).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1])).map((p) => ({ t: p[0], v: p[1] }));
  const vals = hr.map((p) => p.v);
  return {
    start: n.start_unix, end: n.end_unix, anchor, hr, wakes, count, epoch,
    label: DOW[bedDay.getUTCDay()] + ' ' + bedDay.getUTCDate() + ' ' + MON[bedDay.getUTCMonth()],
    asleep: (codes.length - count.awake) * epoch,
    low: vals.length ? Math.round(Math.min(...vals)) : null,
    high: vals.length ? Math.round(Math.max(...vals)) : null,
    rhr: n.rhr, hrv: n.hrv_ms,
    estimated: n.staging_source === 'signals',
    stageAt(u) { const i = Math.floor((u - t0) / epoch); return i >= 0 && i < codes.length ? (STAGE[codes[i]] || 'day') : 'day'; },
    stageRuns() {
      const runs = [];
      codes.forEach((c, i) => { const s = STAGE[c]; const last = runs[runs.length - 1]; if (last && last.s === s) last.to = t0 + (i + 1) * epoch; else runs.push({ s, from: t0 + i * epoch, to: t0 + (i + 1) * epoch }); });
      return runs.filter((r) => r.s);
    },
  };
}

function prepare(summary, hourly) {
  const tz = Number(summary.tz) || 0;
  // open_health reports every staged sleep as a night. All of them keep their stages;
  // only sleeps of three hours or more get a line of their own in the wavetable (the
  // longer one where a day has two). The rest are naps, drawn inside the day they fall in.
  const sleeps = (summary.nights || []).filter((n) => n.stages_full && n.stages_full.length && n.start_unix && n.end_unix > n.start_unix)
    .sort((a, b) => a.start_unix - b.start_unix).map((n) => prepareNight(n, tz));
  const byDay = new Map();
  sleeps.filter((n) => n.end - n.start >= MIN_NIGHT_S).forEach((n) => {
    const held = byDay.get(n.anchor);
    if (!held || n.end - n.start > held.end - held.start) byDay.set(n.anchor, n);
  });
  const nights = [...byDay.values()].sort((a, b) => a.start - b.start).slice(-MAX_NIGHTS);
  const slot = ((hourly && hourly.minutes) || 5) * 60;
  const bins = ((hourly && hourly.bins) || []).filter((b) => Number.isFinite(b.median)).map((b) => ({ t: b.unix + slot / 2, v: b.median })).sort((a, b) => a.t - b.t);
  return { tz, nights, bins, sleeps };
}

// The stage at a moment, from whichever sleep covers it: a night or a nap.
function stageAny(u) {
  const s = state.sleeps.find((x) => u >= x.start && u < x.end);
  return s ? s.stageAt(u) : 'day';
}

// Sleeps other than the night itself that fall in the 24 hours around it.
function napsFor(n) {
  return state.sleeps.filter((x) => x !== n && x.end > n.anchor - 43200 && x.start < n.anchor + 43200 && !state.nights.includes(x));
}

// ---------- geometry shared by both charts ----------

function windowMin() {
  if (state.span === 'day') return { lo: -720, hi: 720, every: 240 };
  let lo = -120, hi = 540;
  state.nights.forEach((n) => {
    lo = Math.min(lo, Math.floor((n.start - n.anchor) / 3600) * 60);
    hi = Math.max(hi, Math.ceil((n.end - n.anchor) / 3600) * 60);
  });
  return { lo, hi, every: 120 };
}

function pointsFor(n, win) {
  if (state.span === 'night') return n.hr;
  const a = n.anchor + win.lo * 60, b = n.anchor + win.hi * 60;
  return state.bins.filter((p) => p.t >= a && p.t <= b);
}

function runsFor(n, win) {
  const pts = pointsFor(n, win), runs = [];
  let cur = null;
  for (let i = 0; i + 1 < pts.length; i++) {
    const p = pts[i], q = pts[i + 1];
    if (q.t - p.t > GAP_S) { cur = null; continue; }
    const key = stageAny((p.t + q.t) / 2);
    if (cur && cur.key === key) cur.pts.push(q);
    else { cur = { key, pts: [p, q] }; runs.push(cur); }
  }
  return runs;
}

function scale(win) {
  const vals = [];
  state.nights.forEach((n) => pointsFor(n, win).forEach((p) => vals.push(p.v)));
  if (!vals.length) return { lo: 40, hi: 80, ticks: [50, 60, 70] };
  vals.sort((a, b) => a - b);
  const at = (q) => vals[Math.round(q * (vals.length - 1))];
  let lo = Math.floor((at(0.01) - 2) / 10) * 10, hi = Math.ceil((at(0.99) + 2) / 10) * 10;
  if (hi - lo < 30) hi = lo + 30;
  const step = hi - lo > 50 ? 20 : 10, ticks = [];
  for (let v = lo + step; v < hi; v += step) ticks.push(v);
  return { lo, hi, ticks };
}

function mapper(n, win, sc, w, h, top) {
  const base = h - 3;
  return {
    base,
    x: (t) => ((t - n.anchor) / 60 - win.lo) / (win.hi - win.lo) * w,
    y: (v) => base - clamp((v - sc.lo) / (sc.hi - sc.lo), 0, 1) * (base - top),
  };
}

function runPaths(runs, m, opts) {
  let out = '';
  runs.forEach((r) => {
    const line = r.pts.map((p, i) => (i ? 'L' : 'M') + m.x(p.t).toFixed(1) + ' ' + m.y(p.v).toFixed(1)).join('');
    const x0 = m.x(r.pts[0].t).toFixed(1), x1 = m.x(r.pts[r.pts.length - 1].t).toFixed(1);
    const area = line + 'L' + x1 + ' ' + m.base + 'L' + x0 + ' ' + m.base + 'Z';
    const colour = css('--' + r.key);
    if (opts.occlude) out += `<path d="${area}" fill="${css('--bg')}"/>`;
    if (opts.fill) out += `<path d="${area}" fill="${colour}" opacity="${opts.fill}"/>`;
    out += `<path d="${line}" fill="none" stroke="${colour}" stroke-width="${opts.width}" stroke-linejoin="round" stroke-linecap="round" opacity="${opts.opacity}"/>`;
  });
  return out;
}

function timeAxis(win, w, y) {
  let out = '';
  for (let min = Math.ceil(win.lo / win.every) * win.every; min <= win.hi; min += win.every) {
    const x = (min - win.lo) / (win.hi - win.lo) * w;
    if (x > w - 28) continue;
    out += `<text x="${x.toFixed(1)}" y="${y}">${hm(min)}</text>`;
  }
  return out;
}

// ---------- the wavetable ----------

function drawTable() {
  const el = $('table'), N = state.nights.length, W = el.clientWidth;
  if (!W || !N) return;
  const win = windowMin(), sc = scale(win);
  const gutterL = 96, gutterR = 44, rh = 150;
  const dx = N > 1 ? Math.min(12, 140 / (N - 1)) : 0, step = N > 1 ? Math.min(34, 420 / (N - 1)) : 0;
  const rw = Math.max(120, W - gutterL - gutterR - dx * (N - 1));
  const H = rh + step * (N - 1) + 24;
  let out = '';
  state.nights.forEach((n, i) => {
    const sel = i === state.sel, front = i > state.sel;
    const gx = gutterL + (N - 1 - i) * dx, gy = i * step;
    const m = mapper(n, win, sc, rw, rh, 8);
    out += `<text class="pick${sel ? ' on' : ''}" data-i="${i}" x="0" y="${(gy + rh - 6).toFixed(1)}">${esc(n.label)}</text>`;
    out += `<g transform="translate(${gx.toFixed(1)} ${gy.toFixed(1)})">`;
    out += `<line x1="0" x2="${rw.toFixed(1)}" y1="${m.base}" y2="${m.base}" stroke="#3d3b36" opacity="${front ? 0.4 : 1}"/>`;
    out += runPaths(runsFor(n, win), m, { occlude: !front, fill: sel ? 0.28 : 0, width: sel ? 2.5 : 1.5, opacity: sel ? 1 : front ? 0.25 : 0.6 });
    if (sel) {
      sc.ticks.forEach((v) => {
        out += `<line x1="0" x2="${rw.toFixed(1)}" y1="${m.y(v).toFixed(1)}" y2="${m.y(v).toFixed(1)}" stroke="${css('--ink')}" opacity="0.16"/>`;
        out += `<text class="on" x="${(rw + 8).toFixed(1)}" y="${(m.y(v) + 3).toFixed(1)}">${v}</text>`;
      });
      out += `<text x="${(rw + 8).toFixed(1)}" y="${(m.y(sc.hi) + 3).toFixed(1)}">bpm</text>`;
    }
    out += '</g>';
  });
  out += `<g transform="translate(${gutterL} 0)">${timeAxis(win, rw, H - 4)}</g>`;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Heart rate through ${N} nights, coloured by sleep stage">${out}</svg>`;
}

// ---------- the selected night ----------

const DETAIL = { h: 220, hyp: 56 };

function drawDetail() {
  const el = $('detail'), n = state.nights[state.sel], W = el.clientWidth;
  if (!W || !n) return;
  const win = windowMin(), sc = scale(win), m = mapper(n, win, sc, W, DETAIL.h, 10);
  let out = '';
  sc.ticks.forEach((v) => {
    out += `<line x1="0" x2="${W}" y1="${m.y(v).toFixed(1)}" y2="${m.y(v).toFixed(1)}" stroke="${css('--grid')}"/>`;
    out += `<text x="0" y="${(m.y(v) - 5).toFixed(1)}">${v} bpm</text>`;
  });
  out += `<line x1="0" x2="${W}" y1="${m.base}" y2="${m.base}" stroke="${css('--rule')}"/>`;
  out += runPaths(runsFor(n, win), m, { fill: 0.22, width: 2.5, opacity: 1 });
  const top = DETAIL.h + 12;
  const shown = state.span === 'day' ? [n, ...napsFor(n)] : [n];
  shown.flatMap((x) => x.stageRuns()).forEach((r) => {
    const x0 = clamp(m.x(r.from), 0, W), x1 = clamp(m.x(r.to), 0, W);
    if (x1 > x0) out += `<rect x="${x0.toFixed(1)}" y="${top + LEVEL[r.s] * 14}" width="${Math.max(0.6, x1 - x0).toFixed(1)}" height="12" fill="${css('--' + r.s)}"/>`;
  });
  const H = top + DETAIL.hyp + 22;
  out += timeAxis(win, W, H - 4);
  out += `<line id="cursor" x1="0" x2="0" y1="0" y2="${top + DETAIL.hyp}" stroke="${css('--ink')}"/>`;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Heart rate and sleep stages for the night of ${esc(n.label)}">${out}</svg>`;
  drawCursor();
}

function drawCursor() {
  const n = state.nights[state.sel], line = document.getElementById('cursor'), W = $('detail').clientWidth;
  if (!n || !line) return;
  const win = windowMin(), min = win.lo + state.frac * (win.hi - win.lo), u = n.anchor + min * 60;
  line.setAttribute('x1', state.frac * W); line.setAttribute('x2', state.frac * W);
  let near = null;
  pointsFor(n, win).forEach((p) => { if (!near || Math.abs(p.t - u) < Math.abs(near.t - u)) near = p; });
  const reading = near && Math.abs(near.t - u) <= 360 ? Math.round(near.v) + ' bpm' : 'no reading';
  $('readout').innerHTML = `<span>at</span> ${hm(min)} · ${NAME[stageAny(u)]} · ${reading}`;
  $('time-range').value = Math.round(state.frac * 100);
}

function drawText() {
  const n = state.nights[state.sel];
  $('night-date').textContent = 'night of ' + n.label;
  $('night-asleep').textContent = dur(n.asleep);
  const first = n.wakes.length ? hm((n.wakes[0] - n.anchor) / 60) : '';
  $('night-line').textContent = !n.wakes.length ? 'Unbroken.'
    : n.wakes.length === 1 ? 'Mostly quiet. Up once, around ' + first + '.'
    : 'Up ' + n.wakes.length + ' times, the first around ' + first + '.';
  $('night-bed').textContent = hm((n.start - n.anchor) / 60) + ' → ' + hm((n.end - n.anchor) / 60);
  const rows = [
    ['in bed', dur(n.end - n.start)], ['deep', dur(n.count.deep * n.epoch)], ['rem', dur(n.count.rem * n.epoch)],
    ['light', dur(n.count.light * n.epoch)], ['awake', Math.round(n.count.awake * n.epoch / 60) + ' min'],
    ['heart rate asleep', n.low == null ? 'no reading' : n.low + '–' + n.high + ' bpm'],
    ['hrv', Number.isFinite(n.hrv) ? Math.round(n.hrv) + ' ms' : 'no reading'],
  ];
  napsFor(n).forEach((x) => rows.push(['nap', hm((x.start - x.anchor) / 60) + ' → ' + hm((x.end - x.anchor) / 60) + ' · ' + dur(x.asleep) + ' asleep']));
  // open_health says when stages come from its own estimate instead of Oura's model
  $('stage-note').hidden = !(n.estimated || napsFor(n).some((x) => x.estimated));
  $('stats').innerHTML = rows.map((r) => `<div><dt>${r[0]}</dt><dd>${esc(r[1])}</dd></div>`).join('');
  $('night-range').max = state.nights.length - 1;
  $('night-range').value = state.sel;
  $('prev').disabled = state.sel === 0;
  $('next').disabled = state.sel === state.nights.length - 1;
  const N = state.nights.length;
  $('table-note').textContent = (N === 1 ? 'One night so far. ' : N + ' nights. ') + 'Scroll over the wave, or use the arrow keys, to move through them.';
  bars('trend-rhr', 'trend-rhr-note', (x) => x.rhr, 'bpm');
  bars('trend-hrv', 'trend-hrv-note', (x) => x.hrv, 'ms');
}

function bars(id, noteId, get, unit) {
  const vals = state.nights.map(get), ok = vals.filter(Number.isFinite);
  const lo = Math.min(...ok), hi = Math.max(...ok);
  $(id).innerHTML = vals.map((v, i) => {
    const h = !Number.isFinite(v) ? 0 : hi === lo ? 60 : 20 + (v - lo) / (hi - lo) * 80;
    return `<i class="${i === state.sel ? 'on' : ''}" style="height:${h.toFixed(0)}%"></i>`;
  }).join('');
  const v = vals[state.sel];
  $(noteId).textContent = Number.isFinite(v) ? 'This night: ' + Math.round(v) + ' ' + unit + '. The white bar is the night you have open.' : 'No reading for this night.';
}

function drawAll() { if (!state.nights.length) return; drawText(); drawTable(); drawDetail(); }

function pick(i) {
  const to = clamp(i, 0, state.nights.length - 1);
  if (to === state.sel) return;
  state.sel = to;
  drawAll();
}

// ---------- header, today ----------

function drawHeader() {
  const s = state.summary, d = s.device || {};
  $('device').textContent = [Number.isFinite(d.battery_pct) ? 'battery ' + d.battery_pct + '%' : '', d.firmware ? 'firmware ' + d.firmware : ''].filter(Boolean).join(' · ');
  // open_health reports how long ago the ring was last read; keep the moment itself so
  // the label stays true while the page sits open
  state.syncedAt = Number.isFinite(d.fresh_hours) ? (s.generated_at || Date.now() / 1000) - d.fresh_hours * 3600 : null;
  state.syncedHm = d.synced_hm || '';
  drawSynced();
  const today = new Date(Date.now() + state.tz * 3600e3).toISOString().slice(0, 10);
  const a = (s.activity_daily || {})[today];
  if (a && a.steps > 0) {
    $('steps').textContent = 'About ' + Math.round(a.steps).toLocaleString('en-US') + ' steps.';
    const km = Number.isFinite(a.distance_m) ? (a.distance_m / 1000).toFixed(1) + ' km, ' : '';
    const kcal = Number.isFinite(a.active_kcal) ? Math.round(a.active_kcal) + ' active kcal, ' : '';
    $('steps-note').textContent = 'Estimated from how active you were, not counted. ' + km + kcal + 'as of the last sync.';
  } else {
    $('steps').textContent = 'Nothing yet.';
    $('steps-note').textContent = 'No activity has been synced for today.';
  }
}

function syncAge() { return state.syncedAt == null ? Infinity : Date.now() / 1000 - state.syncedAt; }

function drawSynced() {
  let text = 'never synced';
  if (state.syncedAt != null) {
    const h = syncAge() / 3600;
    const ago = h < 1 / 60 ? 'just now' : (h < 1 ? Math.round(h * 60) + ' min' : h < 48 ? Math.round(h) + ' h' : Math.round(h / 24) + ' days') + ' ago';
    text = 'last synced ' + ago + (h < 24 && state.syncedHm ? ' · ' + state.syncedHm : '');
  }
  $('synced').textContent = (state.syncNote ? state.syncNote + ' · ' : '') + text;
}

// ---------- loading ----------

function showEmpty(title, text, cmd) {
  $('app').hidden = true; $('empty').hidden = false;
  $('empty-title').textContent = title; $('empty-text').textContent = text;
  $('empty-cmd').hidden = !cmd; $('empty-cmd').textContent = cmd || '';
}

async function load() {
  let summary, hourly;
  try {
    [summary, hourly] = await Promise.all([getJson('/api/summary'), getJson('/api/hourly-hr?minutes=5&days=0').catch(() => null)]);
  } catch (e) {
    return showEmpty('open_health is not answering.', 'annulus reads its data from the open_health dashboard, which needs to be running on this computer.', 'cd ~/open_health && ./target/release/oura --key-file <your key file> dashboard');
  }
  const p = prepare(summary, hourly);
  const keep = state.nights[state.sel] && state.nights[state.sel].start;
  const wasLatest = state.sel === state.nights.length - 1; // then follow a newly synced night
  Object.assign(state, { summary, tz: p.tz, nights: p.nights, bins: p.bins, sleeps: p.sleeps });
  drawHeader();
  if (!p.nights.length) return showEmpty('No nights yet.', 'open_health has no night with sleep stages. Wear the ring overnight, then sync.', '');
  const again = p.nights.findIndex((n) => n.start === keep);
  state.sel = again >= 0 && !wasLatest ? again : p.nights.length - 1;
  $('empty').hidden = true; $('app').hidden = false;
  drawAll();
}

// What is on screen is only as new as the last sync, and nothing syncs in the
// background. So when the page opens on old data, read the ring straight away.
async function start() {
  await load();
  if (state.summary && !state.autoSynced && syncAge() > STALE_S) { state.autoSynced = true; sync(); }
}

// ---------- sync and live heart ----------

async function sync() {
  const b = $('sync');
  if (b.disabled) return;
  b.disabled = true; b.textContent = 'Syncing…';
  state.syncNote = 'reading the ring'; drawSynced();
  let note = '';
  try {
    const j = await (await fetch('/api/sync', { method: 'POST', headers: { 'X-Annulus': '1' } })).json();
    if (!j.ok) note = 'sync failed: ' + (j.message || j.error || 'no reason given');
  } catch (e) { note = 'sync failed: open_health is not answering'; }
  state.syncNote = note;
  await load();
  drawSynced();
  b.disabled = false; b.textContent = 'Sync now';
}

const heart = { abort: null, timer: null, left: 0 };

function heartStop(msg) {
  if (heart.abort) heart.abort.abort();
  clearInterval(heart.timer);
  heart.abort = null;
  $('heart-on').hidden = true; $('heart-off').hidden = false;
  $('pulse').classList.remove('beating');
  $('heart-msg').textContent = msg || '';
}

async function heartStart() {
  const abort = new AbortController();
  heart.abort = abort; heart.left = LIVE_SECONDS;
  $('heart-off').hidden = true; $('heart-on').hidden = false;
  $('bpm').textContent = '··'; $('heart-sub').textContent = 'connecting to the ring';
  heart.timer = setInterval(() => { if (--heart.left <= 0) heartStop('Stopped after two minutes.'); else if ($('pulse').classList.contains('beating')) subline(); }, 1000);
  let ibi = 0, end = 'The reading ended.';
  const subline = () => { $('heart-sub').textContent = 'bpm · ' + ibi + ' ms · stops in ' + Math.floor(heart.left / 60) + ':' + String(heart.left % 60).padStart(2, '0'); };
  try {
    const r = await fetch('/api/live-hr', { method: 'POST', headers: { 'X-Annulus': '1' }, signal: abort.signal });
    const reader = r.body.getReader(), dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split('\n'); buf = lines.pop();
      for (const line of lines) {
        if (!line.trim()) continue;
        let j; try { j = JSON.parse(line); } catch (e) { continue; }
        if (j.error || j.ok === false) end = j.error || j.message;
        else if (j.status === 'live') $('heart-sub').textContent = 'waiting for the first beat';
        else if (Number.isFinite(j.bpm)) {
          ibi = j.ibi_ms;
          $('bpm').textContent = Math.round(j.bpm);
          $('pulse').style.setProperty('--d', (60 / j.bpm).toFixed(2) + 's');
          $('pulse').classList.add('beating');
          subline();
        }
      }
    }
  } catch (e) {
    if (abort.signal.aborted) return; // stopped on purpose; heartStop already ran
    end = 'Could not reach open_health.';
  }
  if (heart.abort === abort) heartStop(end);
}

// ---------- wiring ----------

function wire() {
  const table = $('table');
  let acc = 0;
  table.addEventListener('wheel', (e) => {
    const to = state.sel + (e.deltaY > 0 ? 1 : -1);
    if (to < 0 || to > state.nights.length - 1) { acc = 0; return; } // at either end, let the page scroll
    e.preventDefault();
    acc += e.deltaY;
    if (Math.abs(acc) >= 40) { acc = 0; pick(to); }
  }, { passive: false });
  table.addEventListener('keydown', (e) => {
    const d = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key];
    if (d) { e.preventDefault(); pick(state.sel + d); }
  });
  table.addEventListener('click', (e) => { const t = e.target.closest('.pick'); if (t) pick(+t.dataset.i); });
  $('prev').addEventListener('click', () => pick(state.sel - 1));
  $('next').addEventListener('click', () => pick(state.sel + 1));
  $('night-range').addEventListener('input', (e) => pick(+e.target.value));
  $('time-range').addEventListener('input', (e) => { state.frac = e.target.value / 100; drawCursor(); });
  $('detail').addEventListener('pointermove', (e) => {
    const r = $('detail').getBoundingClientRect();
    state.frac = clamp((e.clientX - r.left) / r.width, 0, 1);
    drawCursor();
  });
  document.querySelectorAll('[data-span]').forEach((b) => b.addEventListener('click', () => {
    state.span = b.dataset.span;
    document.querySelectorAll('[data-span]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    drawAll();
  }));
  $('sync').addEventListener('click', sync);
  $('retry').addEventListener('click', start);
  $('heart-start').addEventListener('click', heartStart);
  $('heart-stop').addEventListener('click', () => heartStop(''));
  new ResizeObserver(() => { if (!$('app').hidden) { drawTable(); drawDetail(); } }).observe($('table'));
}

wire();
start();
setInterval(drawSynced, 30000);
