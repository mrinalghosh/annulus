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
const BRIDGE_S = 6 * 3600; // readings up to this far apart are joined; beyond it the ring was off
const LIVE_SECONDS = 120;
const STALE_S = 30 * 60; // older than this when the page opens, and it syncs by itself
const MIN_NIGHT_S = 3 * 3600; // a shorter sleep is a nap, not a night

const $ = (id) => document.getElementById(id);
const cssSeen = {};
const css = (name) => cssSeen[name] || (cssSeen[name] = getComputedStyle(document.documentElement).getPropertyValue(name).trim());
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hm = (min) => { const m = ((Math.round(min) % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
const dur = (sec) => { const m = Math.round(sec / 60); return Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'm'; };

const state = { nights: [], series: [], tz: 0, summary: null, sel: 0, pos: 0, span: 'night', frac: 0.5, syncedAt: null, syncedHm: '', syncNote: '', autoSynced: false, sleeps: [] };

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
  // One heart-rate series for everything on the page: each sleep's own readings, plus
  // the all-day five-minute medians wherever a sleep has none.
  const own = sleeps.flatMap((x) => x.hr).sort((a, b) => a.t - b.t);
  const gapTo = (t) => {
    let lo = 0, hi = own.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (own[mid].t < t) lo = mid + 1; else hi = mid; }
    return Math.min(lo < own.length ? own[lo].t - t : Infinity, lo ? t - own[lo - 1].t : Infinity);
  };
  const series = own.concat(bins.filter((b) => gapTo(b.t) > 200)).sort((a, b) => a.t - b.t);
  return { tz, nights, series, sleeps };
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
  if (state.span === 'day') {
    // noon to noon, stretched where a night starts before or ends after it, so that
    // every night is shown whole
    let lo = -720, hi = 720;
    state.nights.forEach((n) => {
      lo = Math.min(lo, Math.floor((n.start - n.anchor) / 3600) * 60);
      hi = Math.max(hi, Math.ceil((n.end - n.anchor) / 3600) * 60);
    });
    return { lo, hi, every: 240 };
  }
  // wide enough for every night and the naps around it, never more than the full day
  let lo = -120, hi = 540;
  state.nights.forEach((n) => [n, ...napsFor(n)].forEach((x) => {
    const from = Math.floor((x.start - n.anchor) / 3600) * 60, to = Math.ceil((x.end - n.anchor) / 3600) * 60;
    // a nap widens the window only as far as noon on either side; a night always fits whole
    lo = Math.min(lo, x === n ? from : Math.max(from, -720));
    hi = Math.max(hi, x === n ? to : Math.min(to, 720));
  }));
  return { lo, hi, every: hi - lo > 840 ? 180 : 120 };
}

function pointsFor(n, win) {
  const a = n.anchor + win.lo * 60, b = n.anchor + win.hi * 60, s = state.series;
  let i = 0;
  while (i < s.length && s[i].t < a) i++;
  let j = i;
  while (j < s.length && s[j].t <= b) j++;
  const pts = s.slice(i, j);
  // carry the line to the edges of the window where there is a reading beyond them
  const at = (p, q, t) => ({ t, v: p.v + (q.v - p.v) * (t - p.t) / (q.t - p.t), edge: true });
  if (i > 0 && i < s.length && s[i].t > a && s[i].t - s[i - 1].t <= BRIDGE_S) pts.unshift(at(s[i - 1], s[i], a));
  if (j > 0 && j < s.length && s[j - 1].t < b && s[j].t - s[j - 1].t <= BRIDGE_S) pts.push(at(s[j - 1], s[j], b));
  return pts;
}

// The line is unbroken: readings are joined straight across the stretches the ring
// did not record, and coloured by the sleep stage at the middle of each piece.
function runsFor(n, win) {
  const pts = pointsFor(n, win), runs = [];
  let cur = null;
  for (let i = 0; i + 1 < pts.length; i++) {
    const p = pts[i], q = pts[i + 1];
    if (q.t - p.t > BRIDGE_S) { cur = null; continue; }
    const key = stageAny((p.t + q.t) / 2);
    if (cur && cur.key === key) cur.pts.push(q);
    else { cur = { key, pts: [p, q] }; runs.push(cur); }
  }
  return runs;
}

// The window, the scale and each night's line are worked out once per load or span
// change, since the table is redrawn on every frame while it moves.
let geo = null;
function geometry() {
  if (!geo) {
    const win = windowMin();
    const pts = state.nights.map((n) => pointsFor(n, win)), mins = [];
    for (let min = win.lo; min <= win.hi; min += MESH_MIN) mins.push(min);
    // heart rate on a regular grid of times, for the mesh drawn between the nights
    const grid = state.nights.map((n, i) => mins.map((min) => valueAt(pts[i], n.anchor + min * 60)));
    // and the sleep stage in each column of that grid, for the colour between the nights
    const stages = state.nights.map((n) => mins.map((min) => stageAny(n.anchor + (min + MESH_MIN / 2) * 60)));
    geo = { win, sc: scale(win), runs: state.nights.map((n) => runsFor(n, win)), mins, grid, stages };
  }
  return geo;
}

function valueAt(pts, t) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const p = pts[i], q = pts[i + 1];
    if (t >= p.t && t <= q.t) return q.t - p.t > BRIDGE_S ? null : p.v + (q.v - p.v) * (t - p.t) / ((q.t - p.t) || 1);
  }
  return null;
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
    if (opts.occlude) out += `<path d="${area}" fill="${css('--bg')}" opacity="${opts.occlude}"/>`;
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

