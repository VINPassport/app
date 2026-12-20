/* Owner screens on the phone: O1-m My assets, O3-m the asset page, the Certificates tab and C2-m Share.
   Also the trade list of certificates, so the side menu's Certificates has a home. */
import { esc, ic, nf, dataDate, proseDate, ago, plural } from '../lib.js';
import { S, asset, person, recordsFor, certsFor, isOwner, mine, writersFor, writerInfo, gradeSummary } from '../store.js';
import { purposeOf, outOfDate, batteryModel } from '../data.js';
import { isRunning } from '../jobs.js';
import { desktopShell, phoneShell } from '../shells.js';
import { chip, grade, writer, jobPill, atype, qr, platePhoto, vinPhoto, odoPhoto, docPhoto, certStatus } from '../parts.js';
import { recordPill, KIND } from './stock.js';
import { DECISIONS } from '../decisions.js';

const SEED = (c) => [...c.code].reduce((n, ch) => n + ch.charCodeAt(0), 0);
const gradeLine = (a) => gradeSummary(a.id) || 'No records yet';
const meterText = (r) => {
  const v = r.values || {};
  if (v.odometerKm != null) return `${nf(v.odometerKm)} km`;
  if (v.engineHours != null) return `${nf(v.engineHours)} h`;
  return '';
};
const titleOf = (r) => r.title || KIND[r.kind] || r.kind;

function ownerSealing() {
  const now = Date.now();
  const jobs = S().jobs.filter((j) => (j.scope || 'trade') === 'owner' && j.kind !== 'prepare' && isRunning(j, now));
  if (!jobs.length) return '';
  return `<div class="note col gap8"><span class="row gap8">${ic('clock')}<span class="small"><b>${plural(jobs.length, 'proof')} sealing.</b> Carry on; ${jobs.length === 1 ? 'it finishes' : 'they finish'} by itself.</span></span>${jobPill(jobs[0].id)}</div>`;
}
function waitingFor(a) {
  const st = S();
  const last = recordsFor(a.id)[0];
  if (last && last.state === 'refused') return chip('c-bad', 'Record refused', 'x');
  if (st.requests.some((r) => r.assetId === a.id && r.state === 'waiting')) return chip('c-np', 'Buyer request');
  if (st.records.some((r) => r.assetId === a.id && r.state === 'awaiting')) return chip('c-np', 'Waiting for your workshop');
  if (st.handovers.some((h) => h.assetId === a.id && h.state === 'released')) return chip('c-info', 'Hand over open');
  if (a.passport === 'submitted') return chip('c-info', 'Passport being created');
  return '';
}

/* ---------- O1-m My assets ---------- */
function myAssets() {
  const list = mine().sort((x, y) => new Date((recordsFor(y.id)[0] || {}).at || 0) - new Date((recordsFor(x.id)[0] || {}).at || 0));
  const cards = list.map((a) => {
    const last = recordsFor(a.id)[0];
    const n = certsFor(a.id).length;
    const w = waitingFor(a);
    return `<a class="card asset-card" href="#/assets/${a.id}"><span class="row top">${atype(a.type)}<span class="grow"><span class="h4 d-block">${esc(a.name)}</span><span class="mono xs muted d-block">${esc(a.identifier)}</span></span>${ic('chev')}</span>
     <span class="row sp small"><span>${last ? `${esc(titleOf(last))} · ${proseDate(last.at)}` : 'No record yet'}</span><span class="muted">${plural(n, 'cert')}</span></span><span class="xs muted">${gradeLine(a)}</span>${w ? `<span>${w}</span>` : ''}</a>`;
  }).join('');
  return { title: 'My assets', html: phoneShell({ tab: 'assets' }, `
  <div class="row sp"><div><div class="lbl">Jordan Vale</div><h1 class="h1">My assets</h1></div><a class="btn p" href="#/assets/new/1">${ic('plus')}Add</a></div>
  ${ownerSealing()}${cards || '<p class="muted">No assets yet.</p>'}
  <a class="card add-card" href="#/assets/new/1">${atype('plus')}<span class="h4">Add your next asset</span><span class="xs muted">Car, motorcycle, motorhome, caravan, boat, tractor or machine.</span></a>`) };
}

