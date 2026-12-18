/* Manufacturer: M1 batches, M2 new batch in six steps, a batch's own page, M3 maker codes and limits, M4 connector and API. */
import { esc, ic, nf, dataDate, proseDate, clock, toDate } from '../lib.js';
import { S, save, person, biz, meId, myBizId, logAction, factor } from '../store.js';
import { DECISIONS } from '../decisions.js';
import { desktopShell } from '../shells.js';
import { chip, vchip, brow, stepsD, ps } from '../parts.js';
import { progress, REFUSE_AT } from '../batches.js';
import { copyText } from './reader.js';

const STEPS = ['Upload', 'Validate', 'Rehearse', 'Approve', 'Run', 'Receipt'];
const MODELS = {
  'Strendt EX4': { year: 2027, approval: 'e1*2024/1257*0042', category: 'M1 · car', code: 'XV9', prefix: 'XV9EX4A27R' },
  'Strendt EX2': { year: 2026, approval: 'e1*2023/0981*0017', category: 'M1 · car', code: 'XV9', prefix: 'XV9EX2A26T' },
  'Strendt Cargo E': { year: 2026, approval: 'e1*2024/0412*0008', category: 'N1 · van', code: 'XV8', prefix: 'XV8CGEB26T' }
};
const CATEGORIES = ['M1 · car', 'N1 · van'];
const FILE = { rows: 1240, valid: 1236, refused: 3, registered: 1 };
const SERIAL0 = 412;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const stamp = (v) => { const d = toDate(v); return `${d.getDate()} ${MON[d.getMonth()]} ${clock(d)}`; };
const who = (id) => (id === 'connector' ? 'Connector · line 2' : id ? person(id).name : '');
const shell = (nav, body) => desktopShell({ kind: 'maker', nav }, body);
const model = (b) => MODELS[b.model] || MODELS['Strendt EX4'];

/* ---------- rows ---------- */
const vin = (m, serial) => `${m.prefix}${String(serial).padStart(7, '0')}`;
function fileRows(m, all) {
  const head = [[1, vin(m, SERIAL0), 'valid'], [2, vin(m, SERIAL0 + 1), 'valid'], [3, vin(m, SERIAL0 + 1), 'refused', 'Duplicate in this file (row 2)'],
    [4, vin(m, SERIAL0).slice(0, 16), 'refused', 'Format: 16 characters, a VIN has 17'], [5, 'WVWZZZAUZKW912345', 'refused', 'Maker code WVW is not yours'],
    [6, vin(m, SERIAL0 - 14), 'registered', ''], [7, vin(m, SERIAL0 + 3), 'valid']];
  if (!all) return head;
  const rest = [];
  for (let r = 8; r <= FILE.rows; r += 1) rest.push([r, vin(m, SERIAL0 + r - 4), 'valid']);
  return head.concat(rest);
}
/* The k-th row that gets written, as a row of the file and its VIN. */
function writeRow(b, pos) {
  const m = model(b);
  if (!b.fromFile) return [pos, vin(m, SERIAL0 + pos - 1)];
  const row = pos <= 2 ? pos : pos === 3 ? 7 : pos + 4;
  return [row, vin(m, pos <= 2 ? SERIAL0 + pos - 1 : SERIAL0 + pos)];
}
const csv = (rows) => rows.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n');
function download(name, text, c) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  c.toast(`Saved as ${name}.`);
}

/* ---------- live parts ---------- */
export function statusCell(b, p) {
  switch (b.status) {
    case 'running': return `${chip('c-info', 'Running', 'clock')} <span class="xs muted">${nf(p.processed)} of ${nf(b.toWrite)}</span>`;
    case 'paused': return `${chip('c-np', 'Paused', 'pause')} <span class="xs muted">${nf(p.processed)} of ${nf(b.toWrite)}</span>`;
    case 'done': return `${chip('c-ok', 'Done', 'check')}${b.refusedRunning ? ` <span class="xs muted">${b.refusedRunning} refused</span>` : ''}`;
    case 'approval': return chip('c-np', 'Waiting for approval');
    default: return `${chip('c-bad', 'Stopped', 'x')} <span class="xs muted">${b.reason && /^Sent back/.test(b.reason) ? 'sent back' : 'file refused'}</span>`;
  }
}
function runRows(b, p) {
  const out = [];
  if (b.status === 'running') {
    if (p.processed + 2 <= b.toWrite) out.push([p.processed + 2, 'seal']);
    if (p.processed + 1 <= b.toWrite) out.push([p.processed + 1, 'send']);
  }
  for (let pos = p.processed; pos > Math.max(0, p.processed - 4); pos -= 1) out.push([pos, REFUSE_AT.includes(pos) ? 'ref' : 'ok']);
  if (!out.length) return '<tr><td colspan="4" class="pad small muted">Nothing written yet.</td></tr>';
  return out.map(([pos, s]) => {
    const [row, v] = writeRow(b, pos);
    const note = s === 'ref' ? 'Already registered by another batch since rehearsal' : '';
    return `<tr><td class="num">${row}</td><td class="mono small">${v}</td><td>${s === 'seal' ? ps('seal', { t: (Date.now() % 3000) / 1000 }) : ps(s)}</td><td class="small">${note}</td></tr>`;
  }).join('');
}
export function live(now) {
  const st = S();
  document.querySelectorAll('[data-batch]').forEach((el) => {
    const b = (st.batches || []).find((x) => x.id === el.dataset.batch);
    if (!b) return;
    const p = progress(b, now);
    const part = el.dataset.part;
    const h = part === 'status' ? statusCell(b, p) : part === 'rows' ? runRows(b, p) : nf(p[part]);
    if (el.innerHTML !== h) el.innerHTML = h;
  });
}

