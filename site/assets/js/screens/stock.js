/* O1 Stock (trade). */
import { esc, ic, whenShort } from '../lib.js';
import { S, stock, recordsFor, certsFor, writerInfo, person, gradeSummary } from '../store.js';
import { desktopShell } from '../shells.js';
import { chip, ps, jobPill, atype } from '../parts.js';

export const KIND = { intake: 'Intake', reading: 'Reading', service: 'Service', inspection: 'Inspection', repair: 'Repair', damage: 'Damage', 'cross-check': 'Cross-checks', registration: 'First registration' };
const TYPES = [['all', 'All types'], ['car', 'Car and van'], ['bike', 'Motorcycle and quad']];

/* The pill for a record: live while it seals, then its settled state. */
export function recordPill(r) {
  if (!r) return '';
  if (r.state === 'sealing' || r.state === 'waiting') {
    const job = S().jobs.find((j) => j.onDone && j.onDone.t === 'record' && j.onDone.id === r.id);
    if (job) return jobPill(job.id);
  }
  return ps({ 'on-record': 'ok', refused: 'ref', waiting: 'wait', sealing: 'seal' }[r.state] || 'ok');
}
export const byWhom = (r) => (r.by ? person(r.by).name : writerInfo(r.writer).name);

export function waitingChip(a) {
  const st = S();
  const last = recordsFor(a.id)[0];
  if (last && last.state === 'refused') return chip('c-bad', 'Reading refused', 'x');
  if (st.requests.some((q) => q.assetId === a.id && q.state === 'waiting')) return chip('c-np', 'Buyer request');
  if ((st.readings || []).some((r) => r.assetId === a.id && r.state === 'waiting')) return chip('c-np', 'Confirm reading');
  if ((st.handovers || []).some((h) => h.assetId === a.id && h.state === 'released')) return chip('c-info', 'Waiting for the buyer');
  return '';
}
const certCount = (a) => (a.certCount || 0) + certsFor(a.id).length;

function list({ q, hrefWith }) {
  const st = S();
  const search = ((st.ui && st.ui.search) || '').trim().toLowerCase();
  const type = q.get('type') || 'all';
  const waitingOnly = q.get('waiting') === '1';
  const all = stock();
  let rows = all.map((a) => ({ a, last: recordsFor(a.id)[0] }));
  if (type !== 'all') rows = rows.filter(({ a }) => a.type === type);
  if (waitingOnly) rows = rows.filter(({ a }) => waitingChip(a));
  if (search) rows = rows.filter(({ a }) => `${a.name} ${a.identifier} ${a.plate || ''}`.toLowerCase().includes(search));
  if (q.get('sort') === 'name') rows.sort((x, y) => x.a.name.localeCompare(y.a.name));
  else rows.sort((x, y) => new Date(y.last ? y.last.at : 0) - new Date(x.last ? x.last.at : 0));

  const waitingReq = st.requests.filter((r) => r.state === 'waiting' && all.some((x) => x.id === r.assetId)).length;
  const counts = Object.fromEntries(TYPES.map(([id]) => [id, id === 'all' ? all.length : all.filter((a) => a.type === id).length]));
  const typeTabs = `<div class="pill-tabs" role="group" aria-label="Asset type">${TYPES.filter(([id]) => counts[id]).map(([id, label]) =>
    `<button type="button" data-action="go-href" data-v="${hrefWith({ type: id === 'all' ? null : id })}" aria-pressed="${type === id}">${label}${id === 'all' ? '' : ` <span class="mono xs">${counts[id]}</span>`}</button>`).join('')}</div>`;

  const body = rows.map(({ a, last }) => `<tr class="click" data-go="#/assets/${a.id}">
   <td><div class="row">${atype(a.type)}<div><a class="rowlink" href="#/assets/${a.id}"><span class="h4">${esc(a.name)}</span></a><div class="mono xs muted id-inline">${esc(a.identifier)}</div><div class="xs muted">${esc(a.colour || '')}</div></div></div></td>
   <td><span class="mono small">${esc(a.identifier)}</span></td>
   <td>${last ? `<div class="small">${KIND[last.kind] || last.kind} · ${whenShort(last.at)}</div><div class="xs muted">by ${esc(byWhom(last))}</div>` : '<span class="small muted">No record yet</span>'}</td>
   <td>${recordPill(last)}</td>
   <td class="small muted">${(gradeSummary(a.id) || 'None yet').split(' · ').map((g) => `<div class="nowrap">${esc(g)}</div>`).join('')}</td>
   <td class="num">${certCount(a)}</td>
   <td>${waitingChip(a)}</td></tr>`).join('');

  const table = rows.length ? `<table class="tbl stock"><caption class="sr">Vehicles in stock</caption><thead><tr><th scope="col">Vehicle</th><th scope="col">Identifier</th><th scope="col">Last record</th><th scope="col">Status</th><th scope="col">Grades</th><th scope="col" class="num">Certificates</th><th scope="col">Waiting</th></tr></thead><tbody>${body}</tbody></table>`
    : all.length ? `<div class="card col gap12 center"><p class="h4">No vehicles match.</p><a class="btn s" href="#/stock">Clear the filters</a></div>`
      : `<div class="card col gap12 center">${atype('car')}<p class="h4">Add your first vehicle</p><a class="btn p" href="#/stock/new/1">${ic('plus')}Add a vehicle</a></div>`;

  return { title: 'Stock', html: desktopShell({ kind: 'trade', nav: 'stock', search: (st.ui && st.ui.search) || '' }, `
  <div class="pagehead"><div class="col gap4"><div class="lbl">Brightmere Motors</div><h1 class="h1">Stock <span class="count">${all.length} vehicles</span></h1></div>
   <div class="row wrap">${waitingReq ? `<a class="btn s" href="#/requests">${ic('inbox')}${waitingReq} buyer ${waitingReq === 1 ? 'request' : 'requests'}</a>` : ''}<a class="btn p" href="#/stock/new/1">${ic('plus')}Add a vehicle</a></div></div>
  <div class="row sp wrap">${typeTabs}
   <div class="row small muted gap12 wrap"><label class="check small"><input type="checkbox" data-action="stock-waiting" ${waitingOnly ? 'checked' : ''}><span class="box">${ic('check')}</span>Waiting on something</label>
    <label class="row gap8">Sort <select class="select" data-action="stock-sort"><option value="last" ${q.get('sort') !== 'name' ? 'selected' : ''}>Last record</option><option value="name" ${q.get('sort') === 'name' ? 'selected' : ''}>Name</option></select></label></div></div>
  ${table}
  <div class="row sp small muted wrap"><span>Showing ${rows.length} of ${all.length}</span><span class="row gap8"><button type="button" class="btn s sm" disabled>Previous</button><button type="button" class="btn s sm" disabled>Next</button></span></div>`) };
}

export const routes = [[/^\/stock$/, list]];

export const actions = {
  'go-href': (el, ev, c) => c.go(el.dataset.v),
  'stock-waiting': (el, ev, c) => c.go(c.hrefWith({ waiting: el.checked ? '1' : null })),
  'stock-sort': (el, ev, c) => c.go(c.hrefWith({ sort: el.value === 'name' ? 'name' : null }))
};