// Nights are slices of one surface seen in perspective. state.pos is where the viewer
// stands along it: the night there is the front slice at full size, earlier nights
// recede towards a vanishing point, and later ones have passed behind the viewer.
const MESH_MIN = 20; // minutes between the mesh lines that run from night to night

function drawTable() {
  const el = $('table'), N = state.nights.length, W = el.clientWidth, H = el.clientHeight;
  if (!W || !H || !N) return;
  const { win, sc, runs, mins, grid, stages } = geometry();
  const gutterL = 88, gutterR = 40, axis = 20;
  const rw = Math.max(120, W - gutterL - gutterR), vx = gutterL + rw / 2;
  const frontBase = H - axis - 3, horizon = H * 0.06, rh = frontBase * 0.68;
  // how fast nights shrink with distance: fewer nights are spread further apart
  const DEPTH = clamp(1.8 / Math.max(1, N - 1), 0.12, 0.9);
  // where a point at night-index idx (whole for a night, fractional between two) lands
  const slice = (idx) => {
    const d = state.pos - idx, k = 1 / (1 + Math.max(d, -0.9) * DEPTH);
    const base = horizon + (frontBase - horizon) * k;
    const xm = (min) => vx + ((min - win.lo) / (win.hi - win.lo) - 0.5) * rw * k;
    const n = state.nights[idx];
    return {
      d, k, base, xm,
      show: d < 0 ? clamp(1 + d * 1.6, 0, 1) : 1, // a night fades as it passes the viewer
      near: Math.pow(clamp(k, 0, 1), 1.4), // dimmer with distance
      x: (t) => xm((t - n.anchor) / 60),
      y: (v) => base - clamp((v - sc.lo) / (sc.hi - sc.lo), 0, 1) * rh * k,
    };
  };
  const cross = N <= 4 ? 6 : N <= 10 ? 4 : 2; // pieces each gap between nights is cut into
  const front = state.sel, locked = Math.abs(state.pos - front) < 0.02;
  // Between two nights the surface is coloured by how their stages compare at each time
  // of night: the earlier night's stage colour at its edge bleeding into the later one's.
  // Daytime has no colour, so sleep fades out towards a night that was awake then.
  const KEYS = ['deep', 'light', 'rem', 'awake', 'day'];
  let out = '<defs>' + KEYS.flatMap((a) => KEYS.map((b) => a === 'day' && b === 'day' ? '' :
    `<linearGradient id="bleed-${a}-${b}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${css('--' + (a === 'day' ? b : a))}" stop-opacity="${a === 'day' ? 0 : 1}"/><stop offset="1" stop-color="${css('--' + (b === 'day' ? a : b))}" stop-opacity="${b === 'day' ? 0 : 1}"/></linearGradient>`)).join('') + '</defs>';
  let labels = '', lastLabel = -99;
  for (let i = 0; i < N; i++) { // back to front
    const m = slice(i);
    if (m.show <= 0) continue;
    const n = state.nights[i], sel = i === front, x0 = vx - rw * m.k / 2, x1 = vx + rw * m.k / 2;
    const fade = m.show * (sel ? 1 : Math.max(0.4, m.near * 0.8));
    // the mesh between this night and the one before it: lines running from night to
    // night, and lines across at even steps of the way, each a blend of the two nights
    if (i > 0 && m.show > 0) {
      const b = slice(i - 1), g0 = grid[i - 1], g1 = grid[i];
      const s0 = stages[i - 1], s1 = stages[i], tint = (0.42 * m.show * Math.max(0.5, b.near)).toFixed(2);
      for (let j = 0; j + 1 < mins.length; j++) {
        if ((s0[j] === 'day' && s1[j] === 'day') || g0[j] == null || g0[j + 1] == null || g1[j] == null || g1[j + 1] == null) continue;
        const far0 = b.xm(mins[j]).toFixed(1) + ',' + b.y(g0[j]).toFixed(1), far1 = b.xm(mins[j + 1]).toFixed(1) + ',' + b.y(g0[j + 1]).toFixed(1);
        const near0 = m.xm(mins[j]).toFixed(1) + ',' + m.y(g1[j]).toFixed(1), near1 = m.xm(mins[j + 1]).toFixed(1) + ',' + m.y(g1[j + 1]).toFixed(1);
        out += `<polygon points="${far0} ${far1} ${near1} ${near0}" fill="url(#bleed-${s0[j]}-${s1[j]})" opacity="${tint}"/>`;
      }
      const ink = `stroke="${css('--ink')}" fill="none" opacity="${(0.3 * m.show * Math.max(0.45, b.near)).toFixed(2)}"`;
      let d = '';
      mins.forEach((min, j) => {
        if (g0[j] != null && g1[j] != null) d += `M${b.xm(min).toFixed(1)} ${b.y(g0[j]).toFixed(1)}L${m.xm(min).toFixed(1)} ${m.y(g1[j]).toFixed(1)}`;
      });
      for (let c = 1; c < cross; c++) {
        const f = c / cross, mid = slice(i - 1 + f);
        let pen = false;
        mins.forEach((min, j) => {
          if (g0[j] == null || g1[j] == null) { pen = false; return; }
          d += (pen ? 'L' : 'M') + mid.xm(min).toFixed(1) + ' ' + mid.y(g0[j] + (g1[j] - g0[j]) * f).toFixed(1);
          pen = true;
        });
      }
      if (d) out += `<path d="${d}" ${ink}/>`;
    }
    out += `<line x1="${x0.toFixed(1)}" x2="${x1.toFixed(1)}" y1="${m.base.toFixed(1)}" y2="${m.base.toFixed(1)}" stroke="#3d3b36" opacity="${m.show.toFixed(2)}"/>`;
    out += runPaths(runs[i], m, { occlude: 0.5 * m.show, fill: sel ? 0.14 * m.show : 0, width: sel ? 2.5 : Math.max(1, 1.8 * m.k), opacity: fade.toFixed(2) });
    if (m.d >= -0.5 && (sel || Math.abs(m.base - lastLabel) >= 12)) {
      labels += `<text class="pick${sel ? ' on' : ''}" data-i="${i}" text-anchor="end" x="${(x0 - 10).toFixed(1)}" y="${(m.base - 2).toFixed(1)}" opacity="${m.show.toFixed(2)}">${esc(n.label)}</text>`;
      lastLabel = m.base;
    }
    if (sel && locked) {
      const sparse = sc.ticks.length > 1 && m.y(sc.ticks[0]) - m.y(sc.ticks[1]) < 14;
      sc.ticks.forEach((v, j) => {
        out += `<line x1="${x0.toFixed(1)}" x2="${x1.toFixed(1)}" y1="${m.y(v).toFixed(1)}" y2="${m.y(v).toFixed(1)}" stroke="${css('--ink')}" opacity="0.16"/>`;
        if (!sparse || j % 2 === 0) out += `<text class="on" x="${(x1 + 8).toFixed(1)}" y="${(m.y(v) + 3).toFixed(1)}">${v}</text>`;
      });
      out += `<text x="${(x1 + 8).toFixed(1)}" y="${(m.y(sc.hi) + 3).toFixed(1)}">bpm</text>`;
    }
  }
  out += labels + `<g transform="translate(${gutterL} 0)">${timeAxis(win, rw, H - 4)}</g>`;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Heart rate through ${N} nights, coloured by sleep stage">${out}</svg>`;
}

