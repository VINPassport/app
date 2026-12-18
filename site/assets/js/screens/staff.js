/* Staff console, low detail: S1 verification queue, S2 directory, S3 corrections and disputes. */
import { esc, ic, proseDate } from '../lib.js';
import { S, save, mePerson } from '../store.js';
import { desktopShell } from '../shells.js';
import { chip, vchip, jobPill } from '../parts.js';
import { start, isRunning } from '../jobs.js';
import { stepNames, syncCase } from './settings.js';

const shell = (nav, body) => desktopShell({ kind: 'staff', nav }, body);
const today = () => new Date().toISOString().slice(0, 10);
const isOpen = (k) => !['verified', 'rejected'].includes(k.state);
const caseById = (id) => S().cases.find((k) => k.id === id);

/* ---------- S1 Verification queue ---------- */
function caseActions(k) {
  const st = S();
  if (k.state === 'rejected') return `<div class="note bad small">${ic('x')}<span>${esc(k.steps[k.steps.length - 1].detail)}</span></div>`;
  if (k.state === 'verified') {
    return `<div class="note small">${ic('check')}<span>${k.owner ? `${esc(k.name)} is verified.` : `Admitted ${proseDate(k.admittedAt)}. ${esc(k.name)} writes records under its own name now.`}</span></div>`;
  }
  const job = k.admitJob && st.jobs.find((j) => j.id === k.admitJob);
  if (job && isRunning(job)) return `<div class="row gap12 wrap"><span class="small">Admitting ${esc(k.name)}</span>${jobPill(job.id)}</div>`;
  const allDone = k.steps.every((s) => s.state === 'verified');
  const admit = k.owner ? '' : allDone
    ? `<span class="row gap8 small muted">Then <button type="button" class="btn p" data-action="case-admit" data-v="${k.id}">Admit</button></span>`
    : '<span class="row gap8 small muted">Then <button type="button" class="btn s" data-action="blocked" aria-disabled="true" data-msg="Admit once every step is verified.">Admit</button><span class="xs">written after approval</span></span>';
  return `<div class="row sp wrap gap12"><div class="row gap8 wrap">${allDone && !k.owner ? '' : `<button type="button" class="btn p" data-action="case-approve" data-v="${k.id}">Approve</button>`}
   <button type="button" class="btn s" data-action="case-more" data-v="${k.id}">Ask for more</button><button type="button" class="btn d" data-action="case-reject" data-v="${k.id}">Reject</button></div>${admit}</div>`;
}
function queue({ q }) {
  const st = S();
  const open = st.cases.filter(isOpen);
  const sel = caseById(q.get('case')) || open[0] || st.cases[0];
  const items = open.map((k) => `<a class="opt ac" href="#/staff/verification?case=${k.id}" ${k === sel ? 'aria-current="true"' : ''}><span class="col gap2 grow"><span class="h4">${esc(k.name)}</span><span class="xs muted">${esc(k.kind)}</span></span>${vchip(k.state)}</a>`).join('');
  const admitted = st.businesses.filter((b) => b.status === 'verified' && b.since).sort((a, b) => String(b.since).localeCompare(String(a.since))).slice(0, 4)
    .map((b) => `<li class="row sp gap8 small"><span>${esc(b.name)}</span><span class="muted nowrap">${proseDate(b.since)}</span></li>`).join('');
  const names = sel ? stepNames(sel) : [];
  const detail = sel ? `<section class="card col gap16" aria-labelledby="case-h"><div class="row sp wrap gap8"><div class="col gap4"><h2 class="h2" id="case-h">${esc(sel.name)}</h2>
     <span class="small muted">${esc(sel.kind)} · ${esc(sel.person)} · opened ${proseDate(sel.opened)}</span></div>${vchip(sel.state)}</div>
    <ol class="vsteps">${sel.steps.map((s, i) => `<li><span class="n">${i + 1}</span><div class="col gap2"><span class="small"><b>${esc(names[i])}</b></span><span class="xs muted">${esc(s.detail)}</span></div><div class="acts">${vchip(s.state)}</div></li>`).join('')}</ol>
    ${caseActions(sel)}<p class="xs muted">Provider results are demo text. Staff see results, never the documents themselves.</p></section>`
    : '<div class="card col gap8 center"><p class="small muted">The queue is empty.</p></div>';
  return { title: 'Verification queue', html: shell('verification', `<h1 class="h1">Verification queue</h1>
   <div class="queue-grid"><div class="col gap16"><nav class="col gap8" aria-label="Open cases">${items || '<p class="small muted">No open cases.</p>'}</nav>
    ${admitted ? `<section class="card col gap8" aria-labelledby="adm-h"><h2 class="lbl" id="adm-h">Recently admitted</h2><ul class="plain col gap8">${admitted}</ul><a class="small b" href="#/staff/directory">Open the directory</a></section>` : ''}</div>${detail}</div>`) };
}