/* ---------- M1 Batches ---------- */
function list() {
  const st = S();
  const b0 = biz(myBizId());
  const rows = (st.batches || []).map((b) => {
    const p = progress(b);
    return `<tr class="click" data-go="#/maker/batches/${b.id}"><th scope="row"><a class="rowlink mono small" href="#/maker/batches/${b.id}">${b.id}</a></th><td class="small">${esc(b.model)} · MY${b.year}</td><td class="num">${nf(b.rows)}</td>
     <td class="nowrap" data-batch="${b.id}" data-part="status">${statusCell(b, p)}</td><td class="small">${esc(who(b.createdBy))}</td><td class="small">${b.approvedBy ? esc(who(b.approvedBy)) : '<span class="muted">Not yet</span>'}</td><td class="mono small nowrap">${dataDate(b.date)}</td></tr>`;
  }).join('');
  return { title: 'Batches', html: shell('batches', `<div class="pagehead"><div class="col gap4"><div class="lbl">${esc(b0.name)}</div><h1 class="h1">Batches</h1></div>
   <a class="btn p" href="#/maker/batches/new/1">${ic('plus')}New batch</a></div>
  <table class="tbl"><caption class="sr">Batches</caption><thead><tr><th scope="col">Batch</th><th scope="col">Model</th><th scope="col" class="num">Rows</th><th scope="col">Status</th><th scope="col">Created by</th><th scope="col">Approved by</th><th scope="col">Date</th></tr></thead><tbody>${rows}</tbody></table>`) };
}

