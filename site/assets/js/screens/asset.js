/* O3 Asset page (trade, desktop). Values show here because the viewer keeps the vehicle; readers never see them. */
import { esc, ic, nf, dataDate, clock, proseDate, sameDay, plural } from '../lib.js';
import { S, asset, recordsFor, certsFor, person, writerInfo, isOwner, keeps, writersFor, staleUntil } from '../store.js';
import { purposeOf } from '../data.js';
import { isRunning } from '../jobs.js';
import { desktopShell, phoneShell } from '../shells.js';
import { chip, grade, src, writer, jobPill, atype, platePhoto, vinPhoto, odoPhoto, docPhoto, km, certStatus } from '../parts.js';
import { recordPill } from './stock.js';
import { ownerAssetPage } from './owner.js';

const TABS = [['timeline', 'Timeline'], ['photos', 'Photos'], ['documents', 'Documents'], ['certificates', 'Certificates'], ['people', 'People']];
const TITLE = { intake: 'Intake', reading: 'Reading', service: 'Service', inspection: 'Inspection', 'cross-check': 'Cross-checks', registration: 'First registration', repair: 'Repair', damage: 'Damage' };

function valuesLine(r) {
  const v = r.values || {};
  const parts = [];
  if (v.odometerKm != null) parts.push(`Odometer <span class="mono">${km(v.odometerKm)}</span>`);
  if (v.engineHours != null) parts.push(`Engine hours <span class="mono">${nf(v.engineHours)} h</span>`);
  if (v.keepers != null) parts.push(`keepers ${v.keepers}`);
  if (v.batteryHealthPct != null) parts.push(`battery ${v.batteryHealthPct}%`);
  if (v.firstRegistration) parts.push(`first registered ${proseDate(v.firstRegistration)}`);
  if (v.result) parts.push(esc(v.result));
  return parts.length ? `<div class="small muted">${parts.join(' · ')}</div>` : '';
}

function timeline(a) {
  const ev = (r) => {
    const whenTxt = typeof r.at === 'number' || String(r.at).includes('T') ? `${dataDate(r.at)}<br>${clock(r.at)}` : dataDate(r.at);
    const title = r.kind === 'intake' ? `Intake · ${plural(r.details || Object.keys(r.values || {}).length || 1, 'detail')}` : r.title || TITLE[r.kind] || r.kind;
    const grades = r.checks ? r.checks.map((n) => grade('checked', n)).join('') : grade(r.grade, r.note || (r.grade === 'inspected' ? writerInfo(r.writer).name : ''));
    const who = r.writer ? writer(r.writer) : '';
    const refused = r.state === 'refused' ? `<div class="small txt-bad">${esc(r.reason)}</div>` : '';
    return `<li class="ev"><div class="d">${whenTxt}</div><div class="dot ${r.state === 'sealing' ? 'seal' : ''}" aria-hidden="true"></div>
     <div class="card tight row sp top"><div class="col gap6"><h3 class="h4">${esc(title)}</h3><div class="row wrap gap8">${who}${grades}${src(r.source)}</div>${valuesLine(r)}${refused}${r.by ? `<div class="xs muted">by ${esc(person(r.by).name)}</div>` : ''}</div>
     <div class="col gap8 end">${recordPill(r)}</div></div></li>`;
  };
  const recs = recordsFor(a.id);
  return recs.length ? `<ol class="tl" aria-label="Timeline">${recs.map(ev).join('')}</ol>` : '<p class="muted">No records yet.</p>';
}