/* ---------- O3-m The asset page ---------- */
function timelineM(a) {
  const recs = recordsFor(a.id);
  if (!recs.length) return '<p class="muted">No records yet.</p>';
  return `<ol class="tlm" aria-label="Timeline">${recs.map((r) => {
    const m = meterText(r);
    const pill = r.state === 'awaiting' ? chip('c-np', `Waiting for ${writerInfo(r.writer).name}`) : recordPill(r);
    return `<li class="card tight col gap8"><div class="row sp top gap8"><h3 class="h4">${esc(titleOf(r))}${m ? ` · <span class="mono">${m}</span>` : ''}</h3><span class="mono xs muted nowrap">${dataDate(r.at)}</span></div>
     <div class="row wrap gap8">${r.writer ? writer(r.writer) : ''}${grade(r.grade, r.note || '')}</div>${r.values && r.values.result ? `<div class="small muted">${esc(r.values.result)}</div>` : ''}${r.state === 'refused' ? `<div class="small txt-bad">${esc(r.reason)}</div>` : ''}<div>${pill}</div></li>`;
  }).join('')}</ol>`;
}
function photosM(a) {
  const ev = S().evidence.filter((e) => e.assetId === a.id);
  if (!ev.length) return '<p class="muted">No photos or documents yet. Photos are taken in the app at the vehicle, with a one-time code in the frame.</p>';
  const pic = (e) => (e.kind === 'document' ? docPhoto(e.label) : e.label === 'Number plate' ? platePhoto(e.code, a.plate || 'DEMO 105') : e.label === 'Stamped number' ? vinPhoto(e.code, a.identifier) : odoPhoto(nf(a.meterKm || 0), e.code));
  return `<div class="grid2 g10">${ev.map((e) => `<figure class="col gap8 m0">${pic(e)}<figcaption class="xs"><b>${esc(e.label)}</b> · ${e.kind === 'document' ? 'document' : 'in-app'}</figcaption></figure>`).join('')}</div><p class="xs muted">Evidence, not proof. Kept with the record, never marked verified.</p>`;
}
function certsM(a) {
  const list = certsFor(a.id);
  const make = a.items ? `<a class="btn p as-start" href="#/certificates/new/2?asset=${a.id}">${ic('cert')}Make a certificate</a>` : `<p class="small muted">Certificates for the ${esc(a.profile)} profile aren't in the demo yet.</p>`;
  if (!list.length) return `<p class="muted">No certificates yet.</p>${make}`;
  return `${list.map(certCard).join('')}${make}`;
}
function peopleM(a) {
  const ws = writersFor(a);
  return `${ws.map((w) => `<div class="row sp wrap gap8">${writer(w.writerId)}${w.status === 'active' ? chip('c-ok', 'Active', 'check') : w.status === 'invited' ? chip('c-np', 'Invite sent') : chip('c-sup', 'Withdrawn')}</div>`).join('')}
   <a class="btn s as-start" href="#/assets/${a.id}/people">${ic('users')}Manage people</a>`;
}

/* Slot 29 (batteryPassportId): the vehicle's passport holds a link to its battery's own passport, never a copy of the
   state of health. The owner reads that on the battery's page (Art 14(2) of Regulation (EU) 2023/1542). */
function batteryLink(a) {
  if (DECISIONS.batteries !== 'on') return '';
  const b = a.batteryPassportId && (S().batteries || []).find((x) => x.id === a.batteryPassportId);
  if (!b) return '';
  return `<a class="card asset-card" href="#/batteries/${b.id}"><span class="row top">${atype('battery')}<span class="grow"><span class="lbl d-block">Battery passport</span><span class="h4 d-block">${esc(batteryModel(b).name)}</span><span class="mono xs muted d-block">${esc(b.identifier)}</span></span>${ic('chev')}</span>
   <span class="xs muted">This vehicle's passport links to the battery's own passport. Its state of health stays there.</span></a>`;
}

