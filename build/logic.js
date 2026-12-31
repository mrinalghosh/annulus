const CFG = __CFG__;
const N = 14, DAY = 288;
const MODES = {
  night: { from: 120, n: 132, lo: 38, hi: 80, ticks: [50, 60, 70], start: 1320, hours: [22, 0, 2, 4, 6, 8], every: 2, span: 11 },
  day: { from: 0, n: 288, lo: 40, hi: 120, ticks: [60, 80, 100], start: 720, hours: [12, 16, 20, 0, 4, 8], every: 4, span: 24 },
};
const BASE = { o: '#3d3b36', y: '#8a887f', g: 'transparent' };
const PAL = {
  thermal: { d: '#5b47ff', l: '#c2399a', r: '#ff7a1a', a: '#ffe45c' },
  aurora: { d: '#2f6bff', l: '#19b3a6', r: '#9be15d', a: '#f4f7c8' },
  mono: { d: '#5f5d56', l: '#8f8d85', r: '#d6d3c7', a: '#ff5a36' },
};
const NAME = { o: 'out of bed', y: 'daytime', g: 'daytime', a: 'awake', r: 'REM', l: 'light', d: 'deep' };
const LVL = { o: 0, y: 0, g: 0, a: 0, r: 1, l: 2, d: 3 };
const DOW = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function rng(seed) { let s = seed >>> 0; return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
function hm(min) { const m = ((min % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
function dur(min) { return Math.floor(min / 60) + 'h ' + String(min % 60).padStart(2, '0') + 'm'; }
function poly(ys, th) {
  const n = ys.length - 1;
  const top = ys.map((y, k) => (k / n * 100).toFixed(2) + '% ' + y.toFixed(2) + '%');
  if (th == null) return 'polygon(' + top.join(',') + ',100% 100%,0% 100%)';
  const bot = ys.map((y, k) => (k / n * 100).toFixed(2) + '% ' + (y + th).toFixed(2) + '%').reverse();
  return 'polygon(' + top.concat(bot).join(',') + ')';
}
function view(M, isNight, stAll, hrAll, bed, len) {
  const st = stAll.slice(M.from, M.from + M.n).map((s) => (isNight && (s === 'y' || s === 'g') ? 'o' : s));
  const shape = hrAll.slice(M.from, M.from + M.n);
  const hr = shape.map((h, k) => (st[k] === 'o' || st[k] === 'g' ? null : h));
  const ys = shape.map((h, k) => (st[k] === 'o' ? 97 : 97 - Math.max(0, Math.min(1, (h - M.lo) / (M.hi - M.lo))) * 90));
  const runs = [];
  st.forEach((s, k) => { const last = runs[runs.length - 1]; if (last && last.s === s) last.to = k + 1; else runs.push({ s: s, from: k, to: k + 1 }); });
  return { st: st, hr: hr, runs: runs, mid: bed - M.from + Math.round(len / 2), area: poly(ys), thin: poly(ys, 2.4), thick: poly(ys, 3.8), det: poly(ys, 1.5) };
}
function makeNight(i) {
  const r = rng(Math.imul(i + 7, 2654435761)); for (let w = 0; w < 8; w++) r();
  const d = new Date(2026, 11, 29 - (N - 1 - i));
  const bed = 120 + Math.round(17 + (r() - 0.5) * 20);
  const len = Math.round(88 + (r() - 0.5) * 26);
  const seq = ['a'];
  let c = 0;
  while (seq.length < len) {
    const parts = [['l', 3 + Math.floor(r() * 3)], ['d', Math.max(0, 9 - c * 3 + Math.floor(r() * 3))], ['l', 3 + Math.floor(r() * 2)], ['r', 2 + c * 2 + Math.floor(r() * 2)], ['a', r() < 0.35 ? 1 : 0]];
    parts.forEach((p) => { for (let j = 0; j < p[1]; j++) seq.push(p[0]); });
    c++;
  }
  seq.length = len; seq[len - 1] = 'a';
  const st = new Array(DAY).fill('y');
  let hr = new Array(DAY).fill(0);
  const base = 47 + r() * 8, ph = r() * 6.28;
  const adj = { a: 9, r: 4, l: 0, d: -3 };
  const bouts = [0, 1, 2].map(() => ({ c: Math.floor(r() * DAY), a: 18 + r() * 22, w: 3 + r() * 5 }));
  for (let k = 0; k < DAY; k++) {
    const q = k - bed;
    if (q >= 0 && q < len) {
      const p = q / (len - 1);
      st[k] = seq[q];
      hr[k] = base + 10 * (1 - p) * (1 - p) + 4 * p * p + adj[seq[q]] + (r() - 0.5) * 2.4;
    } else {
      let v = 70 + 8 * Math.sin(k / DAY * 9.42 + ph) + (r() - 0.5) * 5;
      bouts.forEach((b) => { v += b.a * Math.exp(-Math.pow((k - b.c) / b.w, 2)); });
      hr[k] = v;
    }
  }
  for (let k = 0; k < DAY; k++) {
    if (st[k] === 'y' && r() < 0.05) { const g = 2 + Math.floor(r() * 7); for (let j = 0; j < g && k + j < DAY && st[k + j] === 'y'; j++) st[k + j] = 'g'; }
  }
  for (let pass = 0; pass < 2; pass++) {
    hr = hr.map((h, k) => ((k > 0 ? hr[k - 1] : h) + 2 * h + (k < DAY - 1 ? hr[k + 1] : h)) / 4);
  }
  const cnt = { a: 0, r: 0, l: 0, d: 0 };
  seq.forEach((s) => { cnt[s]++; });
  const wakeAt = [];
  for (let q = 1; q < len - 1; q++) if (seq[q] === 'a' && seq[q - 1] !== 'a') wakeAt.push(720 + (bed + q) * 5);
  let line = 'Unbroken.';
  if (wakeAt.length === 1) line = 'Mostly quiet. Up once, around ' + hm(wakeAt[0]) + '.';
  if (wakeAt.length > 1) line = 'Up ' + wakeAt.length + ' times, the first around ' + hm(wakeAt[0]) + '.';
  const asleepHr = hr.slice(bed, bed + len);
  const low = Math.round(Math.min.apply(null, asleepHr)), high = Math.round(Math.max.apply(null, asleepHr));
  return {
    i: i, night: view(MODES.night, true, st, hr, bed, len), day: view(MODES.day, false, st, hr, bed, len),
    label: DOW[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()],
    asleep: dur((len - cnt.a) * 5), deep: dur(cnt.d * 5), rem: dur(cnt.r * 5), light: dur(cnt.l * 5), awake: cnt.a * 5 + ' min',
    bedwake: hm(720 + bed * 5) + ' → ' + hm(720 + (bed + len) * 5),
    low: low, range: low + '–' + high + ' bpm', hrv: Math.round(38 + r() * 30), line: line,
  };
}
class Component extends DCLogic {
  constructor(props) {
    super(props);
    this.nights = [];
    for (let i = 0; i < N; i++) this.nights.push(makeNight(i));
    this.state = { sel: N - 1, t: null, live: false, left: 0, synced: false, view: 'nights' };
    this.acc = 0;
    this.onWheel = (e) => {
      const ne = e.nativeEvent || e;
      if (ne === this.lastWheel) return;
      this.lastWheel = ne;
      const to = this.state.sel + (ne.deltaY > 0 ? 1 : -1);
      if (to < 0 || to > N - 1) { this.acc = 0; return; }
      if (ne.cancelable) ne.preventDefault();
      this.acc += ne.deltaY;
      if (Math.abs(this.acc) >= 40) { this.acc = 0; this.pick(to); }
    };
    this.tableRef = (el) => {
      if (this.wheelEl && this.wheelEl !== el) this.wheelEl.removeEventListener('wheel', this.onWheel);
      if (el && this.wheelEl !== el) el.addEventListener('wheel', this.onWheel, { passive: false });
      this.wheelEl = el;
    };
  }
  componentWillUnmount() { clearInterval(this.timer); this.tableRef(null); }
  stopHeart() { clearInterval(this.timer); this.setState({ live: false, left: 0 }); }
  startHeart() {
    clearInterval(this.timer);
    this.setState({ live: true, left: 120 });
    this.timer = setInterval(() => { if (this.state.left <= 1) this.stopHeart(); else this.setState({ left: this.state.left - 1 }); }, 1000);
  }
  pick(i) { this.setState({ sel: Math.max(0, Math.min(N - 1, i)), t: null }); }
  renderVals() {
    const c = Object.assign({}, BASE, PAL[this.props.palette] || PAL.thermal);
    const mode = this.props.span === 'day' ? 'day' : 'night', M = MODES[mode];
    const bpm = this.props.bpm ?? 62;
    const s = this.state, sel = s.sel;
    const pct = (k) => Math.max(0, Math.min(100, (k - 0.5) / (M.n - 1) * 100)).toFixed(2) + '%';
    const grad = (v) => 'linear-gradient(90deg,' + v.runs.map((u) => c[u.s] + ' ' + pct(u.from) + ',' + c[u.s] + ' ' + pct(u.to)).join(',') + ')';
    const step = (CFG.H - CFG.rh) / (N - 1);
    const pos = (i) => ({ left: ((N - 1 - i) / (N - 1) * CFG.dx).toFixed(2) + '%', top: (i * step).toFixed(1) + 'px' });
    const nights = this.nights.map((n) => {
      const isSel = n.i === sel, front = n.i > sel, top = n.i * step, v = n[mode];
      return {
        label: n.label, aria: 'Open the night of ' + n.label + ', ' + n.asleep + ' asleep',
        grad: grad(v), area: v.area, band: isSel ? v.thick : v.thin, left: pos(n.i).left, top: pos(n.i).top,
        labelTop: (top + CFG.rh - 16).toFixed(1) + 'px', btnTop: (top + CFG.rh - 31).toFixed(1) + 'px',
        occ: front ? 0 : 1, fill: isSel ? 0.3 : 0, lineOp: isSel ? 1 : front ? 0.25 : 0.6,
        labelColor: isSel ? '#f2f0e8' : '#8a887f',
        barH: ((n.low - 40) / 22 * 100).toFixed(0) + '%', hrvH: ((n.hrv - 20) / 55 * 100).toFixed(0) + '%', barBg: isSel ? '#f2f0e8' : '#63615a',
        pick: () => this.pick(n.i),
      };
    });
    const n = this.nights[sel], v = n[mode];
    const t = Math.max(0, Math.min(M.n - 1, s.t == null ? v.mid : s.t));
    const segs = v.runs.map((u) => ({ grow: u.to - u.from, top: (LVL[u.s] * 14) + 'px', h: LVL[u.s] === 0 && u.s !== 'a' ? '2px' : '12px', bg: c[u.s] }));
    return {
      nights: nights, segs: segs, ridgeH: CFG.rh + 'px', tableH: CFG.H + 'px', ridgeW: CFG.w + '%',
      tableRef: this.tableRef, onWheel: this.onWheel, selLeft: pos(sel).left, selTop: pos(sel).top,
      ticks: M.ticks.map((x) => ({ top: (97 - (x - M.lo) / (M.hi - M.lo) * 90).toFixed(1) + '%', label: String(x) })),
      axis: M.hours.map((h, j) => ({ left: (j * M.every / M.span * 100).toFixed(2) + '%', label: hm(h * 60) })),
      cA: c.a, cR: c.r, cL: c.l, cD: c.d,
      selIdx: sel, nMax: N - 1, setSel: (e) => this.pick(+e.target.value), prev: () => this.pick(sel - 1), next: () => this.pick(sel + 1),
      selLabel: n.label, selAsleep: n.asleep, selLine: n.line, selBedWake: n.bedwake, selDeep: n.deep, selRem: n.rem, selLight: n.light, selAwake: n.awake,
      selLow: n.low + ' bpm', selRange: n.range, selHrv: n.hrv + ' ms', selGrad: grad(v), selArea: v.area, selDet: v.det,
      t: t, tMax: M.n - 1, setT: (e) => this.setState({ t: +e.target.value }),
      curLeft: (t / (M.n - 1) * 100).toFixed(2) + '%', curTime: hm(M.start + t * 5), curStage: NAME[v.st[t]],
      curHr: v.hr[t] == null ? 'no reading' : Math.round(v.hr[t]) + ' bpm',
      syncLabel: s.synced ? 'synced just now' : 'last synced 3 h ago', sync: () => this.setState({ synced: true }),
      heartOn: s.live, heartOff: !s.live, startHeart: () => this.startHeart(), stopHeart: () => this.stopHeart(),
      bpm: bpm, ibi: Math.round(60000 / bpm), beatDur: (60 / bpm).toFixed(2) + 's',
      leftLabel: Math.floor(s.left / 60) + ':' + String(s.left % 60).padStart(2, '0'),
      viewNights: s.view === 'nights', viewHeart: s.view === 'heart',
      showNights: () => this.setState({ view: 'nights' }), showHeart: () => this.setState({ view: 'heart' }),
      tabNights: s.view === 'nights' ? '#f2f0e8' : '#2c2b28', tabHeart: s.view === 'heart' ? '#f2f0e8' : '#2c2b28',
    };
  }
}
