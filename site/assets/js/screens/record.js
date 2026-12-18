/* O4 Add a record. Saving never blocks: the form is free again at once and the record seals in the background.
   A reading goes through a review step with its photo first. Trade on the desk; owners on the phone. */
import { esc, ic, nf, parseNum, dataDate, rid, code as newCode } from '../lib.js';
import { S, save, asset, person, keeps, isOwner, logAction, lastReading, recordsFor } from '../store.js';
import { LAST_READING_JUMP, LAST_HOURS_JUMP } from '../data.js';
import { start, warmProver } from '../jobs.js';
import { desktopShell, phoneShell } from '../shells.js';
import { chip, grade, odoPhoto, docPhoto } from '../parts.js';
import { recordPill, KIND } from './stock.js';

const KINDS = [['reading', 'Reading'], ['service', 'Service'], ['inspection', 'Inspection'], ['repair', 'Repair'], ['damage', 'Damage']];
const SERVICE = ['Annual service', 'Interim service', 'Major service', 'Manufacturer service'];
const INSPECT = ['Pre-sale inspection', 'Roadworthiness test', 'Habitation check', 'Survey'];
const RESULT = ['Passed', 'Passed with advisories', 'Failed'];
const DAMAGE = ['Accident', 'Flood', 'Fire', 'Theft, recovered', 'Other'];
const DOC = { service: 'Service invoice', inspection: 'Inspection report', repair: 'Repair invoice', damage: 'Damage report' };
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

const unitOf = (a) => (a.meterUnit === 'hours' ? 'h' : 'km');
const jumpOf = (a) => (unitOf(a) === 'h' ? LAST_HOURS_JUMP : LAST_READING_JUMP);
const fmt = (n, u) => `${nf(n)} ${u}`;

function draftFor(a, kind) {
  const st = S();
  const d = st.drafts.record;
  if (d && d.assetId === a.id) { if (kind && d.kind !== kind) d.kind = kind; return d; }
  st.drafts.record = { assetId: a.id, kind: kind || 'reading', f: { date: todayIso(), stype: SERVICE[0], ikind: a.type === 'motorhome' ? 'Habitation check' : a.type === 'boat' ? 'Survey' : INSPECT[0], result: RESULT[0], dkind: DAMAGE[0], structural: 'no' }, photo: null, doc: null, photoOk: false, again: '' };
  return st.drafts.record;
}

function meterCheck(a, raw, required) {
  const u = unitOf(a);
  const n = parseNum(raw);
  const last = lastReading(a.id);
  if (n === null) return required ? { ok: false, cls: '', msg: u === 'h' ? 'Type the engine hours from the meter.' : 'Type the reading from the meter.' } : { ok: true, cls: '', msg: last ? `Optional. Can't be below ${fmt(last.value, u)}, the last reading.` : 'Optional.' };
  if (last && n < last.value) return { ok: false, cls: 'err', msg: `Lower than the last reading (${fmt(last.value, u)}). A reading can't go down.` };
  if (last && n - last.value > jumpOf(a)) return { ok: true, jump: true, cls: 'warn', msg: `More than ${fmt(jumpOf(a), u)} above the last reading. You type it twice at the review.` };
  return { ok: true, cls: 'ok', msg: last ? `Can't be below ${fmt(last.value, u)}, the last reading.` : 'The first reading on this record.' };
}

function blocker(a, d) {
  const m = meterCheck(a, d.f.km, d.kind === 'reading');
  if (!m.ok) return m.msg;
  if (d.kind === 'reading' && !d.photo) return 'Take the meter photo first.';
  if ((d.kind === 'repair' || d.kind === 'damage') && !(d.f.what || '').trim()) return 'Say in a few words what happened.';
  return null;
}
function reviewBlocker(a, d) {
  const b = blocker(a, d);
  if (b) return b;
  if (!d.photoOk) return d.kind === 'reading' ? 'Tick "The number matches the photo" to save.' : 'Tick "These details are as I found them" to save.';
  const m = meterCheck(a, d.f.km, d.kind === 'reading');
  if (m.jump && parseNum(d.again) !== parseNum(d.f.km)) return 'Type the reading a second time. The two must match.';
  return null;
}

