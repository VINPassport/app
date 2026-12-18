/* Demo state, kept in this browser only. Nothing personal: every value is demo data. */
import { seed, VERSION, SOURCES, outOfDate, validUntil } from './data.js';
import { rid } from './lib.js';

const KEY = 'vp-demo-v1';
export const FACTORS = { real: 1, fast: 0.2, instant: 0 };

/* One id per browser tab, so a job left running in a closed tab can be told apart. */
export const TAB = (() => {
  try {
    let t = sessionStorage.getItem('vp-demo-tab');
    if (!t) { t = rid('tab'); sessionStorage.setItem('vp-demo-tab', t); }
    return t;
  } catch { return rid('tab'); }
})();

let state = null;
const listeners = new Set();
export const S = () => state;
export const factor = () => (state && state.speed in FACTORS ? FACTORS[state.speed] : FACTORS.fast);
export const onExternalChange = (fn) => listeners.add(fn);

export function load() {
  try { state = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { state = null; }
  if (!state || state.v !== VERSION) reset();
  return state;
}
export function save() {
  state.rev = (state.rev || 0) + 1;
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode: the demo still runs, it just won't survive a reload */ }
}
/* Heartbeats for this tab's jobs, written without disturbing anything another tab changed. */
export function saveBeats(now) {
  try {
    const disk = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!disk || disk.v !== VERSION) return;
    let touched = false;
    for (const j of disk.jobs) if (j.tabId === TAB && j.state === 'running') { j.beat = now; touched = true; }
    if (touched) localStorage.setItem(KEY, JSON.stringify(disk));
    for (const j of state.jobs) if (j.tabId === TAB && j.state === 'running') j.beat = now;
  } catch { /* ignore */ }
}
export function reset() {
  const keep = state ? { speed: state.speed } : {};
  state = seed(Date.now(), TAB, FACTORS[keep.speed] ?? FACTORS.fast);
  Object.assign(state, keep);
  save();
}

window.addEventListener('storage', (e) => {
  if (e.key !== KEY) return;
  let next = null;
  try { next = JSON.parse(e.newValue || 'null'); } catch { next = null; }
  if (!next || next.v !== VERSION) return;
  const meaningful = !state || next.rev !== state.rev;
  state = next;
  if (meaningful) listeners.forEach((fn) => fn());
});

/* ---------- lookups ---------- */
export const asset = (id) => state.assets.find((a) => a.id === id);
export const person = (id) => state.people.find((p) => p.id === id);
export const biz = (id) => state.businesses.find((b) => b.id === id);
export const me = () => person(state.me);
export const myBiz = () => biz(me().businessId);
export const recordsFor = (assetId) => state.records.filter((r) => r.assetId === assetId)
  .sort((a, b) => new Date(b.at) - new Date(a.at));
export const certsFor = (assetId) => state.certificates.filter((c) => c.assetId === assetId);
/* Grades counted from the records themselves, so a summary always matches the timeline. */
export const gradeSummary = (assetId) => {
  const n = { inspected: 0, checked: 0, declared: 0 };
  for (const r of recordsFor(assetId)) if (r.state !== 'refused' && r.state !== 'awaiting' && n[r.grade] != null) n[r.grade] += 1;
  return [['inspected', 'Inspected'], ['checked', 'Checked'], ['declared', 'Declared']].filter(([k]) => n[k]).map(([k, l]) => `${n[k]} ${l}`).join(' · ');
};
/* Where an item's proof would come from, and whether that record is too old for an item that expires. */
export const sourceOf = (a, id) => (a.sources && a.sources[id]) || a.defaultSource || { writer: a.keeperId, grade: 'inspected', source: 'trade', at: a.createdAt };
export const staleUntil = (a, id) => { const it = { claimId: id, recordedAt: sourceOf(a, id).at }; return outOfDate(it) ? validUntil(it) : null; };
export const certByCode = (code) => state.certificates.find((c) => c.code.toUpperCase() === String(code).toUpperCase());
export const certById = (id) => state.certificates.find((c) => c.id === id);
export const requestById = (id) => state.requests.find((r) => r.id === id);
export const requestByCode = (code) => state.requests.find((r) => r.code.toUpperCase() === String(code).toUpperCase());
export const jobById = (id) => state.jobs.find((j) => j.id === id);
export const stock = () => state.assets.filter((a) => a.keeperId === 'biz-brightmere');

/* Who wrote something: a member business, a person, or a named source. */
export function writerInfo(id) {
  const b = biz(id);
  if (b) return { name: b.name, biz: true, verified: b.verified, kind: '' };
  const p = person(id);
  if (p) return { name: p.name, biz: false, verified: false, kind: p.role === 'Owner' ? 'Owner' : '' };
  return SOURCES[id] || { name: String(id), biz: true, verified: false };
}

/* ---------- who is using the demo right now ---------- */
const ME = { trade: 'p-sam', owner: 'p-jordan', manufacturer: 'p-lena', staff: 'p-ana', reader: 'p-sam' };
export const view = () => (state.viewAs === 'reader' ? 'trade' : state.viewAs || 'trade');
export const meId = () => ME[view()] || 'p-sam';
export const mePerson = () => person(meId());
export const myBizId = () => (mePerson().businessId || null);
export const isOwner = () => view() === 'owner';
/* Assets the current view keeps: the dealer's stock, or the owner's own. */
export const mine = () => state.assets.filter((a) => a.keeperId === (isOwner() ? 'p-jordan' : 'biz-brightmere'));
export const keeps = (a) => !!a && a.keeperId === (isOwner() ? 'p-jordan' : 'biz-brightmere');

/* Every action in a business account is logged against the person. */
export function logAction(did, extra = {}) {
  state.log = state.log || [];
  state.log.unshift({ id: rid('l'), at: Date.now(), who: meId(), did, ...extra });
}

/* The last reading on record, refused ones left out. Hours for boats and machines. */
export function lastReading(assetId) {
  const recs = state.records.filter((r) => r.assetId === assetId && r.state !== 'refused' && r.state !== 'awaiting' && r.values);
  let best = null;
  for (const r of recs) {
    const v = r.values.odometerKm ?? r.values.engineHours;
    if (v == null) continue;
    if (!best || v > best.value) best = { value: v, at: r.at, unit: r.values.engineHours != null ? 'h' : 'km' };
  }
  return best;
}

/* Who may write records on an asset. Older stock has just its keeper. */
export function writersFor(a) {
  if (!a.writers) a.writers = [{ writerId: a.keeperId, role: a.keeperId.startsWith('p-') ? 'Keeper' : 'Keeper (stock)', since: a.createdAt, status: 'active' }];
  return a.writers;
}
