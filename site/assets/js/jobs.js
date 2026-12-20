/* Proof jobs, simulated with the times measured on real devices (17 Dec 2026).
   Saving never blocks: a job runs in the background and its pill updates wherever it shows. */
import { S, save, saveBeats, TAB, factor, asset, certById, view } from './store.js';
import { DECISIONS } from './decisions.js';
import { rid } from './lib.js';

/* Seconds, [shortest, longest]. "batch" is one item among several proved side by side. */
const TIMES = {
  laptop: { register: [25, 25], record: [42, 49], claim: [42, 49], comparison: [89, 89], batch: [50, 57] },
  phone: { register: [37, 37], record: [71, 71], claim: [71, 71], comparison: [141, 141], batch: [71, 71] },
  connector: { register: [2, 3], record: [2.6, 3.7], claim: [2.6, 3.7], comparison: [3.7, 5.5], batch: [2.6, 3.7] },
  server: { register: [2, 2], record: [2.6, 2.6], claim: [2.6, 2.6], comparison: [3.7, 3.7], batch: [2.6, 3.7] }
};
const LABEL = { 'laptop.batch': '42 to 57 s' };
const rangeLabel = ([lo, hi]) => (lo === hi ? `about ${lo} s` : `${lo} to ${hi} s`);

export function timesFor(kind, device) {
  const where = DECISIONS.proofsMade === 'fallback-server' && device !== 'connector' ? 'server' : device;
  const t = (TIMES[where] || TIMES.laptop)[kind] || TIMES.laptop.record;
  return { span: t, label: LABEL[`${where}.${kind}`] || rangeLabel(t) };
}

export function start({ kind, label, sub = '', assetId = null, device = 'laptop', onDone = null, mb = 0, scope = null }) {
  const f = factor();
  const now = Date.now();
  let secs, range = '';
  if (kind === 'passport') secs = 60;
  else if (kind === 'prepare') secs = 8;
  else {
    const t = timesFor(kind, device);
    secs = t.span[0] + Math.random() * (t.span[1] - t.span[0]);
    range = t.label;
  }
  const job = {
    id: rid('j'), kind, label, sub, assetId, device, mb, range, onDone, scope: scope || view(),
    startedAt: now, durationMs: Math.round(secs * 1000 * f), factor: f || 1,
    state: 'running', tabId: TAB, beat: now
  };
  S().jobs.push(job);
  if (job.durationMs === 0) finish(job, now);
  return job;
}

/* What a pill says right now. Never a percentage: the time inside a proof can't be measured. */
export function phase(job, now = Date.now()) {
  if (!job) return { p: 'none' };
  if (job.state === 'done') return { p: job.kind === 'prepare' ? 'ready' : 'ok' };
  if (job.state === 'refused') return { p: 'ref' };
  if (job.state === 'waiting') return { p: 'wait' };
  const el = Math.max(0, now - job.startedAt);
  const left = job.startedAt + job.durationMs - now;
  if (left <= 0) return { p: job.kind === 'prepare' ? 'ready' : 'ok' };
  if (job.kind === 'passport') return { p: 'sub' };
  if (job.kind === 'prepare') return { p: 'prep', detail: `${Math.floor(job.mb * el / job.durationMs)} of ${job.mb} MB` };
  const sendWindow = Math.min(1600 * Math.max(job.factor, 0.5), job.durationMs * 0.3);
  if (left <= sendWindow) return { p: 'send' };
  return { p: 'seal', t: el / 1000 / job.factor, range: job.range };
}

export const isRunning = (job, now = Date.now()) => job.state === 'running' && now < job.startedAt + job.durationMs;