// Glide to the chosen night and stop on it.
let gliding = 0;
function glide() {
  cancelAnimationFrame(gliding);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tick = () => {
    const gap = state.sel - state.pos;
    if (still || Math.abs(gap) < 0.004) { state.pos = state.sel; drawTable(); return; }
    state.pos += gap * 0.22;
    drawTable();
    gliding = requestAnimationFrame(tick);
  };
  tick();
}

// ---------- the selected night ----------

function drawDetail() {
  const el = $('detail'), n = state.nights[state.sel], W = el.clientWidth, H = el.clientHeight;
  if (!W || !H || !n) return;
  const row = 10, hyp = 4 * row, h = Math.max(40, H - 18 - hyp - 6);
  const { win, sc, runs } = geometry(), m = mapper(n, win, sc, W, h, 12);
  let out = '';
  // label every other line when the chart is too short to fit them all
  const sparse = sc.ticks.length > 1 && m.y(sc.ticks[0]) - m.y(sc.ticks[1]) < 22;
  sc.ticks.forEach((v, i) => {
    out += `<line x1="0" x2="${W}" y1="${m.y(v).toFixed(1)}" y2="${m.y(v).toFixed(1)}" stroke="${css('--grid')}"/>`;
    if (!sparse || i % 2 === 0) out += `<text x="0" y="${(m.y(v) - 4).toFixed(1)}">${v} bpm</text>`;
  });
  out += `<line x1="0" x2="${W}" y1="${m.base}" y2="${m.base}" stroke="${css('--rule')}"/>`;
  out += runPaths(runs[state.sel], m, { fill: 0.12, width: 2, opacity: 1 });
  const top = h + 6;
  [n, ...napsFor(n)].flatMap((x) => x.stageRuns()).forEach((r) => {
    const x0 = clamp(m.x(r.from), 0, W), x1 = clamp(m.x(r.to), 0, W);
    if (x1 > x0) out += `<rect x="${x0.toFixed(1)}" y="${top + LEVEL[r.s] * row}" width="${Math.max(0.6, x1 - x0).toFixed(1)}" height="${row - 2}" fill="${css('--' + r.s)}"/>`;
  });
  out += timeAxis(win, W, H - 4);
  out += `<line id="cursor" x1="0" x2="0" y1="0" y2="${top + hyp}" stroke="${css('--ink')}"/>`;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Heart rate and sleep stages for the night of ${esc(n.label)}">${out}</svg>`;
  drawCursor();
}

