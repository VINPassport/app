/* C1 Make a certificate: Asset, Purpose, Items, Tick up to 8, Generate, then Share (C2). */
import { esc, ic, nf, clock, plural, proseDate, code as newCode, rid } from '../lib.js';
import { S, save, asset, stock, certsFor, requestById, certById, isOwner, mine, meId, logAction, sourceOf, staleUntil } from '../store.js';
import { Q, GROUPS, PURPOSES, purposeOf, shownFor, LADDERS, MAX_ITEMS, ABSENCE } from '../data.js';
import { isCompare } from '../catalogue.mjs';
import { DECISIONS } from '../decisions.js';
import { start } from '../jobs.js';
import { desktopShell, phoneShell } from '../shells.js';
import { STATE, counter, stepsD, stepsM, atype, ps, jobPill } from '../parts.js';

const C1S = ['Asset', 'Purpose', 'Items', 'Tick up to 8', 'Generate', 'Share'];

export const itemLabel = (id, rung) => (id === 'mileageUnder' && rung ? `${Q[id].openLabel} ${nf(rung)} ${LADDERS.mileageUnder.unit}` : Q[id].label);
const ladderMet = (a, r) => a.meterKm != null && a.meterKm <= r;
const firstRung = (a) => LADDERS.mileageUnder.rungs.find((r) => ladderMet(a, r)) || null;
export const tickable = (a, id) => {
  const s = a.items && a.items[id];
  if (s !== 'ready' && s !== 'proven') return false;
  if (staleUntil(a, id)) return false;
  return id !== 'mileageUnder' || !!firstRung(a);
};
const draft = () => S().drafts.cert;

function newDraft(assetId, purposeId = 'selling', requestId = null) {
  const a = asset(assetId);
  const p = purposeOf(purposeId);
  const req = requestId && requestById(requestId);
  const wanted = req ? req.items : p.ticks;
  return { assetId, purpose: p.id, requestId, ticks: wanted.filter((id) => tickable(a, id)).slice(0, MAX_ITEMS), rung: a.provenRung || firstRung(a), showAll: false, blocked: null };
}

function head(cur, a, d) {
  if (isOwner()) return `${a ? `<p class="small muted">${esc(a.name)}</p>` : ''}${stepsM(C1S, cur)}`;
  const crumbs = a ? `<nav class="crumbs" aria-label="Breadcrumb"><a href="#/assets/${a.id}">${esc(a.short)}</a> / Make a certificate</nav>` : '<nav class="crumbs" aria-label="Breadcrumb"><a href="#/stock">Stock</a> / Make a certificate</nav>';
  const sub = a ? `<p class="muted">${esc(a.name)} · <span class="mono">${esc(a.identifier)}</span></p>` : '<p class="muted">Pick the vehicle first.</p>';
  const back = (k) => (cur < 5 && !(d && d.requestId && k < 4) ? `#/certificates/new/${k}` : null);
  return `${crumbs}<div class="pagehead"><div class="col gap4"><h1 class="h1">Make a certificate</h1>${sub}</div></div>${stepsD(C1S, cur, back)}`;
}
const shell = (body, nav = 'certificates') => (isOwner()
  ? phoneShell({ tabs: false, back: '#/certificates', backLabel: 'Certificates' }, `<div class="col gap16">${body}</div>`)
  : desktopShell({ kind: 'trade', nav }, body));
const btnNext = (label, href, block) => (block
  ? `<button type="button" class="btn p big" data-action="blocked" aria-disabled="true" data-msg="${esc(block)}">${esc(label)}${ic('right')}</button>`
  : `<a class="btn p big" href="${href}">${esc(label)}${ic('right')}</a>`);

/* ---------- 1 Pick the asset ---------- */
function step1() {
  const st = S();
  const term = ((st.ui && st.ui.certSearch) || '').toLowerCase();
  const list = (isOwner() ? mine() : stock()).filter((a) => `${a.name} ${a.identifier}`.toLowerCase().includes(term));
  const find = isOwner() ? 'Find an asset' : 'Find a vehicle in stock';
  return `${head(1)}<div class="card col gap16"><label class="search wide">${ic('search')}<span class="sr">${find}</span><input type="search" id="cert-search" data-field="certSearch" value="${esc((st.ui && st.ui.certSearch) || '')}" placeholder="${find}" autocomplete="off"></label>
  ${list.map((a) => a.items
    ? `<button type="button" class="opt ac" data-action="cert-asset" data-v="${a.id}">${atype(a.type)}<span class="grow"><span class="h4 d-block">${esc(a.name)}</span><span class="mono xs muted">${esc(a.identifier)}</span></span><span class="small muted aside">${plural((a.certCount || 0) + certsFor(a.id).length, 'certificate')}</span>${ic('chev')}</button>`
    : `<div class="opt ac" aria-disabled="true">${atype(a.type)}<span class="grow"><span class="h4 d-block">${esc(a.name)}</span><span class="mono xs muted">${esc(a.identifier)}</span></span><span class="small muted aside">The ${esc(a.profile)} questions aren't in the demo yet</span></div>`).join('') || '<p class="muted">No vehicles match.</p>'}</div>`;
}