/* ---------- S2 Directory ---------- */
function directory() {
  const st = S();
  const f = ((st.ui && st.ui.dirFind) || '').trim().toLowerCase();
  const list = st.businesses.filter((b) => b.kind !== 'staff')
    .filter((b) => !f || [b.name, b.kindLabel, b.writerIdentity].join(' ').toLowerCase().includes(f));
  const rows = list.map((b) => {
    const revoked = b.status === 'revoked';
    const ctl = revoked ? (b.revokedInDemo ? `<button type="button" class="btn g xs" data-action="dir-undo" data-v="${b.id}">Undo in the demo<span class="sr">: ${esc(b.name)}</span></button>` : '')
      : `<button type="button" class="btn d xs" data-action="dir-revoke" data-v="${b.id}">Revoke<span class="sr"> ${esc(b.name)}</span></button>`;
    return `<tr><th scope="row" class="small"><b>${esc(b.name)}</b></th><td class="small">${esc(b.kindLabel)}</td><td class="mono small">${esc(b.writerIdentity || '')}${b.since ? ` · ${proseDate(b.since)}` : ''}</td>
     <td>${revoked ? `${vchip('revoked')} <span class="xs muted nowrap">${proseDate(b.revokedAt)}</span>` : vchip('verified')}</td><td class="ta-r">${ctl}</td></tr>`;
  }).join('');
  return { title: 'Directory', html: shell('directory', `<div class="pagehead"><h1 class="h1">Directory</h1>
   <label class="search w260">${ic('search')}<span class="sr">Find a business</span><input type="search" id="dirFind" data-field="dirFind" value="${esc((st.ui && st.ui.dirFind) || '')}" placeholder="Find a business" autocomplete="off"></label></div>
  ${rows ? `<table class="tbl"><caption class="sr">Verified businesses and their record-writer identity</caption><thead><tr><th scope="col">Business</th><th scope="col">Kind</th><th scope="col">Record-writer identity</th><th scope="col">Status</th><th scope="col"><span class="sr">Revoke</span></th></tr></thead><tbody>${rows}</tbody></table>`
    : '<div class="card col gap8 center"><p class="small muted">No business matches.</p></div>'}
  <p class="xs muted">Revoking stops new records. Records a business already wrote stay, marked as its own, and readers see when it was revoked.</p>`) };
}

/* ---------- S3 Corrections and disputes ---------- */
const VOTE = { for: ['c-ok', 'For', 'check'], against: ['c-bad', 'Against', 'x'] };
function correctionCard(k) {
  const st = S();
  const n = k.votes.length;
  const need = Math.floor(n / 2) + 1;
  const fors = k.votes.filter((v) => v === 'for').length;
  const against = k.votes.filter((v) => v === 'against').length;
  const votes = k.votes.map((v, i) => { const [c, l, ic2] = VOTE[v] || ['c-neutral', 'Waiting', '']; return `<div class="card tight col gap8 vote"><span class="small"><b>Registrar ${i + 1}</b>${i === k.mine ? ' (you)' : ''}</span>${chip(c, l, ic2)}</div>`; }).join('');
  const job = k.job && st.jobs.find((j) => j.id === k.job);
  const stateChip = { voting: chip('c-np', 'Voting'), majority: chip('c-info', 'Being written', 'clock'), made: chip('c-ok', 'Made', 'check'), rejected: chip('c-bad', 'Not made', 'x') }[k.state] || '';
  let foot;
  if (k.state === 'voting') {
    foot = `<span class="small"><b>${fors} of ${need}</b> votes for, out of ${n} registrars.${against ? ` ${against} against.` : ''}</span>
     ${k.votes[k.mine] ? `<span class="small muted">You voted ${k.votes[k.mine]}. Waiting for the others.</span>` : `<button type="button" class="btn p" data-action="vote" data-v="${k.id}">Cast your vote</button>`}`;
  } else if (k.state === 'majority') foot = `<span class="small">Majority reached. The correction is being written.</span>${job ? jobPill(job.id) : ''}`;
  else if (k.state === 'made') foot = '<span class="small">Made. A new record corrects it; the old record stays, marked as corrected.</span>';
  else foot = `<span class="small">${against} of ${n} registrars voted against. Nothing changes on the record.</span>`;
  return `<section class="card col gap16" aria-labelledby="${k.id}-h"><div class="row sp wrap gap8"><div class="col gap4"><div class="lbl">Correction ${k.id} · ${esc(k.label)}</div><h2 class="h2" id="${k.id}-h">${esc(k.title)}</h2></div>${stateChip}</div>
   <p class="small">Raised by ${esc((st.businesses.find((b) => b.id === k.raisedBy) || {}).name || 'a business')} on ${proseDate(k.raisedAt)}. A correction needs a majority of the registrars.</p>
   <div class="votes">${votes}</div><div class="row sp wrap gap12">${foot}</div></section>`;
}
function corrections() {
  const list = S().corrections || [];
  return { title: 'Corrections and disputes', html: shell('corrections', `<h1 class="h1">Corrections and disputes</h1>${list.map(correctionCard).join('') || '<div class="card col gap8 center"><p class="small muted">Nothing to vote on.</p></div>'}`) };
}