function drawCursor() {
  const n = state.nights[state.sel], line = document.getElementById('cursor'), W = $('detail').clientWidth;
  if (!n || !line) return;
  const { win } = geometry(), min = win.lo + state.frac * (win.hi - win.lo), u = n.anchor + min * 60;
  line.setAttribute('x1', state.frac * W); line.setAttribute('x2', state.frac * W);
  let near = null;
  pointsFor(n, win).forEach((p) => { if (p.edge) return; if (!near || Math.abs(p.t - u) < Math.abs(near.t - u)) near = p; });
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
  $('table-note').textContent = (N === 1 ? 'one night so far' : N + ' nights') + ' · scroll or arrow keys';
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
  $(noteId).textContent = Number.isFinite(v) ? 'This night: ' + Math.round(v) + ' ' + unit + '.' : 'No reading for this night.';
}

function drawAll() { if (!state.nights.length) return; drawText(); drawTable(); drawDetail(); }

// Choose a night: the figures change at once, the surface glides to it.
function choose(i) { state.sel = i; drawText(); drawDetail(); }

function pick(i) {
  const to = clamp(i, 0, state.nights.length - 1);
  if (to === state.sel) return;
  choose(to);
  glide();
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
  // while a sync runs the header shows only how it is going
  const line = syncing.on ? state.syncNote : (state.syncNote ? state.syncNote + ' · ' : '') + text;
  $('synced').textContent = line;
  $('synced').title = line; // a long failure reason is cut short in the header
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
  geo = null;
  Object.assign(state, { summary, tz: p.tz, nights: p.nights, series: p.series, sleeps: p.sleeps });
  drawHeader();
  if (!p.nights.length) return showEmpty('No nights yet.', 'open_health has no night with sleep stages. Wear the ring overnight, then sync.', '');
  const again = p.nights.findIndex((n) => n.start === keep);
  state.sel = again >= 0 && !wasLatest ? again : p.nights.length - 1;
  state.pos = state.sel;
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

// A sync reports how it is going when open_health can stream it: which attempt is
// looking for the ring, then the events read and how much is still on the ring.
const syncing = { on: false, started: 0, stage: '', attempt: 1, of: 1, events: null, left: null, most: 0, reason: '', timer: 0 };

function drawSyncing() {
  const secs = Math.floor((Date.now() - syncing.started) / 1000), clock = Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0');
  const again = syncing.attempt > 1 ? ' · attempt ' + syncing.attempt + ' of ' + syncing.of : '';
  let text = 'finding the ring' + again, part = null;
  if (syncing.stage === 'retrying') text = 'trying again' + (syncing.reason ? ' · ' + syncing.reason : '');
  else if (syncing.stage === 'reading' && syncing.events == null) text = 'connected · reading the ring';
  else if (syncing.stage === 'reading') {
    text = 'reading · ' + syncing.events.toLocaleString('en-US') + ' events · ' + syncing.left.toFixed(1) + ' KB left on the ring';
    // nothing left is complete, even when the first report already said so
    part = syncing.left <= 0 ? 1 : syncing.most > 0 ? clamp(1 - syncing.left / syncing.most, 0, 1) : null;
  } else if (syncing.stage === 'plain') text = 'reading the ring';
  state.syncNote = text + ' · ' + clock;
  const bar = $('sync-bar');
  bar.hidden = false;
  bar.classList.toggle('seeking', part == null); // no measure yet: a bar that sweeps
  bar.firstElementChild.style.width = part == null ? '' : (part * 100).toFixed(0) + '%';
  if (part == null) bar.removeAttribute('aria-valuenow'); else bar.setAttribute('aria-valuenow', Math.round(part * 100));
  drawSynced();
}

function syncRecord(j) {
  if (j.stage === 'connecting') Object.assign(syncing, { stage: 'connecting', attempt: j.attempt || 1, of: j.of || 1, events: null, left: null, most: 0 });
  else if (j.stage === 'retrying') Object.assign(syncing, { stage: 'retrying', reason: j.reason || '' });
  else if (j.stage === 'reading') {
    syncing.stage = 'reading';
    if (Number.isFinite(j.events) && Number.isFinite(j.kb_left)) {
      syncing.events = j.events; syncing.left = j.kb_left;
      syncing.most = Math.max(syncing.most, j.kb_left); // the first report stands for the whole
    }
  }
  drawSyncing();
}

async function sync() {
  const b = $('sync');
  if (b.disabled) return;
  b.disabled = true; b.textContent = 'Syncing…';
  Object.assign(syncing, { on: true, started: Date.now(), stage: 'connecting', attempt: 1, of: 1, events: null, left: null, most: 0, reason: '' });
  syncing.timer = setInterval(drawSyncing, 1000);
  drawSyncing();
  let note = '';
  const post = (path) => fetch(path, { method: 'POST', headers: { 'X-Annulus': '1' } });
  try {
    const r = await post('/api/sync-stream');
    if (r.status === 404) {
      // an open_health without the streaming sync: wait for the one answer it gives
      syncing.stage = 'plain'; drawSyncing();
      const j = await (await post('/api/sync')).json();
      if (!j.ok) note = 'sync failed: ' + (j.message || j.error || 'no reason given');
    } else if (!r.ok) {
      note = 'sync failed: open_health answered ' + r.status;
    } else {
      const reader = r.body.getReader(), dec = new TextDecoder();
      let buf = '', ended = false;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split('\n'); buf = lines.pop();
        for (const line of lines) {
          if (!line.trim()) continue;
          let j; try { j = JSON.parse(line); } catch (e) { continue; }
          if (j.done || j.ok === false) { // the last line, or "the ring is busy"
            ended = true;
            if (!j.ok) note = 'sync failed: ' + (j.message || j.error || 'no reason given');
          } else syncRecord(j);
        }
      }
      if (!ended) note = 'sync failed: open_health stopped answering';
    }
  } catch (e) { note = 'sync failed: open_health is not answering'; }
  clearInterval(syncing.timer);
  syncing.on = false;
  $('sync-bar').hidden = true;
  note = note.replace('sync failed: Error: ', 'sync failed: ');
  state.syncNote = note || (syncing.events ? syncing.events.toLocaleString('en-US') + ' events read' : '');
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
  $('heart-msg').textContent = msg || 'Reads your pulse from the ring for two minutes, then stops by itself.';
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
  // Scrolling moves along the surface freely; when it stops, the view locks onto a
  // night. A scroll that has clearly left the night it started on carries through to the
  // next one in that direction, so one notch of a mouse wheel moves one night.
  let lock = 0, from = null; // from: where this scroll began, and the night chosen then
  table.addEventListener('wheel', (e) => {
    const px = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1); // lines and pages, as pixels
    const max = state.nights.length - 1, to = clamp(state.pos + px * 0.004, 0, max);
    if (to === state.pos) return; // at either end, let the page scroll
    e.preventDefault();
    cancelAnimationFrame(gliding);
    if (from == null) from = { pos: state.pos, sel: state.sel };
    state.pos = to;
    const near = Math.round(to);
    if (near !== state.sel) choose(near);
    drawTable();
    clearTimeout(lock);
    lock = setTimeout(() => {
      const moved = state.pos - from.pos;
      const rest = Math.abs(moved) < 0.15 ? from.sel : clamp(moved > 0 ? Math.ceil(state.pos - 0.02) : Math.floor(state.pos + 0.02), 0, max);
      from = null;
      if (rest !== state.sel) choose(rest);
      glide();
    }, 140);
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
    geo = null;
    document.querySelectorAll('[data-span]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    drawAll();
  }));
  $('sync').addEventListener('click', sync);
  $('retry').addEventListener('click', start);
  $('heart-start').addEventListener('click', heartStart);
  $('heart-stop').addEventListener('click', () => heartStop(''));
  const ro = new ResizeObserver(() => { if (!$('app').hidden) { drawTable(); drawDetail(); } });
  ro.observe($('table')); ro.observe($('detail'));
}

wire();
start();
setInterval(drawSynced, 30000);
