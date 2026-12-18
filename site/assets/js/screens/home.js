/* T1 Home (trade): tasks first, then four counts, then recent activity by person. */
import { esc, ic, whenShort, plural, nf } from '../lib.js';
import { S, asset, person, stock, certsFor, recordsFor, mePerson } from '../store.js';
import { isRunning } from '../jobs.js';
import { desktopShell } from '../shells.js';
import { jobPill, ps, kpi } from '../parts.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WIZ = ['Identify', 'Show possession', 'Details', 'Cross-check', 'Review', 'Sign-off', 'Create'];

export function logResult(e) {
  if (e.jobId) return jobPill(e.jobId);
  if (e.result) return ps(e.result);
  return '<span class="xs muted">No proof</span>';
}
export const logTarget = (e) => (e.assetId && asset(e.assetId) ? esc(asset(e.assetId).short) : esc(e.label || ''));

function intakes() {
  const st = S();
  const now = Date.now();
  const rows = [];
  for (const r of st.records) {
    if (r.kind !== 'intake' || !['sealing', 'waiting'].includes(r.state)) continue;
    const a = asset(r.assetId);
    if (!a || a.keeperId !== 'biz-brightmere') continue;
    const job = st.jobs.find((j) => j.onDone && j.onDone.t === 'record' && j.onDone.id === r.id);
    const who = r.by ? person(r.by).name : '';
    rows.push(`<div class="act"><div class="small"><b>${esc(a.short)}</b><div class="xs muted">${esc(who)} · ${job && isRunning(job, now) ? 'sealing' : 'saved'}</div></div>${job ? jobPill(job.id) : ps('ok')}</div>`);
  }
  const d = st.drafts.intake;
  if (d) {
    const k = d.lastStep || 1;
    rows.push(`<div class="act"><div class="small"><b>${d.vin && d.vin.length === 17 ? 'Volkswagen ID.7 Pro' : 'New vehicle'} (draft)</b><div class="xs muted">Step ${k} of 7 · ${esc(WIZ[k - 1].toLowerCase())}</div></div><a class="btn s xs" href="#/stock/new/${k}">Resume<span class="sr"> the draft</span></a></div>`);
  }
  return rows;
}

function page() {
  const st = S();
  const now = new Date();
  const hour = now.getHours();
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const me = mePerson();
  const mineIds = new Set(stock().map((a) => a.id));
  const reqs = st.requests.filter((r) => r.state === 'waiting' && mineIds.has(r.assetId)).sort((a, b) => new Date(b.receivedAt) - new Date(a.receivedAt));
  const reads = st.readings.filter((r) => r.state === 'waiting');
  const inRows = intakes();

  const card = (title, n, rows, empty) => `<section class="card col gap12" aria-label="${esc(title)}"><div class="row sp"><h2 class="lbl">${esc(title)}</h2><span class="mono">${n}</span></div>${rows.length ? rows.join('') : `<p class="small muted">${empty}</p>`}</section>`;
  const reqRows = reqs.map((r, i) => {
    const a = asset(r.assetId);
    return `<div class="act"><div class="small"><b>${esc(a.short)}</b><div class="xs muted">${plural(r.items.length, 'item')} · ${whenShort(r.receivedAt)}</div></div><a class="btn ${i === 0 ? 'p' : 's'} xs" href="#/requests/${r.id}">Answer<span class="sr"> the request on the ${esc(a.short)}</span></a></div>`;
  });
  const readRows = reads.map((r, i) => {
    const a = asset(r.assetId);
    return `<div class="act"><div class="small"><b>${esc(a.name.replace(/^\d{4} /, ''))}</b><div class="xs muted">Owner reading · ${whenShort(r.at)} · invited you</div></div><a class="btn ${i === 0 ? 'p' : 's'} xs" href="#/readings/${r.id}">Confirm<span class="sr"> the reading on the ${esc(a.short)}</span></a></div>`;
  });

  const all = stock();
  const shared = all.reduce((n, a) => n + (a.certCount || 0) + certsFor(a.id).filter((c) => !c.withdrawn).length, 0);
  const month = all.reduce((n, a) => n + recordsFor(a.id).filter((r) => { const d = new Date(r.at); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear() && r.writer === 'biz-brightmere'; }).length, 0);
  const refused = st.records.filter((r) => r.state === 'refused' && mineIds.has(r.assetId)).length;
  const waitingJobs = st.jobs.filter((j) => j.state === 'waiting' && (j.scope || 'trade') === 'trade').length;
  const waitingOnYou = reqs.length + reads.length + refused + waitingJobs;

  const log = (st.log || []).filter((e) => { const p = person(e.who); return p && p.businessId === 'biz-brightmere'; }).sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 6);
  const logRows = log.map((e) => `<tr><td class="mono small muted">${whenShort(e.at).replace('Today ', '')}</td><th scope="row"><b>${esc(person(e.who).name)}</b> <span class="small">${esc(e.did.charAt(0).toLowerCase() + e.did.slice(1))}</span></th><td class="small muted">${logTarget(e)}</td><td class="ta-r">${logResult(e)}</td></tr>`).join('');

  return { title: 'Home', html: desktopShell({ kind: 'trade', nav: 'home' }, `
  <div class="pagehead"><div class="col gap4"><div class="lbl">${DAYS[now.getDay()]} ${now.getDate()} ${MONTHS[now.getMonth()]}</div><h1 class="h1">${hello}, ${esc(me.name.split(' ')[0])}</h1></div><a class="btn p" href="#/stock/new/1">${ic('plus')}Add a vehicle</a></div>
  <div class="grid3">
   ${card('Intakes in progress', inRows.length, inRows, `Nothing running. <a href="#/stock/new/1">Add a vehicle</a>.`)}
   ${card('Buyer requests waiting', reqs.length, reqRows, 'No requests waiting. They arrive when a buyer sends you a link.')}
   ${card('Owners\' readings to confirm', reads.length, readRows, 'Nothing to confirm.')}</div>
  <div class="grid4">${kpi('Vehicles in stock', nf(all.length))}${kpi('Certificates shared', nf(shared))}${kpi('Records this month', nf(month), 'written by Brightmere Motors')}${kpi('Waiting on you', nf(waitingOnYou), waitingOnYou ? 'requests, readings and refusals' : '')}</div>
  <section class="card col gap8" aria-labelledby="recent-h"><div class="row sp wrap"><h2 class="h2" id="recent-h">Recent activity</h2><a class="btn g" href="#/team">Team and log ${ic('right')}</a></div>
   ${logRows ? `<table class="tbl flat"><caption class="sr">Recent activity by person</caption><tbody>${logRows}</tbody></table>` : '<p class="small muted">Nothing yet today.</p>'}</section>`) };
}

export const routes = [[/^\/home$/, page]];