/* ---------- 2 Purpose ---------- */
function step2(a, d) {
  return `${head(2, a, d)}<div class="col gap16"><h2 class="h2" id="purpose-l">What is it for?</h2><p class="muted mtn8">A purpose ticks up to eight items to start with. You can change every one.</p>
  <div class="grid3" role="radiogroup" aria-labelledby="purpose-l">${PURPOSES.map((p) => `<button type="button" class="opt purpose" role="radio" aria-checked="${d.purpose === p.id}" tabindex="${d.purpose === p.id ? 0 : -1}" data-action="cert-purpose" data-v="${p.id}">
   <span class="row sp"><span class="h3">${esc(p.label)}</span><span class="radio ${d.purpose === p.id ? 'on' : ''}" aria-hidden="true"></span></span><span class="small muted">${esc(p.desc)}</span><span class="xs mono txt-blue">${p.ticks.length ? `${p.ticks.length} items pre-ticked` : 'none pre-ticked'}</span></button>`).join('')}</div></div>
  <div class="wizfoot"><a class="btn s" href="#/certificates/new/1">${ic('left')}Back</a>${btnNext('Continue', '#/certificates/new/3')}</div>`;
}

/* ---------- 3 and 4: the items, each with its state ---------- */
function itemRow(a, d, id) {
  const q = Q[id];
  const s = a.items[id];
  const on = d.ticks.includes(id);
  const full = d.ticks.length >= MAX_ITEMS;
  const can = tickable(a, id);
  const old = (s === 'ready' || s === 'proven') && staleUntil(a, id);
  const locked = s === 'cannot' || s === 'na';
  const ctl = locked ? `<span class="ctl"><span class="box lock" aria-hidden="true">${ic('lock')}</span></span>`
    : `<span class="ctl"><input type="checkbox" id="t-${id}" data-action="cert-tick" data-v="${id}" ${on ? 'checked' : ''} ${can ? '' : 'disabled'} aria-describedby="s-${id}"><span class="box ${full && !on && can ? 'dim' : ''}">${ic('check')}</span></span>`;
  const label = id === 'mileageUnder' ? `${esc(q.openLabel)} <span class="muted">· pick a rung</span>` : esc(q.label);
  let below = '';
  if (id === 'mileageUnder' && can) {
    below += `<div class="col gap8 mt10"><div class="ladder" role="radiogroup" aria-label="Mileage ceiling">${LADDERS.mileageUnder.rungs.map((r) => {
      const met = ladderMet(a, r);
      return `<button type="button" class="rung" role="radio" aria-checked="${d.rung === r}" aria-disabled="${!met}" tabindex="${d.rung === r ? 0 : -1}" data-action="cert-rung" data-v="${r}">Under ${nf(r)} km${met ? '' : '<span class="sr"> (the reading is above this)</span>'}</button>`;
    }).join('')}</div><span class="xs muted">Fixed rungs only, so repeated certificates can't narrow the number down. The reading itself is never shown.</span></div>`;
  }
  if (old) below += `<div class="xs muted mt4">The last record is from ${proseDate(sourceOf(a, id).at)}, too old for this question since ${proseDate(old)}. Record a fresh one to prove it again.</div><div class="row gap8 mt8 wrap"><a class="btn s xs" href="#/assets/${a.id}/records/new">Record it now</a></div>`;
  if (s === 'needs') below += `<div class="row gap8 mt8 wrap"><a class="btn s xs" href="#/assets/${a.id}/records/new">Record it now</a><a class="btn g xs" href="#/assets/${a.id}/people">Invite a professional</a></div>`;
  if (s === 'cannot') below += '<div class="xs muted mt4">The record doesn\'t support this. Only you see this line; a reader never does.</div>';
  if (s === 'na') below += '<div class="xs muted mt4">This question doesn\'t apply to this vehicle.</div>';
  if (ABSENCE.has(id)) below += '<div class="afar">Shown to readers with "as far as this record goes".</div>';
  if (d.blocked === id) below += `<div class="xs blocked" role="alert">Eight is the most. Untick one to add this.</div>`;
  if (isCompare(q) && can) below += `<div class="xs muted mt4">Compares two values, so it takes longer to prove (about ${isOwner() ? '141 s on this phone' : '89 s on this computer'}).</div>`;
  const lab = locked ? `<span class="q h4">${label}</span>` : `<label class="q h4" for="t-${id}">${label}</label>`;
  return `<div class="irow ${on ? 'on' : ''} ${locked ? 'locked' : ''}">${ctl}<div>${lab}${below}</div><div id="s-${id}">${old ? STATE.old() : STATE[s]()}</div></div>`;
}
function itemList(a, d) {
  const purpose = purposeOf(d.purpose);
  const req = d.requestId && requestById(d.requestId);
  const shown = new Set(d.showAll ? Object.keys(a.items) : [...shownFor(purpose), ...d.ticks, ...(req ? req.items : [])]);
  const total = Object.keys(a.items).length;
  const groups = GROUPS.map((g) => {
    const all = Object.keys(Q).filter((id) => Q[id].group === g.id);
    const ids = all.filter((id) => shown.has(id));
    if (!ids.length) return '';
    return `<div class="group" role="group" aria-label="${esc(g.label)}"><div class="gh"><span class="lbl ink">${esc(g.label)}</span><span class="xs muted">${ids.length} of ${all.length} shown</span></div>${ids.map((id) => itemRow(a, d, id)).join('')}</div>`;
  }).join('');
  const ids = Object.keys(a.items);
  const extra = `${ids.some((id) => a.items[id] === 'na') ? STATE.na() : ''}${ids.some((id) => (a.items[id] === 'ready' || a.items[id] === 'proven') && staleUntil(a, id)) ? STATE.old() : ''}`;
  return `<div class="row gap8 wrap">${STATE.ready()}${STATE.proven()}${STATE.needs()}${STATE.cannot()}${extra}<span class="xs muted">· ${shown.size} of ${total} questions shown · <button type="button" class="btn g xs flush" data-action="cert-showall">${d.showAll ? 'Show fewer' : 'Show all'}</button></span></div>${groups}`;
}
function chosenList(d) {
  return d.ticks.map((id) => `<div class="row gap8 small">${ic('check')}${esc(itemLabel(id, d.rung))}</div>`).join('') || '<p class="small muted">Nothing ticked yet.</p>';
}

