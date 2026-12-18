/* T3 Readings to confirm: an owner invited the business to read the meter itself and record it under its own name. */
import { esc, ic, nf, parseNum, whenShort, proseDate, dataDate } from '../lib.js';
import { S, save, asset, logAction, lastReading } from '../store.js';
import { LAST_READING_JUMP } from '../data.js';
import { start } from '../jobs.js';
import { desktopShell } from '../shells.js';
import { chip, grade, writer, odoPhoto, km } from '../parts.js';
import { recordPill } from './stock.js';

const shell = (body) => desktopShell({ kind: 'trade', nav: 'readings' }, body);
const STATE = {
  waiting: () => chip('c-np', 'Waiting for you'),
  confirmed: () => chip('c-ok', 'Recorded', 'check'),
  mismatch: () => chip('c-sup', 'Doesn\'t match')
};
const draftFor = (id) => {
  const st = S();
  st.drafts.readings = st.drafts.readings || {};
  if (!st.drafts.readings[id]) st.drafts.readings[id] = { value: '', again: '', photo: null, inPerson: false };
  return st.drafts.readings[id];
};

function check(rc, d) {
  const owner = S().records.find((r) => r.id === rc.recordId);
  const o = owner.values.odometerKm;
  const last = lastReading(rc.assetId);
  const n = parseNum(d.value);
  if (n === null) return { ok: false, cls: '', msg: 'Type what the meter shows. Don\'t copy the owner\'s number.' };
  if (last && n < last.value) return { ok: false, cls: 'err', msg: `Lower than the last reading on record (${km(last.value)}). A reading can't go down. If the owner's number is wrong, choose "It doesn't match".` };
  if (n === o) return { ok: true, cls: 'ok', msg: 'Same as the owner\'s reading.' };
  if (n - o > LAST_READING_JUMP) return { ok: true, jump: true, cls: 'warn', msg: `${km(n - o)} more than the owner's reading. A jump this big is typed twice.` };
  return { ok: true, cls: 'warn', msg: `${km(n - o)} more than the owner's reading. Fine if it was driven since; otherwise read the meter again.` };
}
function blocker(rc, d) {
  const c = check(rc, d);
  if (!c.ok) return c.msg;
  if (c.jump && parseNum(d.again) !== parseNum(d.value)) return 'Type the reading a second time. The two must match.';
  if (!d.photo) return 'Take your own photo of the meter first.';
  if (!d.inPerson) return 'Tick "I read this meter in person today" first.';
  return null;
}

function list() {
  const st = S();
  const rows = st.readings.map((rc) => {
    const a = asset(rc.assetId);
    const r = st.records.find((x) => x.id === rc.recordId);
    return `<tr class="click" data-go="#/readings/${rc.id}"><th scope="row"><a class="rowlink" href="#/readings/${rc.id}"><b>${esc(a.name)}</b></a><div class="mono xs muted">${esc(a.identifier)}</div></th>
     <td class="small">Owner reading · ${whenShort(r.at)}</td><td>${grade(r.grade)}</td><td>${STATE[rc.state]()}</td>
     <td class="ta-r">${rc.state === 'waiting' ? `<a class="btn p xs" href="#/readings/${rc.id}">Confirm<span class="sr"> the reading on the ${esc(a.short)}</span></a>` : ''}</td></tr>`;
  }).join('');
  return { title: 'Readings to confirm', html: shell(`<div class="pagehead"><div class="col gap4"><h1 class="h1">Readings to confirm</h1><p class="muted">Owners invite you to read their meter yourself. Recorded under your name, the reading's grade rises from Declared to Inspected.</p></div></div>
  ${rows ? `<table class="tbl"><caption class="sr">Readings to confirm</caption><thead><tr><th scope="col">Vehicle</th><th scope="col">Asked</th><th scope="col">Grade now</th><th scope="col">Status</th><th scope="col"><span class="sr">Action</span></th></tr></thead><tbody>${rows}</tbody></table>`
    : '<div class="card col gap8 center"><p class="h4">Nothing to confirm.</p><p class="small muted">When an owner invites you to confirm a reading, it shows here.</p></div>'}`) };
}