export function ownerAssetPage(a, q) {
  const TABS = [['timeline', 'Timeline'], ['photos', 'Photos'], ['certificates', 'Certificates'], ['people', 'People']];
  const tab = TABS.some(([id]) => id === q.get('tab')) ? q.get('tab') : 'timeline';
  const tabs = `<div class="tabs" role="tablist" aria-label="Asset record">${TABS.map(([id, l]) => `<a role="tab" id="tab-${id}" href="#/assets/${a.id}${id === 'timeline' ? '' : `?tab=${id}`}" aria-selected="${tab === id}" aria-controls="panel" tabindex="${tab === id ? 0 : -1}">${l}</a>`).join('')}</div>`;
  const panel = { timeline: timelineM, photos: photosM, certificates: certsM, people: peopleM }[tab](a);
  const created = a.createdBy === 'p-jordan' ? 'by you' : `by ${esc(person(a.createdBy) ? person(a.createdBy).name : 'the dealer')}`;
  const pass = a.passport === 'submitted' && a.passportJob ? `<div class="row sp"><span class="small">Passport</span>${jobPill(a.passportJob)}</div>` : '';
  return { title: a.short, html: phoneShell({ tab: 'assets', back: '#/assets', backLabel: 'My assets' }, `
  <div class="col gap8">${atype(a.type)}<h1 class="h1">${esc(a.name)}</h1><div class="mono small muted">${esc(a.identifier)}</div><div class="xs muted">${esc(a.profile)} · created ${proseDate(a.createdAt)} ${created}</div>${pass}</div>
  ${batteryLink(a)}
  <div class="duo">${a.items ? `<a class="btn p" href="#/certificates/new/2?asset=${a.id}">${ic('cert')}Certificate</a>` : `<a class="btn p" href="#/assets/${a.id}?tab=certificates">${ic('cert')}Certificates</a>`}<a class="btn s" href="#/assets/${a.id}/records/new">${ic('plus')}Record</a></div>
  ${tabs}<div id="panel" role="tabpanel" aria-labelledby="tab-${tab}" class="col gap12">${panel}</div>
  <hr class="hr"><a class="btn g flush as-start" href="#/assets/${a.id}/handover">${ic('hand')}Hand over to a buyer</a>`) };
}