function apply(effect, now) {
  if (!effect) return;
  const st = S();
  if (effect.t === 'record') {
    const r = st.records.find((x) => x.id === effect.id);
    if (r) r.state = 'on-record';
    /* A record on record can answer more questions: "Needs a record first" turns Ready, or a fact rules one out. */
    const a = r && asset(r.assetId);
    if (a && a.items && effect.unlock) for (const [k, v] of Object.entries(effect.unlock)) if (k in a.items && a.items[k] !== 'proven') a.items[k] = v;
  } else if (effect.t === 'item') {
    const c = certById(effect.cert);
    const it = c && c.items.find((i) => i.claimId === effect.claim);
    if (it) { it.state = 'proven'; it.provenAt = now; }
    const a = c && asset(c.assetId);
    if (a && a.items) {
      a.items[effect.claim] = 'proven';
      a.provenAt = a.provenAt || {};
      a.provenAt[effect.claim] = now;
      if (effect.claim === 'mileageUnder' && it) a.provenRung = it.rung;
    }
  } else if (effect.t === 'asset') {
    const a = asset(effect.id);
    if (a) a.passport = 'created';
  } else if (effect.t === 'battery') {
    const b = (st.batteries || []).find((x) => x.id === effect.id);
    if (b) b.state = 'issued';
  } else if (effect.t === 'verdict') {
    const v = (st.verdicts || []).find((x) => x.id === effect.id);
    if (v) { v.state = 'proven'; v.provenAt = now; }
  } else if (effect.t === 'prover') {
    st.prover[effect.device] = 'ready';
  } else if (effect.t === 'admit') {
    const k = st.cases.find((x) => x.id === effect.id);
    if (k) {
      k.state = 'verified'; k.admittedAt = now;
      if (k.steps.length) k.steps[k.steps.length - 1] = { state: 'verified', detail: 'Admitted by VINPassport' };
      /* An admitted business joins the directory under its own record-writer name. */
      if (!k.owner && !st.businesses.some((b) => b.caseId === k.id)) {
        const slug = k.name.toLowerCase().replace(/\(demo\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        const words = k.name.replace(/\(demo\)/g, '').trim().split(/\s+/);
        st.businesses.push({ id: `biz-${k.id}`, caseId: k.id, name: k.name, short: (words[0][0] + (words[1] ? words[1][0] : '')).toUpperCase(),
          kind: k.kind === 'Manufacturer' ? 'manufacturer' : 'dealership', kindLabel: k.kind === 'Manufacturer' ? 'Manufacturer' : 'Dealership', verified: true, writerIdentity: slug, since: new Date(now).toISOString().slice(0, 10), status: 'verified' });
      }
    }
    if (st.applicant && effect.id === 'case-applicant') st.applicant.admitted = true;
  } else if (effect.t === 'correction') {
    const k = st.corrections.find((x) => x.id === effect.id);
    if (k) k.state = 'made';
  }
}

export function finish(job, now = Date.now()) {
  job.state = 'done';
  job.doneAt = job.startedAt + job.durationMs;
  apply(job.onDone, now);
}

export function resume(id) {
  const job = S().jobs.find((j) => j.id === id);
  if (!job || job.state !== 'waiting') return;
  const now = Date.now();
  job.startedAt = now - (job.pausedMs || 0);
  job.state = 'running';
  job.tabId = TAB;
  job.beat = now;
  const r = job.onDone && job.onDone.t === 'record' && S().records.find((x) => x.id === job.onDone.id);
  if (r) r.state = 'sealing';
}

/* Called twice a second. Returns true when something finished or stopped, so the screen can redraw. */
let lastBeat = 0;
export function tick(now = Date.now()) {
  let changed = false;
  for (const job of S().jobs) {
    if (job.state !== 'running') continue;
    if (job.tabId === TAB) {
      if (now >= job.startedAt + job.durationMs) { finish(job, now); changed = true; }
    } else if (now - (job.beat || 0) > 5000) {
      /* Its tab went away. A proof in a closed tab stops, so it waits here to resume. */
      if ((job.beat || 0) >= job.startedAt + job.durationMs) finish(job, now);
      else {
        job.state = 'waiting';
        job.pausedMs = Math.max(0, (job.beat || job.startedAt) - job.startedAt);
        const r = job.onDone && job.onDone.t === 'record' && S().records.find((x) => x.id === job.onDone.id);
        if (r) r.state = 'waiting';
      }
      changed = true;
    }
  }
  if (changed) save();
  else if (now - lastBeat > 2000) { lastBeat = now; saveBeats(now); }
  return changed;
}

export const runningJobs = (now = Date.now(), scope = view()) => S().jobs.filter((j) => j.kind !== 'prepare' && isRunning(j, now) && (!scope || (j.scope || 'trade') === scope));

/* Start fetching the prover the first time a form opens, so the first save rarely waits for it. */
export function warmProver(device = 'laptop') {
  const st = S();
  if ((st.prover[device] || 'none') !== 'none') return null;
  st.prover[device] = 'fetching';
  const job = start({ kind: 'prepare', label: 'Prover', sub: device === 'phone' ? 'First use on this phone' : 'First use on this computer', mb: 29.7, onDone: { t: 'prover', device } });
  save();
  return job;
}
