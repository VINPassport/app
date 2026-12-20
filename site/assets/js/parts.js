/* Shared parts. Every status carries its word: colour is never alone. */
import { esc, ic, P, mmss, initials, nf } from './lib.js';
import { phase } from './jobs.js';
import { jobById, writerInfo } from './store.js';
import { outOfDate } from './data.js';

export const chip = (cls, text, icon) => `<span class="chip ${cls}">${icon ? ic(icon) : ''}${esc(text)}</span>`;

const GRADE = { declared: ['Declared', 'dec'], checked: ['Checked', 'chk'], inspected: ['Inspected', 'ins'] };
export const grade = (g, note) => {
  const [word, cls] = GRADE[g] || GRADE.declared;
  return `<span class="grade ${cls}"><span class="g">${word}</span>${note ? `<span class="t">${esc(note)}</span>` : ''}</span>`;
};

const SRC = { owner: ['Owner statement', ''], trade: ['Trade record', 'l2'], official: ['Official record', 'l3'] };
export const src = (level) => {
  const [word, cls] = SRC[level] || SRC.owner;
  return `<span class="src ${cls}"><i aria-hidden="true"></i>${word}</span>`;
};

export const writerChip = (w) => `<span class="writer ${w.biz ? 'biz' : ''}"><span class="wa" aria-hidden="true">${esc(initials(w.name))}</span>${esc(w.name)}${w.verified && w.biz ? `<span class="vm">${ic('check')}<span class="sr">, verified business</span></span>` : ''}${w.kind ? `<span class="kind">${esc(w.kind)}</span>` : ''}</span>`;
export const writer = (id) => writerChip(writerInfo(id));

/* Item state, owner side only. "Cannot be shown" never reaches a reader. */
export const STATE = {
  ready: () => chip('c-info', 'Ready'),
  proven: () => chip('c-ok', 'Already proven', 'check'),
  needs: () => chip('c-np', 'Needs a record first'),
  cannot: () => chip('c-sup', 'Cannot be shown', 'lock'),
  na: () => chip('c-neutral', 'Doesn\'t apply'),
  old: () => chip('c-np', 'Out of date')
};

/* Certificate status: withdrawn, items still being published, items out of date, or all on record. */
export const certStatus = (c, long = false) => {
  if (c.withdrawn) return long ? chip('c-sup', 'Link withdrawn', 'x') : chip('c-sup', 'Withdrawn');
  const pending = c.items.filter((i) => i.state !== 'proven').length;
  const old = c.items.filter((i) => i.state === 'proven' && outOfDate(i)).length;
  const out = [];
  if (pending) out.push(chip('c-info', long ? `${pending} ${pending === 1 ? 'item' : 'items'} being published` : `${pending} being published`));
  if (old) out.push(chip('c-np', `${old} out of date`));
  return out.length ? `<span class="row wrap gap4">${out.join('')}</span>` : chip('c-ok', long ? 'Every item on record' : 'On record', 'check');
};

/* Proof status pill. */
export function ps(p, o = {}) {
  switch (p) {
    case 'prep': return `<span class="ps prep"><span class="ring" aria-hidden="true"></span>Preparing${o.detail ? `<span class="r">· ${esc(o.detail)}</span>` : ''}</span>`;
    case 'ready': return `<span class="ps ok">${ic('check')}Ready</span>`;
    case 'seal': return `<span class="ps seal"><span class="ring" aria-hidden="true"></span>Sealing <span class="t">${mmss(o.t || 0)}</span>${o.range ? `<span class="r">· usually ${esc(o.range)}</span>` : ''}</span>`;
    case 'send': return `<span class="ps send"><span class="pulse" aria-hidden="true"></span>Sending</span>`;
    case 'ok': return `<span class="ps ok">${ic('check')}On record</span>`;
    case 'ref': return `<span class="ps ref">${ic('x')}Refused</span>`;
    case 'wait': return `<span class="ps wait">${ic('pause')}Waiting to resume</span>`;
    case 'sub': return `<span class="ps prep"><span class="pulse" aria-hidden="true"></span>Submitted, being created</span>`;
    case 'pub': return `<span class="ps pub"><span class="pulse" aria-hidden="true"></span>Being published</span>`;
    default: return '';
  }
}
export const pillFor = (job, now) => { const v = phase(job, now); return ps(v.p, v); };
/* A pill that keeps itself current: the ticker rewrites every [data-job]. */
export const jobPill = (jobId) => {
  const job = jobById(jobId);
  return job ? `<span class="live" data-job="${esc(jobId)}">${pillFor(job)}</span>` : ps('ok');
};

export const counter = (n, max = 8) => {
  const full = n >= max;
  const pips = Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
  return `<div class="counter ${full ? 'full' : ''}"><span class="pips" aria-hidden="true">${pips}</span>${n} of ${max}${full ? ' · full' : ''}<span class="sr"> chosen</span></div>`;
};