/* ---------- shared views: approve, run, receipt ---------- */
function approverFor(b) {
  if (b.createdBy !== meId()) return meId();
  const other = S().people.find((p) => p.businessId === myBizId() && p.role === 'Admin' && p.id !== b.createdBy);
  return other ? other.id : null;
}
function approveView(b) {
  const by = approverFor(b);
  const mine = b.createdBy === meId();
  const slot = DECISIONS.passportCreation === 'registrar' ? 'VINPassport creates the passports after your approval.' : 'Your verified profile creates the passports.';
  const kv = (k, v) => `<div class="kv line"><span class="small">${k}</span><span class="small">${v}</span></div>`;
  const tickWhy = 'Tick the approval first.';
  return `<div class="split"><section class="card col gap12" aria-labelledby="ap-h"><h2 class="h2" id="ap-h">Approve batch ${b.id}</h2>
   <div class="col">${kv('Model', `${esc(b.model)} · MY${b.year}`)}${kv('Rows to write', nf(b.toWrite))}${kv('Refused at validation', `${b.refusedValidation}${b.refusedValidation ? ' (listed in the receipt)' : ''}`)}${kv('Already registered', nf(b.alreadyRegistered))}${kv('Created by', `${esc(who(b.createdBy))}${b.createdAt ? `, ${stamp(b.createdAt)}` : ''}`)}</div>
   ${mine ? `<div class="note warn small">${ic('info')}<span>You created this batch, so you can't approve it. ${by ? `In the demo, approve it as ${esc(person(by).name)}, the other Admin.` : 'Ask another Admin.'}</span></div>` : ''}
   ${by ? `<label class="check small"><input type="checkbox" data-action="mb-tick" data-v="${b.id}" ${b.ticked ? 'checked' : ''}><span class="box">${ic('check')}</span><span>I, <b>${esc(person(by).name)}</b>, approve writing these ${nf(b.toWrite)} passports for ${esc(biz(myBizId()).name)}.</span></label>
   <p class="small muted">${slot}</p>
   <div class="row gap8 wrap">${b.ticked ? `<button type="button" class="btn p big" data-action="mb-approve" data-v="${b.id}">Approve and run</button>` : `<button type="button" class="btn p big" data-action="blocked" aria-disabled="true" data-msg="${tickWhy}">Approve and run</button>`}<button type="button" class="btn s big" data-action="mb-sendback" data-v="${b.id}">Send back</button></div>` : ''}</section>
  <aside class="card col gap8"><h2 class="lbl">Named approval</h2><p class="small">The person who approves can't be the person who created the batch. Both are named on the receipt.</p></aside></div>`;
}
function runView(b, wizard) {
  const p = progress(b);
  const box = (part, cls, label) => `<div class="card kpi"><div>${chip(cls, label)}</div><div class="n" data-batch="${b.id}" data-part="${part}">${nf(p[part])}</div></div>`;
  const done = b.status === 'done';
  const next = done ? `<a class="btn p" href="${wizard ? '#/maker/batches/new/6' : `#/maker/batches/${b.id}`}">See the receipt${ic('right')}</a>`
    : `<button type="button" class="btn p" data-action="mb-finish" data-v="${b.id}">See the receipt (demo)</button>`;
  const pause = done ? '<span></span>' : b.status === 'paused' ? `<button type="button" class="btn s" data-action="mb-pause" data-v="${b.id}">${ic('play')}Resume</button>` : `<button type="button" class="btn s" data-action="mb-pause" data-v="${b.id}">${ic('pause')}Pause</button>`;
  return `<div class="grid4">${box('written', 'c-ok', 'Written')}${box('inFlight', 'c-info', 'Writing now')}${box('refused', 'c-bad', 'Refused')}${box('left', 'c-neutral', 'Still to do')}</div>
  <div class="row sp wrap gap8"><span class="small">${b.createdBy === 'connector' || b.source === 'connector' ? 'Connector · line 2' : 'Uploaded file'} · 4 machines · about 3 s a row on each</span><span class="small muted">A refused row is a result, not a failure.</span></div>
  ${b.status === 'paused' ? `<div class="note warn small">${ic('pause')}<span>Paused. Nothing more is written until you resume.</span></div>` : ''}
  <table class="tbl"><caption class="sr">Latest rows</caption><thead><tr><th scope="col" class="num">Row</th><th scope="col">VIN</th><th scope="col">Status</th><th scope="col">Note</th></tr></thead><tbody data-batch="${b.id}" data-part="rows">${runRows(b, p)}</tbody></table>
  <div class="wizfoot">${pause}${next}</div>`;
}
function receiptView(b, wizard) {
  const p = progress(b);
  const m = model(b);
  const line = (k, v, mono = false) => `<div class="receipt-row"><span class="small">${k}</span><span class="${mono ? 'mono small' : 'small'}">${v}</span></div>`;
  const mrz = `RECEIPT<${b.id.replace(/-/g, '')}<<${m.code}<<${p.written}<WRITTEN<<<<<`;
  return `<div class="split"><article class="card doc receipt" aria-labelledby="rc-h"><div class="rhead"><div class="col gap4"><div class="lbl">Receipt · batch ${b.id}</div><h2 class="h2" id="rc-h">${nf(p.written)} passports written</h2><div class="small muted">${esc(b.model)} · MY${b.year} · ${esc(biz(myBizId()).name)}</div></div><span class="stamp ok big-stamp">Done</span></div>
   ${line('Written', nf(p.written), true)}${line('Refused at validation', nf(b.refusedValidation), true)}${line('Refused while running', nf(p.refused), true)}${line('Already registered', nf(b.alreadyRegistered), true)}
   ${line('Created by', `${esc(who(b.createdBy))}${b.createdAt ? ` · ${stamp(b.createdAt)}` : ''}`, true)}${line('Approved by', `${esc(who(b.approvedBy))}${b.approvedAt ? ` · ${stamp(b.approvedAt)}` : ''}`, true)}${line('Finished', b.finishedAt ? stamp(b.finishedAt) : proseDate(b.date), true)}
   <div class="mrz" aria-hidden="true">${esc(mrz)}</div></article>
  <aside class="col gap12"><button type="button" class="btn p big full" data-action="not-yet" data-msg="The receipt as PDF comes in a later step of the demo.">${ic('download')}Download receipt (PDF)</button>
   <button type="button" class="btn s big full" data-action="mb-csv-all" data-v="${b.id}">${ic('download')}Every row as CSV</button>
   ${wizard ? '<button type="button" class="btn g" data-action="mb-done">Back to batches</button>' : '<a class="btn g" href="#/maker/batches">Back to batches</a>'}</aside></div>`;
}