function photos(a) {
  const ev = S().evidence.filter((e) => e.assetId === a.id && e.kind === 'photo');
  if (!ev.length) return '<p class="muted">No photos yet. Photos are taken in the app at the vehicle, with a one-time code in the frame.</p>';
  const pic = (e) => (e.label === 'Number plate' ? platePhoto(e.code, a.plate) : e.label === 'Stamped number' ? vinPhoto(e.code, a.identifier) : odoPhoto(nf(a.meterKm), e.code));
  return `<div class="grid3">${ev.map((e) => `<figure class="col gap8 m0">${pic(e)}<figcaption class="small"><b>${esc(e.label)}</b> · ${clock(e.takenAt)} · in-app</figcaption></figure>`).join('')}</div>
   <p class="xs muted">Photos are evidence, not proof. They are kept with the record and never marked verified.</p>`;
}
function documents(a) {
  const ev = S().evidence.filter((e) => e.assetId === a.id && e.kind === 'document');
  if (!ev.length) return '<p class="muted">No documents yet.</p>';
  return `<div class="grid3">${ev.map((e) => `<div class="col gap8">${docPhoto(e.label)}<div class="small"><b>${esc(e.label)}</b> · evidence only, never shown to a reader</div></div>`).join('')}</div>`;
}
function certificates(a) {
  const list = certsFor(a.id);
  const earlier = a.certCount || 0;
  if (!list.length) return `<div class="col gap12"><p class="muted">${earlier ? `${plural(earlier, 'certificate')} from before the demo started.` : 'No certificates yet.'}</p>${a.items ? `<a class="btn p as-start" href="#/certificates/new/2?asset=${a.id}">${ic('cert')}Make a certificate</a>` : ''}</div>`;
  return `<table class="tbl"><caption class="sr">Certificates</caption><thead><tr><th scope="col">Certificate</th><th scope="col">Link</th><th scope="col">Made</th><th scope="col">Status</th><th scope="col" class="num">Opened</th><th scope="col"><span class="sr">Share</span></th></tr></thead><tbody>
  ${list.map((c) => `<tr><th scope="row"><b>${esc(purposeOf(c.purpose).label)}</b> · ${c.items.length} items</th><td class="mono small">passport.vin/c/${esc(c.code)}</td><td class="small">${proseDate(c.madeAt)}</td><td>${certStatus(c)}</td><td class="num">${c.opens}</td><td class="ta-r"><a class="btn g" href="#/certificates/${c.id}/share">Share<span class="sr"> the ${esc(purposeOf(c.purpose).label)} certificate</span></a></td></tr>`).join('')}
  </tbody></table>${earlier ? `<p class="xs muted mt8">Plus ${plural(earlier, 'certificate')} from before the demo started.</p>` : ''}`;
}
function people(a) {
  const rows = writersFor(a).map((w) => {
    const state = w.status === 'invited' ? chip('c-np', 'Invite sent') : w.status === 'withdrawn' ? chip('c-neutral', `Withdrawn ${dataDate(w.withdrawnAt)}`) : chip('c-ok', 'Active', 'check');
    return `<div class="rowbox line"><div class="row sp wrap gap8"><div class="row gap8">${writer(w.writerId)}<span class="small muted">${esc(w.role)}${w.may ? ` · ${esc(w.may.join(', ').toLowerCase())}` : ''}</span></div>${state}</div></div>`;
  }).join('');
  return `<div class="col gap12">${rows}<p class="small muted">Everyone listed can write to this passport. Records name who wrote them; a withdrawn writer's records stay.</p>
   ${keeps(a) ? `<a class="btn s as-start" href="#/assets/${a.id}/people">${ic('users')}Manage people</a>` : ''}</div>`;
}

function answerCard(a) {
  if (!a.items) return `<div class="card col gap8"><div class="lbl">What this passport can answer</div><p class="small muted">The questions for the ${esc(a.profile)} profile aren't in the demo yet.</p></div>`;
  const vals = Object.entries(a.items).map(([id, s]) => ((s === 'ready' || s === 'proven') && staleUntil(a, id) ? 'old' : s));
  const n = (s) => vals.filter((v) => v === s).length;
  const rows = [['Ready to prove', n('ready'), 'c-info'], ['Already proven', n('proven'), 'c-ok'], ['Needs a record first', n('needs'), 'c-np'], ['Cannot be shown', n('cannot'), 'c-sup']];
  if (n('old')) rows.splice(2, 0, ['Out of date', n('old'), 'c-np']);
  if (n('na')) rows.push(["Doesn't apply", n('na'), 'c-neutral']);
  return `<div class="card col gap12"><div class="lbl">What this passport can answer</div>
   ${rows.map(([l, k, c]) => `<div class="row sp"><span class="chip ${c}">${l}</span><span class="mono">${k}</span></div>`).join('')}
   <p class="xs muted">Out of ${vals.length} car questions in 7 groups. "Cannot be shown" is visible only inside your account.${n('old') ? ' "Out of date" means it was proven, but the record behind it is now too old.' : ''}${n('na') ? " \"Doesn't apply\" means the question doesn't fit this vehicle, such as a timing belt on an electric car." : ''}</p><a class="btn p full" href="#/certificates/new/2?asset=${a.id}">Make a certificate</a></div>`;
}

function strip(a) {
  const now = Date.now();
  const jobs = S().jobs.filter((j) => j.assetId === a.id && isRunning(j, now));
  if (!jobs.length) return '';
  const recs = jobs.filter((j) => j.kind !== 'passport').length;
  const parts = [];
  if (recs) parts.push(`${recs} ${recs === 1 ? 'proof' : 'proofs'} sealing`);
  if (jobs.some((j) => j.kind === 'passport')) parts.push('the passport is being created');
  const first = jobs.find((j) => j.kind !== 'passport') || jobs[0];
  return `<div class="note ac">${ic('clock')}<div class="small grow"><b>${parts.join(', and ')}.</b> You can keep working; ${jobs.length === 1 ? 'it turns' : 'each turns'} On record by itself.</div>${jobPill(first.id)}</div>`;
}