/* Step bars. Done steps link back; later steps can't be skipped to. */
export function stepsD(names, cur, href) {
  return `<ol class="steps" aria-label="Steps">${names.map((n, i) => {
    const k = i + 1;
    const num = `<span class="n" aria-hidden="true">${k < cur ? ic('check', 'icon') : k}</span>`;
    if (k < cur && href(k)) return `<li><a class="done" href="${href(k)}">${num}${esc(n)}<span class="sr"> (done)</span></a></li>`;
    if (k === cur) return `<li><span class="s" aria-current="step">${num}${esc(n)}</span></li>`;
    return `<li><span class="s ${k < cur ? 'done' : ''}">${num}${esc(n)}</span></li>`;
  }).join('')}</ol>`;
}
export const stepsM = (names, cur) => `<div class="col gap8"><div class="mstep"><span class="lbl">Step ${cur} of ${names.length}</span><progress max="${names.length}" value="${cur}" aria-label="Step ${cur} of ${names.length}">${cur} of ${names.length}</progress></div><h1 class="h2">${esc(names[cur - 1])}</h1></div>`;

export const atype = (t = 'car', dark = false) => `<span class="atype ${dark ? 'dark' : ''}" aria-hidden="true">${ic({ bike: 'bike', motorhome: 'motorhome', boat: 'boat', van: 'van', tractor: 'tractor', building: 'building', camera: 'camera', battery: 'battery' }[t] || 'car')}</span>`;

export const tick = (state) => {
  const k = state === 'proven' ? ['ok', 'check', 'Proven'] : state === 'pub' ? ['sup', 'clock', 'Being published'] : state === 'old' ? ['old', 'alert', 'Out of date'] : ['np', 'dash', 'Not proven'];
  return `<span class="tick ${k[0]}"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${P[k[1]]}</svg><span class="sr">${k[2]}: </span></span>`;
};

/* ---------- demo pictures: drawn, never real ---------- */
let uid = 0;
export function odoPhoto(value, codeText = '4KQ7', unit = 'km') {
  const id = `odo${++uid}`;
  const marks = Array.from({ length: 11 }, (_, i) => {
    const a = (-210 + i * 24) * Math.PI / 180;
    return `<line x1="${(200 + 104 * Math.cos(a)).toFixed(1)}" y1="${(160 + 104 * Math.sin(a)).toFixed(1)}" x2="${(200 + 92 * Math.cos(a)).toFixed(1)}" y2="${(160 + 92 * Math.sin(a)).toFixed(1)}" stroke="#9aa3b2" stroke-width="3"/>`;
  }).join('');
  return `<div class="photo" role="img" aria-label="Meter photo (demo picture), code ${esc(codeText)}"><svg viewBox="0 0 400 300" aria-hidden="true"><defs><radialGradient id="${id}" cx="50%" cy="45%" r="70%"><stop offset="0" stop-color="#3a414d"/><stop offset="1" stop-color="#14171c"/></radialGradient></defs>
  <rect width="400" height="300" fill="url(#${id})"/><circle cx="200" cy="160" r="118" fill="#0d0f13" stroke="#4b5260" stroke-width="3"/>${marks}
  <rect x="118" y="178" width="164" height="40" rx="5" fill="#1c3b2c" stroke="#2f6a4d"/><text x="200" y="206" text-anchor="middle" font-family="IBM Plex Mono" font-size="25" font-weight="500" fill="#9df0c4" letter-spacing="3">${esc(String(value))}</text>
  <text x="252" y="232" font-family="IBM Plex Sans" font-size="12" fill="#9aa3b2">${esc(unit)}</text><line x1="200" y1="160" x2="148" y2="112" stroke="#e0533d" stroke-width="4" stroke-linecap="round"/><circle cx="200" cy="160" r="8" fill="#9aa3b2"/></svg>
  <span class="code" aria-hidden="true">CODE ${esc(codeText)}</span><span class="tag" aria-hidden="true">In-app photo</span></div>`;
}
export function platePhoto(codeText = '4KQ7', plate = 'DEMO 482') {
  return `<div class="photo" role="img" aria-label="Number plate photo (demo picture), code ${esc(codeText)}"><svg viewBox="0 0 400 300" aria-hidden="true"><rect width="400" height="300" fill="#3c4048"/><rect x="0" y="0" width="400" height="160" fill="#555b66"/>
  <path d="M30 170 Q200 120 370 170 L370 300 L30 300z" fill="#6b7280"/><rect x="95" y="196" width="210" height="52" rx="6" fill="#f2f2ec" stroke="#222" stroke-width="3"/>
  <rect x="95" y="196" width="26" height="52" rx="4" fill="#1d3f9a"/><text x="214" y="233" text-anchor="middle" font-family="Barlow Condensed" font-weight="700" font-size="30" fill="#111" letter-spacing="2">${esc(plate)}</text>
  <circle cx="80" cy="190" r="16" fill="#cfd3da" opacity=".7"/><circle cx="320" cy="190" r="16" fill="#cfd3da" opacity=".7"/></svg>
  <span class="code" aria-hidden="true">CODE ${esc(codeText)}</span><span class="tag" aria-hidden="true">In-app photo</span></div>`;
}
export function vinPhoto(codeText = '4KQ7', vin = 'WVGZZZE2ZSP004821') {
  return `<div class="photo" role="img" aria-label="Stamped number photo (demo picture), code ${esc(codeText)}"><svg viewBox="0 0 400 300" aria-hidden="true"><rect width="400" height="300" fill="#4a4f57"/><rect x="40" y="110" width="320" height="80" rx="4" fill="#5c626b" stroke="#777e88"/>
  <text x="200" y="160" text-anchor="middle" font-family="IBM Plex Mono" font-size="20" font-weight="500" fill="#d9dde3" letter-spacing="2">${esc(vin)}</text>
  <text x="200" y="98" text-anchor="middle" font-family="IBM Plex Sans" font-size="12" fill="#c5cad2">Stamped number · bulkhead</text></svg>
  <span class="code" aria-hidden="true">CODE ${esc(codeText)}</span><span class="tag" aria-hidden="true">In-app photo</span></div>`;
}
export function docPhoto(title = 'Part-exchange invoice') {
  const lines = [90, 110, 130, 150, 170, 190, 210, 230].map((y) => `<rect x="84" y="${y}" width="${120 + (y * 7) % 100}" height="8" rx="2" fill="#d8d2c4"/>`).join('');
  return `<div class="photo doc" role="img" aria-label="${esc(title)} (demo specimen)"><svg viewBox="0 0 400 300" aria-hidden="true"><rect width="400" height="300" fill="#cfc8b8"/><rect x="60" y="30" width="280" height="240" fill="#fbf8f2" stroke="#b8b0a0" transform="rotate(-2 200 150)"/>
  <g transform="rotate(-2 200 150)"><text x="84" y="66" font-family="IBM Plex Sans" font-weight="600" font-size="14" fill="#333">${esc(title)}</text>${lines}
  <text x="84" y="252" font-family="IBM Plex Mono" font-size="10" fill="#888">SPECIMEN · DEMO</text></g></svg><span class="tag" aria-hidden="true">Document</span></div>`;
}