/* ---------- M2 New batch ---------- */
function nextId() {
  const n = Math.max(0, ...(S().batches || []).map((b) => Number(b.id.slice(-4)) || 0)) + 1;
  return `B-2026-${String(n).padStart(4, '0')}`;
}
function draft() {
  const st = S();
  if (!st.drafts.batch) {
    const m = MODELS['Strendt EX4'];
    st.drafts.batch = { id: nextId(), model: 'Strendt EX4', year: String(m.year), approval: m.approval, category: m.category, source: null, showAll: false, batchId: null };
  }
  return st.drafts.batch;
}
function wizard({ m }) {
  const step = Number(m[1]);
  let d = draft();
  let b = d.batchId ? S().batches.find((x) => x.id === d.batchId) : null;
  /* Step 1 always starts a fresh batch; one already sent lives on in the list. */
  if (step === 1 && d.batchId) { S().drafts.batch = null; save(); d = draft(); b = null; }
  if (d.batchId && !b) { S().drafts.batch = null; save(); return { redirect: '#/maker/batches/new/1' }; }
  if (b && step < 4) return { redirect: '#/maker/batches/new/4' };
  if (step >= 2 && !d.source) return { redirect: '#/maker/batches/new/1' };
  if (step >= 4 && !b) return { redirect: '#/maker/batches/new/3' };
  if (step === 4 && b.status !== 'approval') return { redirect: `#/maker/batches/new/${b.status === 'done' ? 6 : 5}` };
  if (step === 5 && !['running', 'paused', 'done'].includes(b.status)) return { redirect: b.status === 'approval' ? '#/maker/batches/new/4' : '#/maker/batches' };
  if (step === 6 && b.status !== 'done') return { redirect: '#/maker/batches/new/5' };
  const mm = MODELS[d.model];
  const head = `<nav class="crumbs" aria-label="Breadcrumb"><a href="#/maker/batches">Batches</a> / New batch ${d.id}</nav>
   <div class="col gap4"><h1 class="h1">New batch</h1><p class="muted">Brand and maker codes come from your verified profile.</p></div>
   ${stepsD(STEPS, step, (k) => (b ? null : `#/maker/batches/new/${k}`))}`;
  let body = '';
  if (step === 1) {
    const field = (id, label, val, mono = false) => `<div class="field"><label for="${id}">${label}</label><div class="input ${mono ? 'mono' : ''}"><input id="${id}" data-field="${id}" value="${esc(val)}" autocomplete="off"></div></div>`;
    const sel = (id, label, opts, val, action) => `<div class="field"><label for="${id}">${label}</label><select class="select full" id="${id}" data-action="${action}">${opts.map((o) => `<option ${o === val ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
    const chosen = d.source === 'file' ? 'strendt-sample.csv (demo) · 1,240 rows' : d.source === 'connector' ? 'Connector · line 2 · 1,240 rows waiting' : '';
    const why = 'Choose a file or your connector first.';
    body = `<div class="grid2"><section class="card drop col gap12" aria-labelledby="up-h"><span class="atype" aria-hidden="true">${ic('upload')}</span><h2 class="h3" id="up-h">Drop a CSV or JSON file</h2>
      <p class="small muted">One row per vehicle: VIN, build date, plant. Up to 2,000 rows per batch.</p>
      ${chosen ? `<div class="row gap8 wrap center-x">${chip('c-ok', chosen, 'check')}<button type="button" class="btn g xs" data-action="mb-source" data-v="">Choose again</button></div>`
        : `<button type="button" class="btn p" data-action="mb-source" data-v="file">Choose a file</button><span class="small muted">or</span><button type="button" class="btn s" data-action="mb-source" data-v="connector">${ic('api')}From my connector · line 2</button>`}
      <p class="xs muted">The demo uses a sample file. Nothing leaves this browser.</p></section>
     <section class="card col gap16" aria-labelledby="sv-h"><div class="col gap4"><h2 class="lbl" id="sv-h">Shared values for this model</h2><p class="small muted">Entered once, applied to every row.</p></div>
      <div class="grid2">${sel('mbModel', 'Model', Object.keys(MODELS), d.model, 'mb-model')}${field('mbYear', 'Model year', d.year, true)}${field('mbApproval', 'Type approval', d.approval, true)}${sel('mbCategory', 'Category', CATEGORIES, d.category, 'mb-category')}</div>
      <div class="row sp wrap gap8"><span class="row gap8 small">Maker code ${chip('c-ok', mm.code, 'check')}</span><span class="small muted">From your verified profile</span></div></section></div>
    <div class="wizfoot"><a class="btn s" href="#/maker/batches">${ic('left')}Back</a>${d.source ? `<a class="btn p big" href="#/maker/batches/new/2">Validate the file${ic('right')}</a>` : `<button type="button" class="btn p big" data-action="blocked" aria-disabled="true" data-msg="${why}">Validate the file${ic('right')}</button>`}</div>`;
  } else if (step === 2) {
    const rows = fileRows(mm, d.showAll).map(([r, v, s, why]) => `<tr><td class="num">${r}</td><td class="mono small">${esc(v)}</td><td>${brow(s)}</td><td class="small">${esc(why || '')}</td></tr>`).join('');
    body = `<div class="row gap8 wrap">${chip('c-info', `${nf(FILE.valid)} valid`)}${chip('c-bad', `${FILE.refused} refused`, 'x')}${chip('c-sup', `${FILE.registered} already registered`)}<span class="small muted">Every row listed, none dropped silently.</span></div>
     <table class="tbl"><caption class="sr">Validation, row by row</caption><thead><tr><th scope="col" class="num">Row</th><th scope="col">VIN</th><th scope="col">Result</th><th scope="col">Reason</th></tr></thead><tbody>${rows}</tbody></table>
     <button type="button" class="btn g as-start" data-action="mb-all" aria-expanded="${d.showAll}">${d.showAll ? 'Show the first 7 rows' : `Show all ${nf(FILE.rows)} rows`}</button>
     <div class="wizfoot"><a class="btn s" href="#/maker/batches/new/1">${ic('left')}Back</a><div class="row gap8 wrap"><button type="button" class="btn s" data-action="mb-csv-refused">${ic('download')}Refused rows as CSV</button><a class="btn p big" href="#/maker/batches/new/3">Rehearse ${nf(FILE.valid)} rows${ic('right')}</a></div></div>`;
  } else if (step === 3) {
    const rows = [1, 2, 7].map((r) => { const row = fileRows(mm, false).find((x) => x[0] === r); return `<tr><td class="num">${r}</td><td class="mono small">${row[1]}</td><td>${brow('rehearsed')}</td><td class="small">Would be written</td></tr>`; }).join('');
    body = `<div class="note small">${ic('info')}<span>A rehearsal runs every row without writing anything, so you see the result before anyone approves.</span></div>
     <table class="tbl"><caption class="sr">Rehearsal</caption><thead><tr><th scope="col" class="num">Row</th><th scope="col">VIN</th><th scope="col">Rehearsal</th><th scope="col">Note</th></tr></thead><tbody>${rows}<tr><td colspan="4" class="pad small muted">... ${nf(FILE.valid - 3)} more rehearsed · 0 problems</td></tr></tbody></table>
     <div class="wizfoot"><a class="btn s" href="#/maker/batches/new/2">${ic('left')}Back</a><button type="button" class="btn p big" data-action="mb-send">Send for approval${ic('right')}</button></div>`;
  } else if (step === 4) body = approveView(b);
  else if (step === 5) body = runView(b, true);
  else body = receiptView(b, true);
  return { title: `New batch · ${STEPS[step - 1]}`, html: shell('new-batch', `${head}${body}`) };
}

/* ---------- a batch's own page ---------- */
function detail({ m }) {
  const b = (S().batches || []).find((x) => x.id === m[1]);
  if (!b) return { redirect: '#/maker/batches' };
  let body;
  if (b.status === 'approval') body = approveView(b);
  else if (['running', 'paused'].includes(b.status)) body = runView(b, false);
  else if (b.status === 'done') body = receiptView(b, false);
  else body = `<div class="card col gap12"><div>${statusCell(b, progress(b))}</div><p>${esc(b.reason || 'Stopped.')}</p><p class="small muted">Nothing from this batch was written. Fix the file and start a new batch.</p><a class="btn p as-start" href="#/maker/batches/new/1">${ic('plus')}New batch</a></div>`;
  return { title: `Batch ${b.id}`, html: shell('batches', `<nav class="crumbs" aria-label="Breadcrumb"><a href="#/maker/batches">Batches</a> / ${b.id}</nav>
   <div class="pagehead"><div class="col gap4"><h1 class="h1">Batch ${b.id}</h1><p class="muted">${esc(b.model)} · MY${b.year} · ${nf(b.rows)} rows</p></div><div data-batch="${b.id}" data-part="status">${statusCell(b, progress(b))}</div></div>${body}`) };
}

/* ---------- M3 Maker codes and limits ---------- */
function codes() {
  const b = biz(myBizId());
  const lim = b.limits || {};
  const kv = (k, v) => `<div class="kv line"><span>${k}</span><span class="mono s18">${v}</span></div>`;
  return { title: 'Maker codes and limits', html: shell('codes', `<div class="pagehead"><div class="col gap4"><h1 class="h1">Maker codes and limits</h1><p class="muted">Read only. Set during verification; ask VINPassport to change them.</p></div>${vchip(b.status === 'revoked' ? 'revoked' : 'verified')}</div>
  <div class="grid2"><section class="card col gap12" aria-labelledby="mc-h"><h2 class="lbl" id="mc-h">Verified maker codes</h2>
   <table class="tbl"><caption class="sr">Verified maker codes</caption><thead><tr><th scope="col">Code</th><th scope="col">Brand</th><th scope="col">Verified</th></tr></thead><tbody>${(b.makerCodes || []).map(([c, br, at]) => `<tr><th scope="row" class="mono"><b>${c}</b></th><td class="small">${esc(br)}</td><td class="small">${proseDate(at)}</td></tr>`).join('')}</tbody></table></section>
  <section class="card col gap8" aria-labelledby="lim-h"><h2 class="lbl" id="lim-h">Limits</h2>${kv('Rows per batch', nf(lim.rowsPerBatch || 0))}${kv('Rows per day', nf(lim.rowsPerDay || 0))}${kv('Connector machines', nf(lim.machines || 0))}
   <button type="button" class="btn s as-start mt6" data-action="mb-change">Ask for a change</button></section></div>`) };
}

/* ---------- M4 Connector and API ---------- */
const MACHINE = { running: ['c-ok', 'Running', 'check'], idle: ['c-np', 'Idle', ''], offline: ['c-bad', 'Offline', 'x'] };
function api() {
  const st = S();
  const keys = (st.apiKeys || []).map((k) => `<tr><th scope="row" class="small">${esc(k.name)}</th><td class="mono small nowrap">vp_demo_••••••••${esc(k.last4)}</td><td class="small">${proseDate(k.createdAt)} · ${esc(who(k.createdBy))}</td><td class="small">${k.lastUsed ? stamp(k.lastUsed) : 'Never'}</td>
   <td class="ta-r"><button type="button" class="btn d xs" data-action="key-revoke" data-v="${k.id}">Revoke<span class="sr"> ${esc(k.name)}</span></button></td></tr>`).join('');
  const machines = (st.machines || []).map((x) => { const [c, l, i] = MACHINE[x.status]; return `<tr><th scope="row" class="mono small">${esc(x.id)}</th><td>${chip(c, l, i)}</td><td class="num">${x.rpm == null ? 0 : x.rpm}</td><td class="mono small">${esc(x.version)}</td><td class="small">${esc(x.seen)}</td></tr>`; }).join('');
  return { title: 'Connector and API', html: shell('api', `<div class="pagehead"><div class="col gap4"><h1 class="h1">Connector and API</h1><p class="muted">Your machines make the proofs, so a batch runs in seconds per row.</p></div>
   <button type="button" class="btn p" data-action="key-create">${ic('plus')}Create an API key</button></div>
  <section class="card col gap12" aria-labelledby="k-h"><h2 class="lbl" id="k-h">API keys</h2>${keys ? `<table class="tbl"><caption class="sr">API keys</caption><thead><tr><th scope="col">Name</th><th scope="col">Key</th><th scope="col">Created</th><th scope="col">Last used</th><th scope="col"><span class="sr">Revoke</span></th></tr></thead><tbody>${keys}</tbody></table>` : '<p class="small muted">No keys. Create one for your connector or your own systems.</p>'}</section>
  <section class="card col gap12" aria-labelledby="mm-h"><h2 class="lbl" id="mm-h">Connector machines</h2><table class="tbl"><caption class="sr">Connector machines</caption><thead><tr><th scope="col">Machine</th><th scope="col">Status</th><th scope="col" class="num">Rows per minute</th><th scope="col">Version</th><th scope="col">Last seen</th></tr></thead><tbody>${machines}</tbody></table></section>`) };
}

export const routes = [
  [/^\/maker\/batches$/, list],
  [/^\/maker\/batches\/new\/([1-6])$/, wizard],
  [/^\/maker\/batches\/(B-\d{4}-\d{4})$/, detail],
  [/^\/maker\/codes$/, codes],
  [/^\/maker\/api$/, api]
];

/* ---------- fields and actions ---------- */
const touch = (c) => { save(); c.rerender(); };
const batch = (id) => (S().batches || []).find((x) => x.id === id);
const onWizard = () => /^#\/maker\/batches\/new\//.test(location.hash);

export const fields = {
  mbYear: (el) => { draft().year = el.value.replace(/[^0-9]/g, '').slice(0, 4); save(); },
  mbApproval: (el) => { draft().approval = el.value; save(); }
};

export const actions = {
  'mb-source': (el, ev, c) => { draft().source = el.dataset.v || null; touch(c); if (el.dataset.v) c.announce(el.dataset.v === 'file' ? 'Sample file chosen: 1,240 rows.' : 'Connector chosen: 1,240 rows waiting.'); },
  'mb-model': (el, ev, c) => {
    const d = draft();
    const m = MODELS[el.value];
    Object.assign(d, { model: el.value, year: String(m.year), approval: m.approval, category: m.category });
    touch(c);
  },
  'mb-category': (el) => { draft().category = el.value; save(); },
  'mb-all': (el, ev, c) => { const d = draft(); d.showAll = !d.showAll; touch(c); },
  'mb-csv-refused': (el, ev, c) => {
    const m = MODELS[draft().model];
    download(`${draft().id}-refused.csv`, csv([['row', 'vin', 'result', 'reason'], ...fileRows(m, false).filter((r) => r[2] === 'refused').map(([r, v, s, why]) => [r, v, s, why])]), c);
  },
  'mb-send': (el, ev, c) => {
    const st = S();
    const d = draft();
    const now = Date.now();
    const b = { id: d.id, model: d.model, year: Number(d.year) || MODELS[d.model].year, approvalNo: d.approval, category: d.category, rows: FILE.rows, toWrite: FILE.valid, refusedValidation: FILE.refused, alreadyRegistered: FILE.registered, refusedRunning: 0,
      status: 'approval', createdBy: meId(), createdAt: new Date(now).toISOString(), approvedBy: null, date: new Date(now).toISOString().slice(0, 10), source: d.source, fromFile: true };
    st.batches.unshift(b);
    d.batchId = b.id;
    logAction('Created a batch', { label: b.id, kind: 'batch' });
    save();
    c.go('#/maker/batches/new/4');
  },
  'mb-tick': (el, ev, c) => { const b = batch(el.dataset.v); if (b) { b.ticked = el.checked; touch(c); } },
  'mb-approve': (el, ev, c) => {
    const b = batch(el.dataset.v);
    if (!b || !b.ticked) return;
    const by = approverFor(b);
    const now = Date.now();
    Object.assign(b, { status: 'running', approvedBy: by, approvedAt: new Date(now).toISOString(), startedAt: now, perRowMs: Math.max(5, Math.round(750 * factor())), pausedMs: 0, ticked: false });
    logAction('Approved a batch', { label: b.id, kind: 'batch', result: 'ok', who: by });
    save();
    if (onWizard()) c.go('#/maker/batches/new/5'); else c.rerender();
    c.toast(`Approved. ${nf(b.toWrite)} rows are being written.`);
  },
  'mb-sendback': (el, ev, c) => {
    const b = batch(el.dataset.v);
    if (!b) return;
    const by = approverFor(b) || meId();
    Object.assign(b, { status: 'stopped', reason: `Sent back by ${person(by).name}. Nothing was written.`, ticked: false });
    logAction('Sent back a batch', { label: b.id, kind: 'batch', who: by });
    if (onWizard()) S().drafts.batch = null;
    save();
    c.go('#/maker/batches');
    c.toast(`${b.id} sent back to ${who(b.createdBy)}.`);
  },
  'mb-pause': (el, ev, c) => {
    const b = batch(el.dataset.v);
    if (!b) return;
    const now = Date.now();
    if (b.status === 'running') { b.status = 'paused'; b.pausedAt = now; c.announce('Paused.'); }
    else if (b.status === 'paused') { b.pausedMs = (b.pausedMs || 0) + now - b.pausedAt; b.status = 'running'; b.pausedAt = null; c.announce('Resumed.'); }
    touch(c);
  },
  'mb-finish': (el, ev, c) => {
    const b = batch(el.dataset.v);
    if (!b) return;
    const now = Date.now();
    if (b.status === 'paused') { b.pausedMs = (b.pausedMs || 0) + now - b.pausedAt; b.pausedAt = null; }
    b.status = 'running';
    b.startedAt = now - (b.pausedMs || 0) - b.toWrite * b.perRowMs;
    const p = progress(b, now);
    Object.assign(b, { status: 'done', refusedRunning: p.refused, finishedAt: new Date(now).toISOString() });
    save();
    c.go(onWizard() ? '#/maker/batches/new/6' : `#/maker/batches/${b.id}`);
  },
  'mb-csv-all': (el, ev, c) => {
    const b = batch(el.dataset.v);
    if (!b) return;
    const m = model(b);
    const rows = [['row', 'vin', 'result', 'reason']];
    if (b.fromFile) fileRows(m, false).filter((r) => r[2] !== 'valid').forEach(([r, v, s, why]) => rows.push([r, v, s === 'registered' ? 'already registered' : 'refused at validation', why || '']));
    for (let pos = 1; pos <= b.toWrite; pos += 1) {
      const [r, v] = writeRow(b, pos);
      rows.push(REFUSE_AT.includes(pos) && b.refusedRunning ? [r, v, 'refused while running', 'Already registered by another batch since rehearsal'] : [r, v, 'written', '']);
    }
    rows.sort((a, z) => (a[0] === 'row' ? -1 : z[0] === 'row' ? 1 : a[0] - z[0]));
    download(`${b.id}-rows.csv`, csv(rows), c);
  },
  'mb-done': (el, ev, c) => { S().drafts.batch = null; save(); c.go('#/maker/batches'); },
  'mb-change': (el, ev, c) => c.modal({
    title: 'Ask for a change',
    body: '<p class="small">Say what should change and why. VINPassport staff check it against your verification, then reply by email.</p><label class="sr" for="chg-text">What should change</label><textarea class="ta" id="chg-text" placeholder="For example: a third maker code, or 4,000 rows per batch"></textarea>',
    buttons: [{ label: 'Cancel', action: 'modal-close' }, { label: 'Send to VINPassport', cls: 'p', action: 'mb-change-send' }]
  }),
  'mb-change-send': (el, ev, c) => {
    const t = document.getElementById('chg-text');
    if (!t || !t.value.trim()) { c.toast('Say what should change first.'); if (t) t.focus(); return; }
    logAction('Asked for a change to codes or limits', { kind: 'api' });
    save();
    c.closeModal();
    c.toast('Sent to VINPassport staff.');
  },
  'key-create': (el, ev, c) => c.modal({
    title: 'Create an API key',
    body: '<div class="field"><label for="key-name">Name</label><div class="input"><input id="key-name" data-autofocus autocomplete="off" placeholder="For example: Line 3 connector"></div><span class="help">Say where it will be used, so you know what to revoke later.</span></div>',
    buttons: [{ label: 'Cancel', action: 'modal-close' }, { label: 'Create the key', cls: 'p', action: 'key-create-confirm' }]
  }),
  'key-create-confirm': (el, ev, c) => {
    const st = S();
    const inp = document.getElementById('key-name');
    const name = inp ? inp.value.trim() : '';
    if (!name) { c.toast('Give the key a name first.'); if (inp) inp.focus(); return; }
    const hex = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, '0')).join('');
    const key = `vp_demo_${hex}`;
    st.apiKeys.unshift({ id: `k-${hex.slice(0, 6)}`, name, last4: hex.slice(-4), createdAt: new Date().toISOString().slice(0, 10), createdBy: meId(), lastUsed: null });
    logAction('Created an API key', { label: name, kind: 'api' });
    save();
    c.modal({
      title: 'Your new API key',
      body: `<p class="small">Shown once. Put it in your connector's settings now; it can't be shown again.</p><div class="row wrap"><code class="keybox grow" id="new-key" aria-label="API key">${key}</code><button type="button" class="btn s" data-action="key-copy" data-v="${key}">${ic('copy')}Copy</button></div><p class="xs muted">A demo key. It opens nothing.</p>`,
      buttons: [{ label: 'I\'ve stored it', cls: 'p', action: 'modal-close' }]
    });
  },
  'key-copy': (el, ev, c) => copyText(el.dataset.v, c, 'Key copied.'),
  'key-revoke': (el, ev, c) => {
    const k = (S().apiKeys || []).find((x) => x.id === el.dataset.v);
    if (!k) return;
    c.modal({
      title: `Revoke ${k.name}?`,
      body: '<p>Anything using this key stops working at once. Batches it already ran stay as they are.</p>',
      buttons: [{ label: 'Keep it', action: 'modal-close' }, { label: 'Revoke', cls: 'd', action: 'key-revoke-confirm', v: k.id }]
    });
  },
  'key-revoke-confirm': (el, ev, c) => {
    const st = S();
    const k = st.apiKeys.find((x) => x.id === el.dataset.v);
    st.apiKeys = st.apiKeys.filter((x) => x.id !== el.dataset.v);
    if (k) logAction('Revoked an API key', { label: k.name, kind: 'api' });
    save();
    c.closeModal();
    c.toast('Key revoked.');
  }
};