function step3(a, d) {
  return `${head(3, a, d)}
  <div class="split"><div class="col gap16"><div class="row sp wrap"><h2 class="h2">${esc(purposeOf(d.purpose).label)} · items for this vehicle</h2>${counter(d.ticks.length)}</div>${itemList(a, d)}</div>
  <div class="col gap16 sticky"><div class="card col gap12"><div class="lbl">On this certificate</div>${chosenList(d)}
   <hr class="hr"><p class="xs muted">A reader sees a tick, who recorded it, its grade and when, never the record itself. A tick on a "no" or "never" item does tell them the count is zero.</p></div>
   ${btnNext('Continue', '#/certificates/new/4', d.ticks.length ? null : 'Tick at least one item.').replace('btn p big', 'btn p big full')}</div></div>`;
}

function step4(a, d) {
  const req = d.requestId && requestById(d.requestId);
  const block = d.ticks.length ? null : 'Tick at least one item.';
  const gen = block ? `<button type="button" class="btn p big full" data-action="blocked" aria-disabled="true" data-msg="${block}">${req ? 'Generate and send back' : 'Generate the certificate'}</button>`
    : `<button type="button" class="btn p big full" data-action="cert-generate">${req ? 'Generate and send back' : 'Generate the certificate'}</button>`;
  let banner = '', side;
  if (req) {
    const full = certsFor(a.id).some((c) => c.items.length >= MAX_ITEMS && !c.withdrawn);
    banner = `<div class="note warn ac">${ic('inbox')}<div class="small grow"><b>From buyer request ${esc(req.code)}.</b> ${full ? 'Your Selling certificate is full, so this makes a second certificate for this buyer with their items ticked.' : 'This makes a certificate for this buyer with their items ticked.'}</div><a class="btn s" href="#/requests/${req.id}">See the request</a></div>`;
    const todo = req.items.filter((id) => !tickable(a, id));
    side = `<div class="card col gap8"><div class="lbl">Still to do</div>${todo.length ? `<p class="small">${todo.map((id) => `"${esc(Q[id].label)}"`).join(', ')} ${todo.length === 1 ? 'needs' : 'need'} a record first. Record it, or forward the request to Kestrel Lane Autoworks, then add it to this certificate.</p><a class="btn s as-start" href="#/assets/${a.id}/people">${ic('send')}Forward to the workshop</a>` : '<p class="small">Every item the buyer asked for can be proven now.</p>'}</div>`;
  } else {
    side = '<div class="card col gap8"><div class="lbl">Eight is the most</div><p class="small">A certificate holds up to eight items. The ninth box stays blocked until you untick one. Need more? Make a second certificate.</p></div>';
  }
  return `${head(4, a, d)}${banner}
  <div class="split"><div class="col gap16"><div class="row sp wrap"><h2 class="h2">${req ? 'Buyer\'s items' : 'Tick up to eight'}</h2>${counter(d.ticks.length)}</div>${itemList(a, d)}</div>
  <div class="col gap16 sticky">${side}${gen}</div></div>`;
}