function detail({ m }) {
  const st = S();
  const rc = st.readings.find((x) => x.id === m[1]);
  if (!rc) return { redirect: '#/readings' };
  const a = asset(rc.assetId);
  const owner = st.records.find((r) => r.id === rc.recordId);
  const o = owner.values.odometerKm;
  const head = `<nav class="crumbs" aria-label="Breadcrumb"><a href="#/readings">Readings to confirm</a> / ${esc(a.short)}</nav>
  <div class="pagehead"><div class="col gap4"><h1 class="h1">Confirm a reading on the ${esc(a.name.replace(/^\d{4} /, ''))}</h1><p class="muted">The owner invited you. Record the same value under Brightmere Motors and its grade rises from Declared to Inspected.</p></div>${STATE[rc.state]()}</div>`;
  const left = `<div class="card col gap16"><div class="row sp"><span class="lbl">The owner's reading</span>${grade('declared')}</div>${odoPhoto(nf(o), rc.code)}
   <div class="row sp wrap gap12"><div><div class="xs muted">Owner typed</div><div class="big-n">${km(o)}</div></div><div class="col gap4 end"><span class="small muted">${proseDate(owner.at)}</span>${writer(owner.writer)}</div></div></div>`;

  if (rc.state !== 'waiting') {
    const mine = rc.newRecordId && st.records.find((r) => r.id === rc.newRecordId);
    const right = rc.state === 'confirmed'
      ? `<div class="card accent col gap16"><div class="row sp"><span class="lbl">Your reading</span>${grade('inspected', 'Brightmere Motors')}</div><div class="big-n">${km(mine.values.odometerKm)}</div>
         <div class="row sp wrap"><span class="small">Recorded ${dataDate(mine.at)} by Sam Okafor</span>${recordPill(mine)}</div>
         <p class="small muted">The owner's reading stays on record as theirs. Yours sits beside it, under your name.</p><a class="btn s as-start" href="#/assets/${a.id}">Open the vehicle ${ic('right')}</a></div>`
      : `<div class="card col gap12"><span class="lbl">Your answer</span><p class="small">You told the owner the meter doesn't match their reading. Nothing was written under your name.</p><p class="small muted">Their reading stays Declared. They can record it again, or ask someone else.</p></div>`;
    return { title: `Confirm a reading · ${a.short}`, html: shell(`${head}<div class="grid2">${left}${right}</div>`) };
  }

  const d = draftFor(rc.id);
  const c = check(rc, d);
  const n = parseNum(d.value);
  const block = blocker(rc, d);
  const again = c.jump ? `<div class="field"><label for="rc-again">Type it again</label><div class="input mono big ${parseNum(d.again) === n ? 'ok' : ''}"><input id="rc-again" data-field="rcAgain" data-v="${rc.id}" data-digits inputmode="numeric" autocomplete="off" value="${parseNum(d.again) === null ? '' : nf(parseNum(d.again))}"><span class="unit">km</span></div></div>` : '';
  const photo = d.photo ? `<div class="w260">${odoPhoto(nf(o), 'T7QA')}</div><button type="button" class="btn g flush as-start" data-action="rc-photo" data-v="${rc.id}" data-retake="1">${ic('refresh')}Retake</button>`
    : `<button type="button" class="btn s as-start" data-action="rc-photo" data-v="${rc.id}">${ic('camera')}Take your photo of the meter</button><span class="xs muted">In the app, with a new one-time code in the frame.</span>`;
  const rec = block ? `<button type="button" class="btn p big" data-action="blocked" aria-disabled="true" data-msg="${esc(block)}">Record under Brightmere Motors</button>`
    : `<button type="button" class="btn p big" data-action="rc-record" data-v="${rc.id}">Record under Brightmere Motors</button>`;
  const right = `<div class="card accent col gap16"><div class="row sp"><span class="lbl">Your reading</span>${grade('inspected', 'Brightmere Motors')}</div>
   <p class="small">Read the meter yourself, at the vehicle, then type what you see. Don't copy the owner's number.</p>
   <div class="field"><label for="rc-value">Odometer, as you read it</label><div class="input mono big ${c.cls}"><input id="rc-value" data-field="rcValue" data-v="${rc.id}" data-digits inputmode="numeric" autocomplete="off" value="${n === null ? '' : nf(n)}" aria-describedby="rc-help" aria-invalid="${c.cls === 'err'}"><span class="unit">km</span></div>
    <span class="help ${c.cls}" id="rc-help">${c.cls === 'ok' ? ic('check') : ''} ${esc(c.msg)}</span></div>${again}
   <div class="col gap8">${photo}</div>
   <label class="check small"><input type="checkbox" data-action="rc-tick" data-v="${rc.id}" ${d.inPerson ? 'checked' : ''}><span class="box">${ic('check')}</span>I read this meter in person today. It can't be lowered later.</label>
   <div class="row wrap">${rec}<button type="button" class="btn s big" data-action="rc-mismatch" data-v="${rc.id}">It doesn't match</button></div>
   ${block ? `<span class="small muted">${esc(block)}</span>` : ''}</div>`;
  return { title: `Confirm a reading · ${a.short}`, html: shell(`${head}<div class="grid2">${left}${right}</div>`) };
}