const who = () => (isOwner()
  ? { writer: 'p-jordan', by: 'p-jordan', grade: 'declared', source: 'owner', line: 'Recorded by Jordan Vale · Declared, owner statement', device: 'phone' }
  : { writer: 'biz-brightmere', by: 'p-sam', grade: 'inspected', source: 'trade', line: 'Recorded by Brightmere Motors · Sam Okafor · Inspected', device: 'laptop' });

function input(id, field, label, value, attrs = '') {
  return `<div class="field"><label for="${id}">${label}</label><div class="input"><input id="${id}" data-field="recF" data-v="${field}" value="${esc(value || '')}" autocomplete="off" ${attrs}></div></div>`;
}
function select(id, field, label, opts, value) {
  return `<div class="field"><label for="${id}">${label}</label><select class="select full" id="${id}" data-action="rec-select" data-v="${field}">${opts.map((o) => `<option ${o === value ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
}
function meterField(a, d) {
  const u = unitOf(a);
  const m = meterCheck(a, d.f.km, d.kind === 'reading');
  const n = parseNum(d.f.km);
  const label = d.kind === 'reading' ? (u === 'h' ? 'Engine hours' : 'Odometer') : `${u === 'h' ? 'Engine hours' : 'Odometer'} at the ${d.kind}`;
  return `<div class="field"><label for="rec-km">${label}</label><div class="input mono ${d.kind === 'reading' ? 'big' : ''} ${m.cls}"><input id="rec-km" data-field="recKm" data-digits inputmode="numeric" autocomplete="off" value="${n === null ? '' : nf(n)}" aria-describedby="rec-km-help" aria-invalid="${m.cls === 'err'}"><span class="unit">${u}</span></div>
   <span class="help ${m.cls}" id="rec-km-help">${esc(m.msg)}</span></div>`;
}
function yesNo(field, label, value) {
  return `<div class="field"><span class="flabel" id="yn-${field}">${label}</span><div class="ladder" role="radiogroup" aria-labelledby="yn-${field}">${[['no', 'No'], ['yes', 'Yes']].map(([v, l]) =>
    `<button type="button" class="rung" role="radio" aria-checked="${value === v}" tabindex="${value === v ? 0 : -1}" data-action="rec-yn" data-v="${field}" data-val="${v}">${l}</button>`).join('')}</div></div>`;
}

function formFor(a, d) {
  const f = d.f;
  const date = `<div class="field"><label for="rec-date">Date</label><div class="input mono"><input id="rec-date" type="date" data-field="recF" data-v="date" value="${esc(f.date)}" max="${todayIso()}"></div></div>`;
  switch (d.kind) {
    case 'reading': return `<div class="grid2">${meterField(a, d)}${date}</div>`;
    case 'service': return `<div class="grid2">${date}${select('rec-stype', 'stype', 'Service type', SERVICE, f.stype)}${meterField(a, d)}${input('rec-work', 'work', 'Work done', f.work, 'placeholder="Cabin filter, brake fluid, software update"')}</div>`;
    case 'inspection': return `<div class="grid2">${date}${select('rec-ikind', 'ikind', 'Kind of inspection', INSPECT, f.ikind)}${select('rec-result', 'result', 'Result', RESULT, f.result)}${meterField(a, d)}</div>`;
    case 'repair': return `<div class="grid2">${date}${input('rec-what', 'what', 'What was repaired', f.what, 'placeholder="Rear bumper, refitted"')}${yesNo('structural', 'Structural repair?', f.structural)}${meterField(a, d)}</div>`;
    case 'damage': return `<div class="grid2">${date}${select('rec-dkind', 'dkind', 'What happened', DAMAGE, f.dkind)}${input('rec-what', 'what', 'In a few words', f.what, 'placeholder="Low-speed bump in a car park"')}${yesNo('structural', 'Structural damage?', f.structural)}</div>`;
    default: return '';
  }
}

function evidence(a, d) {
  if (d.kind === 'reading') {
    return d.photo ? `<div class="row gap16 top wrap"><div class="w220">${odoPhoto(nf(parseNum(d.f.km) ?? 0), d.photo)}</div><div class="col gap8"><div class="flabel">Meter photo</div><p class="small muted">Taken in the app with code ${esc(d.photo)}. Evidence, kept with the record.</p><button type="button" class="btn s as-start" data-action="rec-photo" data-v="retake">${ic('refresh')}Retake</button></div></div>`
      : `<div class="col gap8"><div class="flabel">Meter photo</div><p class="small muted">Taken in the app at the vehicle, with a one-time code in the frame.</p><button type="button" class="btn s as-start" data-action="rec-photo">${ic('camera')}Take the meter photo</button></div>`;
  }
  const label = DOC[d.kind];
  return d.doc ? `<div class="row gap16 top wrap"><div class="w220">${docPhoto(label)}</div><div class="col gap8"><div class="flabel">${esc(label)}</div><p class="small muted">Evidence, kept with the record. Never shown to a reader.</p><button type="button" class="btn s as-start" data-action="rec-doc" data-v="remove">${ic('x')}Remove</button></div></div>`
    : `<div class="col gap8"><div class="flabel">Evidence</div><p class="small muted">Optional. An invoice or report backs the record up; it is kept, never marked verified.</p><button type="button" class="btn s as-start" data-action="rec-doc">${ic('upload')}Add the ${esc(label.toLowerCase())}</button></div>`;
}

function justSaved(a) {
  const recs = recordsFor(a.id).slice(0, 4);
  const rows = recs.map((r) => `<div class="act"><span class="small"><b>${esc(r.title || KIND[r.kind] || r.kind)}</b>${r.values && r.values.odometerKm != null ? ` · <span class="mono">${nf(r.values.odometerKm)} km</span>` : ''}<span class="xs muted d-block">${dataDate(r.at)}</span></span>${recordPill(r)}</div>`).join('');
  return `<section class="card col gap8" aria-label="Just saved"><div class="lbl">Just saved</div><p class="xs muted">The form is free again as soon as you save. These carry on by themselves.</p>${rows || '<p class="small muted">Nothing yet.</p>'}</section>`;
}

function formPage(a, d) {
  const w = who();
  const block = blocker(a, d);
  const kinds = `<div class="field"><span class="flabel" id="kind-l">Kind</span><div class="ladder" role="radiogroup" aria-labelledby="kind-l">${KINDS.map(([id, l]) =>
    `<button type="button" class="rung" role="radio" aria-checked="${d.kind === id}" tabindex="${d.kind === id ? 0 : -1}" data-action="rec-kind" data-v="${id}">${l}</button>`).join('')}</div></div>`;
  const next = block ? `<button type="button" class="btn p big" data-action="blocked" aria-disabled="true" data-msg="${esc(block)}">Review and save</button>`
    : `<a class="btn p big" href="#/assets/${a.id}/records/new?review=1">Review and save</a>`;
  return `<div class="card col gap24">${kinds}${formFor(a, d)}${evidence(a, d)}
   <div class="wizfoot"><span class="small muted">${esc(w.line)}</span><div class="row wrap">${block ? `<span class="small muted">${esc(block)}</span>` : ''}${next}</div></div></div>`;
}

function reviewPage(a, d) {
  const w = who();
  const u = unitOf(a);
  const n = parseNum(d.f.km);
  const m = meterCheck(a, d.f.km, d.kind === 'reading');
  const last = lastReading(a.id);
  const block = reviewBlocker(a, d);
  const f = d.f;
  const lines = [['Kind', KINDS.find(([k]) => k === d.kind)[1]], ['Date', dataDate(f.date)]];
  if (d.kind === 'service') lines.push(['Service type', f.stype], ['Work done', f.work || 'Not given']);
  if (d.kind === 'inspection') lines.push(['Kind of inspection', f.ikind], ['Result', f.result]);
  if (d.kind === 'repair') lines.push(['Repaired', f.what], ['Structural', f.structural === 'yes' ? 'Yes' : 'No']);
  if (d.kind === 'damage') lines.push(['What happened', `${f.dkind}: ${f.what}`], ['Structural', f.structural === 'yes' ? 'Yes' : 'No']);
  if (n !== null && d.kind !== 'reading') lines.push([u === 'h' ? 'Engine hours' : 'Odometer', fmt(n, u)]);
  if (d.kind !== 'reading') lines.push(['Evidence', d.doc ? DOC[d.kind] : 'None']);
  const again = m.jump ? `<div class="field mt8"><label for="rec-again">Type the reading again</label><div class="input mono big ${parseNum(d.again) === n ? 'ok' : ''}"><input id="rec-again" data-field="recAgain" data-digits inputmode="numeric" autocomplete="off" value="${parseNum(d.again) === null ? '' : nf(parseNum(d.again))}"><span class="unit">${u}</span></div>
   <span class="help">A jump of more than ${fmt(jumpOf(a), u)} is typed twice.</span></div>` : '';
  const meterBlock = d.kind === 'reading' ? `<div class="card accent col gap16"><div class="row sp wrap"><span class="lbl">Check it against the photo</span>${chip('c-np', 'Can\'t be lowered once saved', 'lock')}</div>
   <div class="grid2 ac">${odoPhoto(nf(n), d.photo)}<div class="col gap8"><div class="xs muted">You typed</div><div class="typed">${nf(n)} <span class="u">${u}</span></div>
   ${last ? `<div class="small muted">Last on record: ${fmt(last.value, u)} on ${dataDate(last.at)} (+${nf(n - last.value)} ${u})</div>` : ''}
   <label class="check mt8"><input type="checkbox" data-action="rec-ok" ${d.photoOk ? 'checked' : ''}><span class="box">${ic('check')}</span><span class="small"><b>The number matches the photo.</b> A reading can never be lowered after it is saved.</span></label>${again}</div></div></div>` : '';
  const tick = d.kind === 'reading' ? '' : `<label class="check"><input type="checkbox" data-action="rec-ok" ${d.photoOk ? 'checked' : ''}><span class="box">${ic('check')}</span><span class="small">These details are as I found them.${n !== null ? ' The reading can\'t be lowered later.' : ''}</span></label>${again}`;
  const save = block ? `<button type="button" class="btn p big" data-action="blocked" aria-disabled="true" data-msg="${esc(block)}">Save</button>` : '<button type="button" class="btn p big" data-action="rec-save">Save</button>';
  return `${meterBlock}<div class="card col gap12"><div class="lbl">Everything that will be recorded</div>${lines.map(([k, v]) => `<div class="kv"><span class="muted small">${esc(k)}</span><span class="small">${esc(v)}</span></div>`).join('')}
   <div class="kv"><span class="muted small">Recorded by</span><span class="small">${esc(w.line.replace('Recorded by ', ''))}</span></div>${tick}</div>
   <div class="wizfoot"><a class="btn s" href="#/assets/${a.id}/records/new">${ic('left')}Back to the form</a><div class="row wrap">${block ? `<span class="small muted">${esc(block)}</span>` : ''}${save}</div></div>`;
}

function page({ m, q }) {
  const a = asset(m[1]);
  const owner = isOwner();
  if (!a || !keeps(a)) {
    const body = '<h1 class="h1">Not in your account</h1><p class="muted">You can only add records to vehicles you keep.</p>';
    return { title: 'Add a record', html: owner ? phoneShell({ tab: 'assets' }, body) : desktopShell({ kind: 'trade', nav: 'stock' }, body) };
  }
  if (a.handedOver) return { redirect: `#/assets/${a.id}` };
  const d = draftFor(a);
  const review = q.get('review') === '1' && !blocker(a, d);
  const body = review ? reviewPage(a, d) : formPage(a, d);
  const after = () => warmProver(owner ? 'phone' : 'laptop');
  if (owner) {
    return { title: 'Add a record', after, html: phoneShell({ tabs: false, back: review ? `#/assets/${a.id}/records/new` : `#/assets/${a.id}`, backLabel: review ? 'Form' : a.short }, `
     <div class="col gap8"><div class="lbl">${esc(a.short)}</div><h1 class="h1">${review ? 'Review and save' : 'Add a record'}</h1></div>${body}${justSaved(a)}
     <a class="btn g flush as-start" href="#/assets/${a.id}/people">Ask a professional to record it instead ${ic('right')}</a>`) };
  }
  return { title: 'Add a record', after, html: desktopShell({ kind: 'trade', nav: 'stock' }, `
  <nav class="crumbs" aria-label="Breadcrumb"><a href="#/stock">Stock</a> / <a href="#/assets/${a.id}">${esc(a.short)}</a> / Add a record</nav>
  <div class="pagehead"><div class="col gap4"><h1 class="h1">${review ? 'Review and save' : 'Add a record'}</h1><p class="muted">${esc(a.name)} · <span class="mono">${esc(a.identifier)}</span></p></div></div>
  <div class="split"><div class="col gap16">${body}</div><div class="col gap16">${justSaved(a)}<div class="note">${ic('info')}<div class="small">Readings get a review step next to their photo before they are saved.</div></div></div></div>`) };
}

export const routes = [[/^\/assets\/([\w-]+)\/records\/new$/, page]];

function unlockFor(a, d) {
  const f = d.f;
  const u = {};
  const prior = S().records.filter((r) => r.assetId === a.id && r.kind === 'damage' && r.state !== 'refused').length;
  if (d.kind === 'reading') u.odometerReadRecently = 'ready';
  if (d.kind === 'service') Object.assign(u, { fourServices: 'ready', servicedRecently: 'ready', noMissedService: 'ready', servicedWithin15000km: 'ready' });
  if (d.kind === 'inspection') Object.assign(u, f.result === 'Failed' ? { inspectionValid: 'cannot', neverFailedInspection: 'cannot' } : { inspectionValid: 'ready', neverFailedInspection: 'ready', noDangerousDefect: 'ready' });
  if ((d.kind === 'repair' || d.kind === 'damage') && f.structural === 'yes') u.noStructuralRepair = 'cannot';
  if (d.kind === 'damage') {
    if (f.dkind === 'Accident') u.noAccidents = 'cannot';
    if (f.dkind === 'Flood') u.neverFlooded = 'cannot';
    if (f.dkind === 'Fire') u.neverFireDamaged = 'cannot';
    if (prior >= 1) u.atMostOneDamageEvent = 'cannot';
  }
  return u;
}

function saveRecord(c) {
  const st = S();
  const d = st.drafts.record;
  const a = d && asset(d.assetId);
  if (!a || reviewBlocker(a, d)) return;
  const w = who();
  const f = d.f;
  const n = parseNum(f.km);
  const u = unitOf(a);
  const values = {};
  if (n !== null) values[u === 'h' ? 'engineHours' : 'odometerKm'] = n;
  let title = KIND[d.kind];
  if (d.kind === 'service') { title = `Service · ${f.stype}`; if (f.work) values.result = f.work; }
  if (d.kind === 'inspection') { title = f.ikind; values.result = f.result.toLowerCase(); }
  if (d.kind === 'repair') { title = 'Repair'; values.result = `${f.what}${f.structural === 'yes' ? ' (structural)' : ''}`; }
  if (d.kind === 'damage') { title = `Damage · ${f.dkind}`; values.result = `${f.what}${f.structural === 'yes' ? ' (structural)' : ''}`; }
  if (d.kind === 'reading' && u === 'h') title = 'Engine hours';
  const at = f.date === todayIso() ? Date.now() : f.date;
  const id = rid('r');
  st.records.push({ id, assetId: a.id, kind: d.kind, at, writer: w.writer, by: w.by, grade: w.grade, source: w.source, values, state: 'sealing', title });
  if (d.kind === 'reading' && d.photo) st.evidence.push({ id: rid('e'), assetId: a.id, kind: 'photo', label: 'Meter', code: d.photo, takenAt: Date.now() });
  if (d.doc) st.evidence.push({ id: rid('e'), assetId: a.id, kind: 'document', label: DOC[d.kind], takenAt: Date.now() });
  const job = start({ kind: 'record', label: `${a.short} · ${title.toLowerCase()}${n !== null && d.kind === 'reading' ? ` ${fmt(n, u)}` : ''}`, sub: `Recorded by ${person(w.by).name}`, assetId: a.id, device: w.device, onDone: { t: 'record', id, unlock: unlockFor(a, d) } });
  if (n !== null && u === 'km') a.meterKm = Math.max(a.meterKm || 0, n);
  if (n !== null && u === 'h') a.meterHours = Math.max(a.meterHours || 0, n);
  logAction(`Recorded ${d.kind === 'inspection' ? 'an' : 'a'} ${d.kind}`, { assetId: a.id, jobId: job.id, kind: d.kind === 'reading' ? 'reading' : 'record' });
  const kind = d.kind;
  st.drafts.record = null;
  draftFor(a, kind);
  save();
  c.go(`#/assets/${a.id}/records/new`);
  c.toast('Saved. It seals in the background; you can add the next one.');
  setTimeout(() => { const h = document.querySelector('main h1'); if (h) { h.tabIndex = -1; h.focus(); } }, 0);
}

function digitsBefore(el) { return (el.value.slice(0, el.selectionStart || 0).match(/[0-9]/g) || []).length; }
const cur = () => S().drafts.record;

export const fields = {
  recKm: (el, ev, c) => { const d = cur(); c.ui.caretDigits = digitsBefore(el); d.f.km = el.value.replace(/[^0-9]/g, ''); d.photoOk = false; save(); c.rerender(); },
  recAgain: (el, ev, c) => { const d = cur(); c.ui.caretDigits = digitsBefore(el); d.again = el.value.replace(/[^0-9]/g, ''); save(); c.rerender(); },
  recF: (el, ev, c) => { const d = cur(); d.f[el.dataset.v] = el.value; save(); if (el.dataset.v === 'what') c.rerender(); }
};

export const actions = {
  'rec-kind': (el, ev, c) => { const d = cur(); d.kind = el.dataset.v; d.photoOk = false; save(); c.rerender(); },
  'rec-select': (el, ev, c) => { const d = cur(); d.f[el.dataset.v] = el.value; save(); c.rerender(); },
  'rec-yn': (el, ev, c) => { const d = cur(); d.f[el.dataset.v] = el.dataset.val; save(); c.rerender(); },
  'rec-photo': (el, ev, c) => { const d = cur(); d.photo = el.dataset.v === 'retake' ? null : newCode(4, 1).slice(0, 4); d.photoOk = false; save(); c.rerender(); c.announce(d.photo ? 'Meter photo taken.' : 'Photo removed.'); },
  'rec-doc': (el, ev, c) => { const d = cur(); d.doc = el.dataset.v === 'remove' ? null : Date.now(); save(); c.rerender(); },
  'rec-ok': (el, ev, c) => { const d = cur(); d.photoOk = el.checked; save(); c.rerender(); },
  'rec-save': (el, ev, c) => saveRecord(c)
};