function page({ m, q }) {
  const a = asset(m[1]);
  if (isOwner()) {
    if (a && keeps(a)) return ownerAssetPage(a, q);
    const gone = a && writersFor(a).find((w) => w.writerId === 'p-jordan' && w.role === 'Former keeper');
    return { title: gone ? 'Handed over' : 'Not found', html: phoneShell({ tab: 'assets', back: '#/assets', backLabel: 'My assets' }, `<h1 class="h1">${gone ? 'Handed over' : 'Not in your account'}</h1>
     <p class="muted">${gone ? `You handed over the ${esc(a.short)} on ${proseDate(gone.withdrawnAt)}. Its records stay with it, marked as yours.` : 'This asset isn\'t in your account.'}</p><a class="btn s as-start" href="#/assets">My assets</a>`) };
  }
  const handed = a && !keeps(a) && writersFor(a).find((w) => w.writerId === 'biz-brightmere' && w.role === 'Former keeper');
  if (a && !keeps(a) && !handed) return { title: 'Not found', html: desktopShell({ kind: 'trade', nav: 'stock' }, `<h1 class="h1">Not in your stock</h1><p class="muted">This vehicle is kept by someone else. <a href="#/stock">Back to stock</a>.</p>`) };
  if (!a) return { title: 'Not found', html: desktopShell({ kind: 'trade', nav: 'stock' }, `<h1 class="h1">No vehicle here</h1><p class="muted">This vehicle isn't in your stock. <a href="#/stock">Back to stock</a>.</p>`) };
  const tab = TABS.some(([id]) => id === q.get('tab')) ? q.get('tab') : 'timeline';
  const counts = { photos: S().evidence.filter((e) => e.assetId === a.id && e.kind === 'photo').length, documents: S().evidence.filter((e) => e.assetId === a.id && e.kind === 'document').length, certificates: certsFor(a.id).length + (a.certCount || 0), people: writersFor(a).filter((w) => w.status !== 'withdrawn').length };
  const tabs = `<div class="tabs" role="tablist" aria-label="Vehicle record">${TABS.map(([id, label]) => `<a role="tab" id="tab-${id}" href="#/assets/${a.id}${id === 'timeline' ? '' : `?tab=${id}`}" aria-selected="${tab === id}" aria-controls="panel" tabindex="${tab === id ? 0 : -1}">${label}${counts[id] != null ? ` <span class="c">${counts[id]}</span>` : ''}</a>`).join('')}</div>`;
  const panel = { timeline, photos, documents, certificates, people }[tab](a);
  const created = person(a.createdBy);
  const photoCard = counts.photos ? `<div class="card col gap8"><div class="lbl">Photos</div><div class="grid3 g8 thumbs">${platePhoto(a.photoCode, a.plate)}${vinPhoto(a.photoCode, a.identifier)}${odoPhoto(nf(a.meterKm), a.photoCode)}</div></div>` : '';
  return { title: a.short || a.name, html: desktopShell({ kind: 'trade', nav: 'stock' }, `
  <nav class="crumbs" aria-label="Breadcrumb"><a href="#/stock">Stock</a> / ${esc(a.short || a.name)}</nav>
  <div class="card head row sp top wrap"><div class="row gap16 top">${atype(a.type)}<div class="col gap8"><h1 class="h1 s26">${esc(a.name)}</h1>
   <div class="row wrap gap16 small"><span class="mono">${esc(a.identifier)}</span><span class="muted">Profile: ${esc(a.profile)} · Standard ${esc(a.standard)}</span><span class="muted">Created ${sameDay(a.createdAt, Date.now()) ? 'today' : proseDate(a.createdAt)} by ${created && created.businessId ? `${esc(writerInfo(created.businessId).name)} (${esc(created.name)})` : created ? `the owner, ${esc(created.name)}` : 'Brightmere Motors'}</span></div></div></div>
   ${handed ? `<div class="row wrap gap8">${chip('c-neutral', `Handed over ${dataDate(handed.withdrawnAt)}`)}<span class="small muted">Read only. Its records stay, marked as yours.</span></div>` : `<div class="row wrap"><a class="btn s" href="#/assets/${a.id}/handover">${ic('hand')}Hand over</a><a class="btn s" href="#/assets/${a.id}/records/new">${ic('plus')}Add a record</a>${a.items ? `<a class="btn p" href="#/certificates/new/2?asset=${a.id}">${ic('cert')}Make a certificate</a>` : ''}</div>`}</div>
  ${strip(a)}
  <div class="split"><div class="col gap16">${tabs}<div id="panel" role="tabpanel" aria-labelledby="tab-${tab}">${panel}</div></div>
  <div class="col gap16">${handed ? '' : answerCard(a)}${photoCard}</div></div>`) };
}

export const routes = [[/^\/assets\/([\w-]+)$/, page]];