/* ---------- Certificates: the owner's tab, and the trade list ---------- */
function certCard(c) {
  const a = asset(c.assetId);
  const status = certStatus(c);
  return `<div class="card tight col gap8"><div class="row sp top gap8"><div><div class="h4">${esc(purposeOf(c.purpose).label)} · ${esc(a.short)}</div><div class="mono xs muted">passport.vin/c/${esc(c.code)}</div></div>${status}</div>
   <div class="xs muted">${plural(c.items.length, 'item')} · made ${proseDate(c.madeAt)} · ${c.opens ? `opened ${plural(c.opens, 'time')}` : 'not opened yet'}</div>
   ${c.withdrawn ? '' : `<a class="btn s xs as-start" href="#/certificates/${c.id}/share">${ic('link')}Share<span class="sr"> the ${esc(purposeOf(c.purpose).label)} certificate</span></a>`}</div>`;
}
function certList() {
  const st = S();
  const keepIds = new Set(mine().map((a) => a.id));
  const list = st.certificates.filter((c) => keepIds.has(c.assetId)).sort((a, b) => new Date(b.madeAt) - new Date(a.madeAt));
  if (isOwner()) {
    return { title: 'Certificates', html: phoneShell({ tab: 'certificates' }, `<div class="row sp"><h1 class="h1">Certificates</h1><a class="btn p" href="#/certificates/new/1">${ic('plus')}New</a></div>
    <p class="small muted mtn8">Each link shows a reader ticks, who recorded them and when, never your records. A tick on a "never" item does say the count is zero.</p>${list.map(certCard).join('') || '<p class="muted">No certificates yet. Make one from an asset.</p>'}`) };
  }
  const rows = list.map((c) => {
    const a = asset(c.assetId);
    return `<tr><th scope="row"><b>${esc(purposeOf(c.purpose).label)}</b> · ${c.items.length} items${c.requestId ? ' <span class="xs muted">for a buyer request</span>' : ''}</th><td class="small"><a href="#/assets/${a.id}">${esc(a.short)}</a></td><td class="mono small">passport.vin/c/${esc(c.code)}</td><td class="small">${proseDate(c.madeAt)} · ${esc(person(c.madeBy).name)}</td><td class="num">${c.opens}</td>
     <td>${certStatus(c)}</td><td class="ta-r">${c.withdrawn ? '' : `<a class="btn g" href="#/certificates/${c.id}/share">Share<span class="sr"> the ${esc(purposeOf(c.purpose).label)} certificate for the ${esc(a.short)}</span></a>`}</td></tr>`;
  }).join('');
  const earlier = mine().reduce((n, a) => n + (a.certCount || 0), 0);
  return { title: 'Certificates', html: desktopShell({ kind: 'trade', nav: 'certificates' }, `
  <div class="pagehead"><div class="col gap4"><div class="lbl">Brightmere Motors</div><h1 class="h1">Certificates</h1></div><a class="btn p" href="#/certificates/new/1">${ic('cert')}Make a certificate</a></div>
  ${rows ? `<table class="tbl"><caption class="sr">Certificates</caption><thead><tr><th scope="col">Certificate</th><th scope="col">Vehicle</th><th scope="col">Link</th><th scope="col">Made</th><th scope="col" class="num">Opened</th><th scope="col">Status</th><th scope="col"><span class="sr">Share</span></th></tr></thead><tbody>${rows}</tbody></table>`
    : '<div class="card col gap12 center"><p class="h4">No certificates made in the demo yet.</p><p class="small muted">Make one from any vehicle in stock.</p></div>'}
  ${earlier ? `<p class="xs muted">Plus ${plural(earlier, 'certificate')} from before the demo started, on the vehicles' own pages.</p>` : ''}`) };
}

/* ---------- C2-m Share (owner, phone) ---------- */
export function ownerSharePage(c) {
  const a = asset(c.assetId);
  const pending = c.items.filter((i) => i.state !== 'proven').length;
  const old = c.items.filter((i) => i.state === 'proven' && outOfDate(i)).length;
  const link = `passport.vin/c/${c.code}`;
  const sub = c.withdrawn ? 'This link no longer shows the certificate. The proofs behind it stay on record.' : `${plural(c.items.length, 'item')} · ${pending ? `${pending} being published` : 'all on record'}${old ? ` · ${old} out of date` : ''}`;
  return { title: `Share · ${purposeOf(c.purpose).label}`, html: phoneShell({ tab: 'certificates', back: `#/assets/${a.id}?tab=certificates`, backLabel: a.short }, `
  <div class="col gap8"><div class="lbl">Certificate · ${esc(purposeOf(c.purpose).label)}</div><h1 class="h1">${c.withdrawn ? 'Link withdrawn' : 'Ready to share'}</h1><p class="small muted">${sub}</p></div>
  ${c.withdrawn ? '' : `<div class="card col gap12 center"><div class="qr">${qr(SEED(c), `QR code for ${link} (demo)`)}</div><div class="mono small">${esc(link)}</div></div>
  <div class="duo"><button type="button" class="btn p big" data-action="copy-link" data-v="#/c/${esc(c.code)}">${ic('copy')}Copy link</button><button type="button" class="btn s big" data-action="share-link" data-v="#/c/${esc(c.code)}">${ic('send')}Share…</button></div>
  <button type="button" class="btn s big full" data-action="not-yet" data-msg="The printable page comes in a later step of the demo.">${ic('print')}Printable page</button>
  <a class="btn g flush as-start" href="#/c/${esc(c.code)}">See exactly what a reader sees ${ic('right')}</a>`}
  <div class="card tight col gap8"><div class="lbl">Shared with</div><div class="small">${c.opens ? `Link opened <b>${plural(c.opens, 'time')}</b> · last ${ago(c.lastOpenedAt)}` : 'Not opened yet'}</div>
   ${c.withdrawn ? '' : `<button type="button" class="btn d as-start" data-action="withdraw" data-v="${c.id}">Withdraw link</button>`}</div>`) };
}

export const routes = [
  [/^\/assets$/, () => (isOwner() ? myAssets() : { redirect: '#/stock' })],
  [/^\/certificates$/, certList],
  [/^\/certificates\/owner$/, () => ({ redirect: '#/certificates' })]
];