/* ---------- 5 Generate: one job per item, side by side ---------- */
function step5(c) {
  const a = asset(c.assetId);
  const rows = c.items.map((it) => {
    const status = it.reused ? `${ps('ok')} <span class="xs muted">reused</span>` : it.jobId ? jobPill(it.jobId) : ps('ok');
    return `<tr><th scope="row" class="small"><b>${esc(itemLabel(it.claimId, it.rung))}</b></th><td>${status}</td></tr>`;
  }).join('');
  const sealing = c.items.filter((it) => it.state !== 'proven').length;
  return `${head(5, a)}
  <div class="split"><div class="card col gap16"><div class="row sp wrap"><h2 class="h2">Proving ${c.items.length} ${c.items.length === 1 ? 'item' : 'items side by side'}</h2><span class="small muted">Started ${clock(c.madeAt)} · on this ${isOwner() ? 'phone' : 'computer'}</span></div>
   <table class="tbl"><caption class="sr">Items and their status</caption><thead><tr><th scope="col">Item</th><th scope="col">Status</th></tr></thead><tbody>${rows}</tbody></table>
   ${sealing && DECISIONS.liveReads === 'on' ? `<div class="note">${ic('info')}<div class="small">You can share the link now. A reader sees <b>Being published</b> on items still sealing, then the tick.</div></div>` : ''}</div>
  <div class="col gap16"><div class="card col gap12"><div class="lbl">Certificate</div><div class="h3">${esc(purposeOf(c.purpose).label)} · ${esc(a.short)}</div><div class="mono small">passport.vin/c/${esc(c.code)}</div>
   <a class="btn p big full" href="#/certificates/${c.id}/share">Share it ${ic('right')}</a><a class="btn g flush" href="#/assets/${a.id}">Back to the ${isOwner() ? 'asset' : 'vehicle'}</a></div></div></div>`;
}

function stepRoute({ m, q }) {
  const step = Number(m[1]);
  const st = S();
  const nav = q.get('request') || (draft() && draft().requestId) ? 'requests' : 'certificates';
  if (step === 5) {
    const c = certById(q.get('cert') || '');
    if (!c) return { redirect: '#/certificates/new/1' };
    return { title: 'Make a certificate · Generate', html: shell(step5(c), c.requestId ? 'requests' : 'certificates') };
  }
  if (q.get('request')) {
    const req = requestById(q.get('request'));
    if (!req) return { redirect: '#/requests' };
    if (!draft() || draft().requestId !== req.id) { st.drafts.cert = newDraft(req.assetId, 'selling', req.id); save(); }
  } else if (q.get('asset')) {
    const a = asset(q.get('asset'));
    if (!a || !a.items) return { redirect: '#/certificates/new/1' };
    if (!draft() || draft().assetId !== a.id || draft().requestId) { st.drafts.cert = newDraft(a.id); save(); }
  }
  if (step === 1) return { title: 'Make a certificate · Asset', html: shell(step1()) };
  const d = draft();
  if (!d) return { redirect: '#/certificates/new/1' };
  const a = asset(d.assetId);
  const body = step === 2 ? step2(a, d) : step === 3 ? step3(a, d) : step4(a, d);
  return { title: `Make a certificate · ${C1S[step - 1]}`, html: shell(body, nav) };
}