export const routes = [[/^\/readings$/, list], [/^\/readings\/([\w-]+)$/, detail]];

function digitsBefore(el) { return (el.value.slice(0, el.selectionStart || 0).match(/[0-9]/g) || []).length; }
export const fields = {
  rcValue: (el, ev, c) => { const d = draftFor(el.dataset.v); c.ui.caretDigits = digitsBefore(el); d.value = el.value.replace(/[^0-9]/g, ''); save(); c.rerender(); },
  rcAgain: (el, ev, c) => { const d = draftFor(el.dataset.v); c.ui.caretDigits = digitsBefore(el); d.again = el.value.replace(/[^0-9]/g, ''); save(); c.rerender(); }
};

export const actions = {
  'rc-photo': (el, ev, c) => { const d = draftFor(el.dataset.v); d.photo = el.dataset.retake ? null : Date.now(); save(); c.rerender(); c.announce(d.photo ? 'Photo taken.' : 'Photo removed. Take it again.'); },
  'rc-tick': (el, ev, c) => { const d = draftFor(el.dataset.v); d.inPerson = el.checked; save(); c.rerender(); },
  'rc-record': (el, ev, c) => {
    const st = S();
    const rc = st.readings.find((x) => x.id === el.dataset.v);
    const d = draftFor(rc.id);
    if (blocker(rc, d)) return;
    const a = asset(rc.assetId);
    const n = parseNum(d.value);
    const id = `r-${Date.now().toString(36)}`;
    st.records.push({ id, assetId: a.id, kind: 'reading', at: Date.now(), writer: 'biz-brightmere', by: 'p-sam', grade: 'inspected', source: 'trade', values: { odometerKm: n }, state: 'sealing', title: 'Reading (confirms the owner\'s)' });
    const job = start({ kind: 'record', label: `${a.short} · reading`, sub: 'Recorded by Sam Okafor', assetId: a.id, onDone: { t: 'record', id, unlock: { odometerReadRecently: 'ready' } } });
    a.meterKm = Math.max(a.meterKm || 0, n);
    rc.state = 'confirmed';
    rc.newRecordId = id;
    delete st.drafts.readings[rc.id];
    logAction('Confirmed an owner reading', { assetId: a.id, jobId: job.id, kind: 'reading' });
    save();
    c.rerender();
    c.toast('Recorded. It seals in the background.');
  },
  'rc-mismatch': (el, ev, c) => c.modal({
    title: 'Tell the owner it doesn\'t match?',
    body: '<p>Nothing is written under your name. The owner\'s reading stays Declared, and they see that you didn\'t confirm it.</p>',
    buttons: [{ label: 'Go back', action: 'modal-close' }, { label: 'It doesn\'t match', cls: 'd', action: 'rc-mismatch-confirm', v: el.dataset.v }]
  }),
  'rc-mismatch-confirm': (el, ev, c) => {
    const st = S();
    const rc = st.readings.find((x) => x.id === el.dataset.v);
    if (rc) { rc.state = 'mismatch'; logAction('Didn\'t confirm an owner reading', { assetId: rc.assetId, kind: 'reading' }); save(); }
    c.closeModal();
    c.toast('The owner is told. Nothing was written.');
  }
};