/* A QR drawn from a seed. Decorative in the demo: it encodes nothing. */
export function qrCells(seedN = 7) {
  let s = seedN;
  const n = 25, cells = [];
  const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const inF = (x < 8 && y < 8) || (x > 16 && y < 8) || (x < 8 && y > 16);
    if (!inF && rnd() > 0.52) cells.push([x, y]);
  }
  return { n, cells, finders: [[0, 0], [18, 0], [0, 18]] };
}
export function qr(seedN = 7, label = 'QR code (demo)') {
  const { n, cells, finders } = qrCells(seedN);
  const f = finders.map(([x, y]) => `<rect x="${x}" y="${y}" width="7" height="7" fill="#0f1c35"/><rect x="${x + 1}" y="${y + 1}" width="5" height="5" fill="#fff"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3" fill="#0f1c35"/>`).join('');
  return `<svg viewBox="0 0 ${n} ${n}" role="img" aria-label="${esc(label)}" shape-rendering="crispEdges">${cells.map(([x, y]) => `<rect x="${x}" y="${y}" width="1" height="1" fill="#0f1c35"/>`).join('')}${f}</svg>`;
}

export const km = (n) => `${nf(n)} km`;

/* Verification chip: one word per state, never colour alone. */
const VCHIP = {
  'not-started': ['c-neutral', 'Not started', ''], review: ['c-info', 'In review', 'clock'], action: ['c-np', 'Action needed', 'alert'],
  verified: ['c-ok', 'Verified', 'check'], revoked: ['c-bad', 'Revoked', 'x'], rejected: ['c-bad', 'Rejected', 'x'], optional: ['c-neutral', 'Optional', '']
};
export const vchip = (state) => { const [c, t, i] = VCHIP[state] || VCHIP['not-started']; return chip(c, t, i); };

/* Batch row result. */
const BROW = { valid: ['c-info', 'Valid', ''], refused: ['c-bad', 'Refused', 'x'], rehearsed: ['c-ok', 'Rehearsed', 'check'], written: ['c-ok', 'Written', 'check'], registered: ['c-sup', 'Already registered', ''] };
export const brow = (state) => { const [c, t, i] = BROW[state] || BROW.valid; return chip(c, t, i); };

export const kpi = (label, n, sub = '') => `<div class="card kpi"><div class="lbl">${esc(label)}</div><div class="n">${n}</div>${sub ? `<div class="xs muted">${sub}</div>` : ''}</div>`;