export const routes = [
  [/^\/staff\/verification$/, queue],
  [/^\/staff\/directory$/, directory],
  [/^\/staff\/corrections$/, corrections]
];

/* ---------- fields and actions ---------- */
const touch = (c) => { save(); c.rerender(); };
export const fields = {
  dirFind: (el, ev, c) => { const st = S(); st.ui = st.ui || {}; st.ui.dirFind = el.value; touch(c); }
};

export const actions = {
  'case-approve': (el, ev, c) => {
    const k = caseById(el.dataset.v);
    if (!k) return;
    const me = mePerson().name;
    const last = k.steps.length - 1;
    let changed = 0;
    k.steps.forEach((s, i) => {
      if ((k.owner || i < last) && s.state === 'review') { s.state = 'verified'; s.detail = `${s.detail} · approved by ${me}`; changed += 1; }
    });
    if (!k.owner && k.steps.slice(0, last).every((s) => s.state === 'verified') && k.steps[last].state !== 'verified') {
      k.steps[last] = { state: 'verified', detail: `Approved by ${me} · ${proseDate(today())}. Admit to finish.` };
      changed += 1;
    }
    if (!changed) {
      const i = k.steps.findIndex((s) => ['action', 'not-started'].includes(s.state));
      c.toast(i >= 0 ? `Nothing is waiting for staff. Step ${i + 1} is with ${k.person}.` : 'Nothing is waiting for staff.');
      return;
    }
    syncCase(k);
    touch(c);
    c.toast(k.steps.every((s) => s.state === 'verified') && !k.owner ? 'Approved. Admit to finish.' : 'Approved what was waiting.');
  },
  'case-more': (el, ev, c) => {
    const k = caseById(el.dataset.v);
    if (!k) return;
    const names = stepNames(k);
    const opts = k.steps.map((s, i) => [i, s]).filter(([i, s]) => (k.owner || i < k.steps.length - 1) && s.state !== 'not-started');
    const first = (opts.find(([, s]) => s.state === 'review') || opts[0] || [0])[0];
    c.modal({
      title: `Ask ${k.person} for more`,
      body: `<div class="field"><label for="more-step">Which step</label><select class="select full" id="more-step">${opts.map(([i]) => `<option value="${i}" ${i === first ? 'selected' : ''}>${i + 1}. ${esc(names[i])}</option>`).join('')}</select></div>
       <div class="field"><label for="more-text">What's missing</label><textarea class="ta" id="more-text" placeholder="For example: the extract must name ${esc(k.person)}"></textarea></div>`,
      buttons: [{ label: 'Cancel', action: 'modal-close' }, { label: 'Send', cls: 'p', action: 'case-more-send', v: k.id }]
    });
  },
  'case-more-send': (el, ev, c) => {
    const k = caseById(el.dataset.v);
    const sel = document.getElementById('more-step');
    const t = document.getElementById('more-text');
    if (!t || !t.value.trim()) { c.toast('Say what is missing first.'); if (t) t.focus(); return; }
    const i = Number(sel ? sel.value : 0);
    k.steps[i] = { state: 'action', detail: t.value.trim() };
    const last = k.steps.length - 1;
    if (!k.owner && k.steps[last].state !== 'not-started') k.steps[last] = { state: 'not-started', detail: 'VINPassport admits the profile once every step is done' };
    syncCase(k);
    save();
    c.closeModal();
    c.toast(`Sent to ${k.person}.`);
  },
  'case-reject': (el, ev, c) => {
    const k = caseById(el.dataset.v);
    if (!k) return;
    c.modal({
      title: `Reject ${k.name}?`,
      body: `<p class="small">${esc(k.person)} is told the reason and can apply again. Nothing is written.</p><div class="field"><label for="rej-text">Reason</label><textarea class="ta" id="rej-text"></textarea></div>`,
      buttons: [{ label: 'Cancel', action: 'modal-close' }, { label: 'Reject', cls: 'd', action: 'case-reject-confirm', v: k.id }]
    });
  },
  'case-reject-confirm': (el, ev, c) => {
    const k = caseById(el.dataset.v);
    const t = document.getElementById('rej-text');
    if (!t || !t.value.trim()) { c.toast('Give a reason first.'); if (t) t.focus(); return; }
    k.steps[k.steps.length - 1] = { state: 'rejected', detail: `Rejected by ${mePerson().name}: ${t.value.trim()}` };
    k.state = 'rejected';
    save();
    c.closeModal();
    c.toast(`${k.name} rejected.`);
  },
  'case-admit': (el, ev, c) => {
    const k = caseById(el.dataset.v);
    if (!k || !k.steps.every((s) => s.state === 'verified')) return;
    k.admitJob = start({ kind: 'register', label: `${k.name} · admission`, sub: `Admitted by ${mePerson().name}`, device: 'connector', onDone: { t: 'admit', id: k.id }, scope: 'staff' }).id;
    touch(c);
    c.announce(`Admitting ${k.name}.`);
  },
  'dir-revoke': (el, ev, c) => {
    const b = S().businesses.find((x) => x.id === el.dataset.v);
    if (!b) return;
    c.modal({
      title: `Revoke ${b.name}?`,
      body: `<p class="small">${esc(b.name)} can't write new records. Records it already wrote stay, marked as its own, and readers see the date it was revoked.</p>`,
      buttons: [{ label: 'Cancel', action: 'modal-close' }, { label: 'Revoke', cls: 'd', action: 'dir-revoke-confirm', v: b.id }]
    });
  },
  'dir-revoke-confirm': (el, ev, c) => {
    const b = S().businesses.find((x) => x.id === el.dataset.v);
    Object.assign(b, { verified: false, status: 'revoked', revokedAt: today(), revokedInDemo: true });
    save();
    c.closeModal();
    c.toast(`${b.name} revoked.`);
  },
  'dir-undo': (el, ev, c) => {
    const b = S().businesses.find((x) => x.id === el.dataset.v);
    Object.assign(b, { verified: true, status: 'verified', revokedAt: null, revokedInDemo: false });
    touch(c);
    c.toast(`${b.name} restored. Only the demo can undo a revoke.`);
  },
  vote: (el, ev, c) => {
    const k = S().corrections.find((x) => x.id === el.dataset.v);
    if (!k) return;
    c.modal({
      title: `Your vote on ${k.id}`,
      body: `<p class="small"><b>${esc(k.title)}</b> · ${esc(k.label)}</p><p class="small muted">If the majority votes for, a new record corrects it. The old record stays, marked as corrected.</p>`,
      buttons: [{ label: 'Cancel', action: 'modal-close' }, { label: 'Vote against', cls: 'd', action: 'vote-cast', v: `${k.id}|against` }, { label: 'Vote for', cls: 'p', action: 'vote-cast', v: `${k.id}|for` }]
    });
  },
  'vote-cast': (el, ev, c) => {
    const [id, v] = el.dataset.v.split('|');
    const k = S().corrections.find((x) => x.id === id);
    if (!k) return;
    k.votes[k.mine] = v;
    const need = Math.floor(k.votes.length / 2) + 1;
    if (k.votes.filter((x) => x === 'for').length >= need) {
      k.state = 'majority';
      k.job = start({ kind: 'record', label: `${k.id} · correction`, sub: 'Majority of registrars', device: 'connector', onDone: { t: 'correction', id: k.id }, scope: 'staff' }).id;
    } else if (k.votes.filter((x) => x === 'against').length >= need) k.state = 'rejected';
    save();
    c.closeModal();
    c.toast(v === 'for' ? 'Voted for.' : 'Voted against.');
  }
};