function generate(c) {
  const st = S();
  const d = draft();
  if (!d || !d.ticks.length) return;
  const a = asset(d.assetId);
  const req = d.requestId && requestById(d.requestId);
  const now = Date.now();
  const used = new Set(st.certificates.map((x) => x.code));
  const certCode = a.id === 'a-id7' && !used.has('7QK4-M2XD') ? '7QK4-M2XD' : (() => { let k; do k = newCode(); while (used.has(k)); return k; })();
  const purpose = req ? 'selling' : d.purpose;
  const cert = { id: rid('c'), code: certCode, assetId: a.id, purpose, madeBy: meId(), madeAt: now, opens: 0, lastOpenedAt: null, withdrawn: false, requestId: req ? req.id : null, items: [] };
  const reusable = (id) => a.items[id] === 'proven' && (id !== 'mileageUnder' || a.provenRung === d.rung);
  const fresh = d.ticks.filter((id) => !reusable(id));
  for (const id of d.ticks) {
    const s = sourceOf(a, id);
    const it = { claimId: id, rung: id === 'mileageUnder' ? d.rung : null, writer: s.writer, grade: s.grade, note: s.note || null, source: s.source, recordedAt: s.at, state: 'proven', reused: false, provenAt: null };
    if (!fresh.includes(id)) { it.reused = true; it.provenAt = (a.provenAt && a.provenAt[id]) || now; }
    else {
      const kind = isCompare(Q[id]) ? 'comparison' : fresh.length > 1 ? 'batch' : 'claim';
      const job = start({ kind, label: `${a.short} · ${itemLabel(id, it.rung)}`, sub: `${purposeOf(purpose).label} certificate`, assetId: a.id, device: isOwner() ? 'phone' : 'laptop', onDone: { t: 'item', cert: cert.id, claim: id } });
      it.state = job.state === 'done' ? 'proven' : 'sealing';
      it.jobId = job.id;
      if (job.state === 'done') it.provenAt = now;
    }
    cert.items.push(it);
  }
  st.certificates.push(cert);
  if (!isOwner()) logAction(req ? 'Answered a buyer request' : `Made a ${purposeOf(purpose).label.toLowerCase()} certificate`, { assetId: a.id, kind: req ? 'request' : 'certificate', result: 'ok' });
  if (req) { req.state = 'accepted'; req.answerCertId = cert.id; }
  st.drafts.cert = null;
  save();
  c.go(`#/certificates/new/5?cert=${cert.id}`);
}

export const routes = [[/^\/certificates\/new\/([1-5])$/, stepRoute]];

export const actions = {
  'cert-asset': (el, ev, c) => { S().drafts.cert = newDraft(el.dataset.v); save(); c.go('#/certificates/new/2'); },
  'cert-purpose': (el, ev, c) => {
    const d = draft();
    const p = purposeOf(el.dataset.v);
    d.purpose = p.id;
    d.ticks = p.ticks.filter((id) => tickable(asset(d.assetId), id)).slice(0, MAX_ITEMS);
    d.blocked = null;
    save(); c.rerender(); c.announce(`${p.label}: ${d.ticks.length} of 8 chosen`);
  },
  'cert-tick': (el, ev, c) => {
    const d = draft();
    const id = el.dataset.v;
    d.blocked = null;
    if (el.checked && !tickable(asset(d.assetId), id)) { el.checked = false; return; }
    if (el.checked) {
      if (d.ticks.length >= MAX_ITEMS) { el.checked = false; d.blocked = id; save(); c.rerender(); c.announce('Eight is the most. Untick one to add this.'); return; }
      d.ticks.push(id);
    } else d.ticks = d.ticks.filter((x) => x !== id);
    save(); c.rerender(); c.announce(`${d.ticks.length} of 8 chosen`);
  },
  'cert-rung': (el, ev, c) => {
    const d = draft();
    const a = asset(d.assetId);
    const r = Number(el.dataset.v);
    if (!ladderMet(a, r)) { c.toast('The reading on record is above this rung, so it can\'t be proven.'); return; }
    d.rung = r;
    d.blocked = null;
    if (!d.ticks.includes('mileageUnder')) {
      if (d.ticks.length >= MAX_ITEMS) { d.blocked = 'mileageUnder'; save(); c.rerender(); return; }
      d.ticks.push('mileageUnder');
    }
    save(); c.rerender(); c.announce(`Under ${nf(r)} km chosen`);
  },
  'cert-showall': (el, ev, c) => { const d = draft(); d.showAll = !d.showAll; save(); c.rerender(); },
  'cert-generate': (el, ev, c) => generate(c)
};

export const fields = {
  certSearch: (el, ev, c) => { const st = S(); st.ui = st.ui || {}; st.ui.certSearch = el.value; c.rerender(); }
};
