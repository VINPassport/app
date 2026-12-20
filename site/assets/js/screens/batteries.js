/* Battery passports under Regulation (EU) 2023/1542, on demo data only.
   Manufacturer: the list, issuing a passport, and a passport's own page with the three Annex XIII access levels.
   Owner: the battery's page with its state of health (Art 14(2)) and a verdict on a fixed line.
   Public: the page the QR code opens (Art 77(3)) and a shared verdict. A reader never sees a value. */
import { esc, ic, nf, proseDate, dataDate, ago, plural, code as newCode, rid } from '../lib.js';
import { S, save, asset, person, biz, writerInfo, meId, isOwner, keeps, view, logAction } from '../store.js';
import { BATTERY_KINDS, BATTERY_MODELS, BATTERY_STATUS, SOH_RUNGS, BATTERY_DUTY_FROM, batteryModel } from '../data.js';
import { start } from '../jobs.js';
import { desktopShell, phoneShell, publicShell, logo, issuerMark } from '../shells.js';
import { chip, grade, src, writer, writerChip, jobPill, atype, qr, tick, ps, kpi } from '../parts.js';

/* The manufacturer workspace in the demo is Strendt's, as in the shell. */
const MAKER = 'biz-strendt';
const shell = (nav, body) => desktopShell({ kind: 'maker', nav }, body);
const all = () => S().batteries || [];
const bat = (id) => all().find((b) => b.id === id);
const byIdentifier = (x) => all().find((b) => b.identifier.toUpperCase() === String(x).toUpperCase());
const verdictById = (id) => (S().verdicts || []).find((v) => v.id === id);
const verdictByCode = (k) => (S().verdicts || []).find((v) => v.code.toUpperCase() === String(k).toUpperCase());
const qrNum = (s) => [...s].reduce((n, ch) => n + ch.charCodeAt(0), 0);
/* The last reading on record. A refused reading never counts. */
const latest = (b) => b.readings.filter((r) => r.state !== 'refused').slice(-1)[0] || null;
const statusWord = (b) => (BATTERY_STATUS[b.status] || BATTERY_STATUS.original)[0];
const statusChip = (b) => (b.state === 'issuing' && b.jobId ? jobPill(b.jobId) : chip(b.status === 'waste' ? 'c-np' : 'c-info', statusWord(b)));
const verdictLabel = (rung) => `State of health above ${rung}%`;
const kv = (k, v) => `<div class="kv line"><span class="small">${k}</span><span class="small">${v}</span></div>`;
const BMS = 'against: battery management system';

/* Annex XIII point 1 (everyone), point 2 (legitimate interest and authorities), point 3 (authorities only).
   In the demo each is a specimen, never a real document. */
const DOCS = {
  everyone: ['Carbon footprint declaration', 'Recycled content', 'Expected lifetime and performance', 'EU declaration of conformity'],
  build: ['Detailed composition', 'Part numbers for components', 'Dismantling information', 'Safety measures'],
  tests: ['Test reports proving compliance']
};
const docRows = (list) => list.map((l) => `<div class="kv line"><span class="row gap8 small">${ic('doc')}${esc(l)}</span><span class="xs muted">Demo specimen</span></div>`).join('');

/* Annex XIII point 1: what everyone may read, free of charge (Art 78(b)). Nothing from points 2, 3 or 4. */
function publicFacts(b) {
  const m = batteryModel(b);
  return [
    kv('Manufacturer', esc(writerInfo(b.operator).name)),
    kv('Model', esc(m.name)),
    kv('Category', esc(BATTERY_KINDS[m.kind].label)),
    kv('Chemistry', esc(m.chemistry)),
    kv('Rated capacity', `<span class="mono">${nf(m.ah)} Ah</span>`),
    kv('Nominal voltage', `<span class="mono">${nf(m.volts)} V</span>`)
  ].join('');
}

/* The integrity rules. Annex XIII point 4: cycles and negative events are counts, so they never go down, and the
   status moves forward only. Art 77(7): a second life is a new passport linked to the original. Art 77(8): the passport
   ends after recycling. No direction rule for state of health: it can be re-estimated. */
const RULES = [
  'Charge cycles never go down.',
  'Negative events, such as accidents, are counted, and the count never goes down.',
  'The status moves forward only: Original, then Re-used, Repurposed or Remanufactured, then Waste.',
  'A second life gets a new passport, linked to this one (Art 77(7)).',
  'After recycling, the passport ends (Art 77(8)).',
  'The facts everyone sees stay the same within one version of the passport.'
];
const rulesCard = () => `<section class="card col gap8" aria-labelledby="br-h"><h2 class="lbl" id="br-h">Integrity rules</h2><ul class="plain col gap8">${RULES.map((r) => `<li class="row top gap8 small">${ic('check')}<span>${esc(r)}</span></li>`).join('')}</ul></section>`;

function statusCard(b) {
  const now = (BATTERY_STATUS[b.status] || BATTERY_STATUS.original)[1];
  const steps = [['Original', 0], ['Re-used, repurposed or remanufactured', 1], ['Waste', 2]];
  return `<section class="card col gap8" aria-labelledby="bs-h"><h2 class="lbl" id="bs-h">Status</h2><ol class="plain col gap8">${steps.map(([l, k]) => `<li class="row sp gap8 small"><span>${esc(l)}</span>${k === now ? chip('c-info', 'Now') : k < now ? chip('c-neutral', 'Before') : ''}</li>`).join('')}
   <li class="row sp gap8 small"><span>Recycled</span><span class="xs muted">The passport ends</span></li></ol>
   <p class="xs muted">It only moves forward (Annex XIII point 4). A second life starts a new passport, linked to this one.</p></section>`;
}

function fittedCard(b) {
  if (!b.fittedVin) return `<section class="card col gap8" aria-labelledby="bf-h"><h2 class="lbl" id="bf-h">Fitted to</h2><p class="small muted">${batteryModel(b).kind === 'industrial' ? 'Stationary storage. It is not in a vehicle.' : 'Not linked to a vehicle passport.'}</p></section>`;
  return `<section class="card col gap8" aria-labelledby="bf-h"><h2 class="lbl" id="bf-h">Fitted to</h2><div class="mono small">${esc(b.fittedVin)}</div><p class="xs muted">The vehicle's passport links to this one and never copies its state of health.</p></section>`;
}

/* Art 77(3) and 13(6): a QR code on the battery links to a unique identifier, following ISO/IEC 15459. */
function qrCard(b) {
  const link = `passport.vin/b/${b.identifier}`;
  return `<section class="card col gap12 center" aria-labelledby="bq-h"><h2 class="lbl" id="bq-h">QR code on the battery</h2><div class="qr">${qr(qrNum(b.identifier), `QR code for ${link} (demo)`)}</div>
   <div class="mono small">${esc(b.identifier)}</div><p class="xs muted">It opens the public page for this identifier (Art 77(3)). The identifier follows ISO/IEC 15459; this one is a demo value, and the picture encodes nothing yet.</p>
   <a class="btn s" href="#/b/${esc(b.identifier)}">See the public page</a></section>`;
}

function readingsTable(b) {
  if (!b.readings.length) return '<p class="small muted">No readings yet. They come from the battery management system, through your connector.</p>';
  const rows = [...b.readings].reverse().map((r) => `<tr><td class="mono small nowrap">${dataDate(r.at)}</td><td>${writer(r.writer)}<div class="xs muted mt4">${esc(r.via)}</div></td><td class="num mono">${r.soh}%</td><td class="num mono">${nf(r.cycles)}</td><td class="num mono">${nf(r.events)}</td>
    <td>${r.state === 'refused' ? `${chip('c-bad', 'Refused', 'x')}<div class="xs txt-bad mt4">${esc(r.reason)}</div>` : ps('ok')}</td></tr>`).join('');
  return `<table class="tbl"><caption class="sr">Readings, newest first</caption><thead><tr><th scope="col">Date</th><th scope="col">From</th><th scope="col" class="num">State of health</th><th scope="col" class="num">Cycles</th><th scope="col" class="num">Negative events</th><th scope="col">Result</th></tr></thead><tbody>${rows}</tbody></table>`;
}

/* ---------- who sees what: the three access levels of Art 77(2) and Annex XIII ---------- */
function everyonePanel(b) {
  return `<div class="col gap16"><p class="small muted">Anyone, free of charge and without an account, from the QR code on the battery (Annex XIII point 1, Art 78(b)).</p>
  <section class="card col gap4" aria-labelledby="pf-h"><h3 class="lbl" id="pf-h">Model facts</h3>${publicFacts(b)}</section>
  <section class="card col gap4" aria-labelledby="pd-h"><h3 class="lbl" id="pd-h">Documents</h3>${docRows(DOCS.everyone)}</section></div>`;
}
/* Art 77(2)(c): persons with a legitimate interest, for (a) repairers, remanufacturers, second-life operators and
   recyclers. Point 2 is also open to the Commission and authorities; point 4 to persons with a legitimate interest only.
   Who qualifies is set by the implementing act under Art 77(9). */
function interestPanel(b) {
  const r = latest(b);
  const top = r ? `<div class="grid4">${kpi('State of health', `${r.soh}%`)}${kpi('Status', esc(statusWord(b)))}${kpi('Charge cycles', nf(r.cycles))}${kpi('Negative events', nf(r.events), r.events ? '' : 'As far as this record goes')}</div>` : '';
  return `<div class="col gap16"><p class="small muted">Repairers, remanufacturers, second-life operators and recyclers (Annex XIII points 2 and 4, Art 77(2)). One battery's own readings are for them alone (point 4). Who qualifies is set by a Commission implementing act (Art 77(9)). Their access is checked before anything shows.</p>
  ${top}
  <section class="col gap8" aria-labelledby="rd-h"><h3 class="lbl" id="rd-h">Readings</h3>${readingsTable(b)}</section>
  <section class="card col gap4" aria-labelledby="bd-h"><h3 class="lbl" id="bd-h">How it is built and taken apart</h3>${docRows(DOCS.build)}</section>
  <div class="note small">${ic('info')}<span>Whoever bought the battery, such as the owner of the vehicle, may read its state of health (Art 14(2)). They can show a verdict, such as "State of health above 90%", without the number.</span></div></div>`;
}
function authoritiesPanel() {
  return `<div class="col gap16"><p class="small muted">Notified bodies, market surveillance authorities and the Commission (Annex XIII points 2 and 3).</p>
  <section class="card col gap4" aria-labelledby="bt-h"><h3 class="lbl" id="bt-h">Test reports</h3>${docRows(DOCS.tests)}</section>
  <section class="card col gap4" aria-labelledby="bd-h"><h3 class="lbl" id="bd-h">How it is built and taken apart</h3>${docRows(DOCS.build)}</section></div>`;
}

/* ---------- Manufacturer: the list ---------- */
function list() {
  const rows = all().map((b) => {
    const mo = batteryModel(b);
    const fitted = b.fittedVin ? `<span class="mono small">${esc(b.fittedVin)}</span>` : `<span class="small muted">${mo.kind === 'industrial' ? 'Stationary' : 'No vehicle passport'}</span>`;
    return `<tr class="click" data-go="#/maker/batteries/${b.id}"><th scope="row"><a class="rowlink mono small" href="#/maker/batteries/${b.id}">${esc(b.identifier)}</a></th><td class="small">${esc(mo.name)}</td><td class="small">${esc(BATTERY_KINDS[mo.kind].label)}</td>
     <td>${fitted}</td><td class="nowrap">${statusChip(b)}</td><td class="small">${esc(person(b.issuedBy) ? person(b.issuedBy).name : '')}</td><td class="mono small nowrap">${dataDate(b.issuedAt)}</td></tr>`;
  }).join('');
  const kinds = Object.values(BATTERY_KINDS).map((k) => `<div class="card col gap8">${atype('battery')}<h3 class="h4">${esc(k.label)}</h3><p class="small muted">${esc(k.def)}</p></div>`).join('');
  return { title: 'Battery passports', html: shell('batteries', `<div class="pagehead"><div class="col gap4"><div class="lbl">${esc(biz(MAKER).name)}</div><h1 class="h1">Battery passports</h1>
    <p class="muted">Required from ${proseDate(BATTERY_DUTY_FROM)} for every battery of the three kinds below placed on the market (Art 77(1)).</p></div>
   <a class="btn p" href="#/maker/batteries/new">${ic('plus')}Issue a battery passport</a></div>
  ${rows ? `<table class="tbl"><caption class="sr">Battery passports</caption><thead><tr><th scope="col">Passport</th><th scope="col">Battery</th><th scope="col">Kind</th><th scope="col">Fitted to</th><th scope="col">Status</th><th scope="col">Issued by</th><th scope="col">Issued</th></tr></thead><tbody>${rows}</tbody></table>`
    : '<div class="card col gap12 center"><p class="h4">No battery passports yet.</p></div>'}
  <section class="col gap12" aria-labelledby="bk-h"><h2 class="h3" id="bk-h">Which batteries need one</h2><div class="grid3">${kinds}</div><p class="xs muted">The definitions of Art 3 of Regulation (EU) 2023/1542, in short.</p></section>`) };
}

/* ---------- Manufacturer: issue a passport ---------- */
function nextIdentifier(m) {
  const n = Math.max(0, ...all().filter((b) => b.model === m.id).map((b) => Number(b.identifier.slice(-6)) || 0)) + 1;
  return `${m.prefix}-${String(n).padStart(6, '0')}`;
}
function nextVin() {
  const n = Math.max(4417, ...all().map((b) => (b.fittedVin && b.fittedVin.startsWith('XV9EX4A27R') ? Number(b.fittedVin.slice(-7)) || 0 : 0))) + 1;
  return `XV9EX4A27R${String(n).padStart(7, '0')}`;
}
function draft() {
  const st = S();
  if (!st.drafts.battery) st.drafts.battery = { model: 'ex4', vin: nextVin(), error: null };
  return st.drafts.battery;
}
const modelFor = (d) => BATTERY_MODELS.find((x) => x.id === d.model) || BATTERY_MODELS[0];

function issueForm() {
  const d = draft();
  const mo = modelFor(d);
  const opts = BATTERY_MODELS.map((x) => {
    const k = BATTERY_KINDS[x.kind];
    const on = d.model === x.id;
    return `<button type="button" class="opt ac" role="radio" aria-checked="${on}" tabindex="${on ? 0 : -1}" data-action="bp-model" data-v="${x.id}"><span class="radio ${on ? 'on' : ''}" aria-hidden="true"></span><span class="grow"><span class="h4 d-block">${esc(x.name)}</span><span class="small muted d-block">${esc(k.label)}. ${esc(k.def)}</span></span></button>`;
  }).join('');
  /* Slot 29: an EV battery's passport is linked from the vehicle's passport, never copied into it. */
  const vinField = mo.kind === 'ev' ? `<div class="field"><label for="bpVin">Fitted to (VIN)</label><div class="input mono ${d.error ? 'err' : ''}"><input id="bpVin" data-field="bpVin" value="${esc(d.vin)}" maxlength="20" autocomplete="off" spellcheck="false" autocapitalize="characters" aria-describedby="bpVin-help"></div>
     <span class="help ${d.error ? 'err' : ''}" id="bpVin-help">${esc(d.error || 'The vehicle\'s passport gets a link to this one, never a copy of its state of health.')}</span></div>`
    : `<p class="small muted">${mo.kind === 'industrial' ? 'Stationary storage, so it is not linked to a vehicle passport.' : 'An e-bike has no vehicle passport, so this passport stands on its own.'}</p>`;
  return { title: 'Issue a battery passport', html: shell('batteries', `
  <nav class="crumbs" aria-label="Breadcrumb"><a href="#/maker/batteries">Battery passports</a> / Issue a passport</nav>
  <div class="col gap4"><h1 class="h1">Issue a battery passport</h1><p class="muted">The model facts come from your model list. The maker comes from your verified profile.</p></div>
  <div class="grid2"><section class="card col gap12" aria-labelledby="bm-h"><h2 class="lbl" id="bm-h">Battery model</h2><div class="col gap8" role="radiogroup" aria-labelledby="bm-h">${opts}</div></section>
   <section class="card col gap16" aria-labelledby="bi-h"><h2 class="lbl" id="bi-h">This passport</h2>
    <div class="col">${kv('Identifier', `<span class="mono">${esc(nextIdentifier(mo))}</span>`)}${kv('Placed on the market by', esc(biz(MAKER).name))}${kv('Status', 'Original')}${kv('Rated capacity', `<span class="mono">${nf(mo.ah)} Ah</span>`)}${kv('Nominal voltage', `<span class="mono">${nf(mo.volts)} V</span>`)}</div>
    ${vinField}</section></div>
  <div class="note small">${ic('info')}<span>Everyone sees the model facts. State of health, status, cycles and negative events are for persons with a legitimate interest; test reports are for authorities (Annex XIII).</span></div>
  <div class="wizfoot"><a class="btn s" href="#/maker/batteries">${ic('left')}Back</a><button type="button" class="btn p big" data-action="bp-issue">Issue the passport${ic('right')}</button></div>`) };
}

/* ---------- Manufacturer: a passport's own page ---------- */
const TABS = [['everyone', 'Everyone'], ['interest', 'Legitimate interest'], ['authorities', 'Authorities']];
function detail({ m, q }) {
  const b = bat(m[1]);
  if (!b) return { redirect: '#/maker/batteries' };
  const mo = batteryModel(b);
  const maker = writerInfo(b.operator).name;
  const issuer = person(b.issuedBy);
  const tab = TABS.some(([id]) => id === q.get('tab')) ? q.get('tab') : 'everyone';
  const tabs = `<div class="tabs" role="tablist" aria-labelledby="ws-h">${TABS.map(([id, l]) => `<a role="tab" id="tab-${id}" href="#/maker/batteries/${b.id}${id === 'everyone' ? '' : `?tab=${id}`}" aria-selected="${tab === id}" aria-controls="panel" tabindex="${tab === id ? 0 : -1}">${l}</a>`).join('')}</div>`;
  const panel = { everyone: everyonePanel, interest: interestPanel, authorities: authoritiesPanel }[tab](b);
  return { title: mo.short, html: shell('batteries', `
  <nav class="crumbs" aria-label="Breadcrumb"><a href="#/maker/batteries">Battery passports</a> / ${esc(b.identifier)}</nav>
  <div class="card head row sp top wrap"><div class="row gap16 top">${atype('battery')}<div class="col gap8"><h1 class="h1 s26">${esc(mo.name)}</h1>
   <div class="row wrap gap16 small"><span class="mono">${esc(b.identifier)}</span><span class="muted">${esc(BATTERY_KINDS[mo.kind].label)}</span><span class="muted">Issued ${proseDate(b.issuedAt)} by ${esc(maker)}${issuer ? ` (${esc(issuer.name)})` : ''}</span></div></div></div>
   <div class="row wrap gap8">${statusChip(b)}<a class="btn s" href="#/b/${esc(b.identifier)}">${ic('qr')}Public page</a></div></div>
  <div class="split"><div class="col gap16"><h2 class="h3" id="ws-h">Who sees what</h2>${tabs}<div id="panel" role="tabpanel" aria-labelledby="tab-${tab}">${panel}</div></div>
  <div class="col gap16">${qrCard(b)}${fittedCard(b)}${rulesCard()}${statusCard(b)}
   <p class="xs muted">${esc(maker)} keeps this passport accurate and up to date, and may authorise another operator in writing to do it on its behalf (Art 77(4)). It stays readable even if ${esc(maker)} stops trading (Art 78(e)).</p></div></div>`) };
}

/* ---------- Owner: the battery's page, and a verdict ---------- */
function ownerCtx(id) {
  const b = bat(id);
  if (view() === 'manufacturer') return { redirect: b ? `#/maker/batteries/${b.id}` : '#/maker/batteries' };
  if (!b) return { redirect: isOwner() ? '#/assets' : '#/stock' };
  const a = b.fittedTo && asset(b.fittedTo);
  if (!isOwner() || !a || !keeps(a)) return { redirect: `#/b/${b.identifier}` };
  return { b, a };
}

function ownerPage({ m }) {
  const k = ownerCtx(m[1]);
  if (k.redirect) return k;
  const { b, a } = k;
  const mo = batteryModel(b);
  const r = latest(b);
  const made = (S().verdicts || []).filter((v) => v.batteryId === b.id && !v.withdrawn);
  const soh = r ? `<div class="big-n">${r.soh}%</div><div class="row wrap gap8">${writer(r.writer)}${grade('checked', BMS)}</div><div class="xs muted">Latest reading · ${proseDate(r.at)}</div>` : '<p class="small muted">No reading yet.</p>';
  const shared = made.map((v) => `<a class="card tight asset-card" href="#/batteries/${b.id}/verdicts/${v.id}"><span class="row sp top gap8"><span class="h4">${esc(verdictLabel(v.rung))}</span>${v.state === 'proven' ? chip('c-ok', 'On record', 'check') : jobPill(v.jobId)}</span><span class="mono xs muted">passport.vin/bv/${esc(v.code)}</span></a>`).join('');
  return { title: mo.short, html: phoneShell({ tab: 'assets', back: `#/assets/${a.id}`, backLabel: a.short }, `
  <div class="col gap8">${atype('battery')}<div class="lbl">Battery passport</div><h1 class="h1">${esc(mo.name)}</h1><div class="mono small muted">${esc(b.identifier)}</div><div class="xs muted">Fitted to your ${esc(a.short)} · issued ${proseDate(b.issuedAt)} by ${esc(writerInfo(b.operator).name)}</div></div>
  <section class="card col gap12" aria-labelledby="soh-h"><h2 class="lbl" id="soh-h">State of health</h2>${soh}
   <p class="xs muted">You can read this because you bought the battery with your ${esc(a.short)} (Art 14(2)). It is never shown to a reader.</p></section>
  ${r ? `<a class="btn p big full" href="#/batteries/${b.id}/share">${ic('link')}Share a verdict</a>` : ''}
  ${shared ? `<section class="col gap8" aria-labelledby="bv-h"><h2 class="lbl" id="bv-h">Verdicts you shared</h2>${shared}</section>` : ''}
  <section class="card col gap4" aria-labelledby="pf-h"><h2 class="lbl" id="pf-h">What everyone sees</h2>${publicFacts(b)}</section>
  <a class="btn g flush as-start" href="#/b/${esc(b.identifier)}">See the public page ${ic('right')}</a>`) };
}

function sharePick({ m }) {
  const k = ownerCtx(m[1]);
  if (k.redirect) return k;
  const { b } = k;
  const r = latest(b);
  if (!r) return { redirect: `#/batteries/${b.id}` };
  const st = S();
  const met = (x) => r.soh > x;
  if (!st.drafts.verdict || st.drafts.verdict.batteryId !== b.id) { st.drafts.verdict = { batteryId: b.id, rung: SOH_RUNGS.find(met) || null }; save(); }
  const d = st.drafts.verdict;
  const ladder = `<div class="ladder" role="radiogroup" aria-labelledby="rung-l">${SOH_RUNGS.map((x, i) => `<button type="button" class="rung" role="radio" aria-checked="${d.rung === x}" aria-disabled="${!met(x)}" tabindex="${d.rung === x || (!d.rung && i === 0) ? 0 : -1}" data-action="bv-rung" data-v="${x}">Above ${x}%${met(x) ? '' : '<span class="sr"> (the reading is below this)</span>'}</button>`).join('')}</div>`;
  const preview = d.rung ? `<div class="card col gap8"><div class="lbl">A reader will see</div><div class="row top gap8">${tick('proven')}<div class="col gap6"><div class="h4">${esc(verdictLabel(d.rung))}</div><div class="row wrap gap8">${writer(r.writer)}${grade('checked', BMS)}</div><div class="xs muted">Recorded ${proseDate(r.at)}</div></div></div></div>` : '';
  const make = d.rung ? '<button type="button" class="btn p big full" data-action="bv-make">Make the link</button>'
    : '<button type="button" class="btn p big full" data-action="blocked" aria-disabled="true" data-msg="Pick a line the reading is above.">Make the link</button>';
  return { title: 'Share a verdict', html: phoneShell({ tab: 'assets', back: `#/batteries/${b.id}`, backLabel: 'Battery passport' }, `
  <div class="col gap8"><h1 class="h1">Share a verdict</h1><p class="small muted">A reader sees a tick against the line you pick, never the number.</p></div>
  <div class="field"><span class="flabel" id="rung-l">State of health</span>${ladder}<span class="xs muted">Fixed lines only, so repeated verdicts can't narrow the number down.</span></div>
  ${preview}${make}`) };
}

function verdictShare({ m }) {
  const k = ownerCtx(m[1]);
  if (k.redirect) return k;
  const { b } = k;
  const v = verdictById(m[2]);
  if (!v || v.batteryId !== b.id) return { redirect: `#/batteries/${b.id}` };
  const link = `passport.vin/bv/${v.code}`;
  const sub = v.withdrawn ? 'This link no longer shows the verdict. The proof behind it stays on record.'
    : v.state === 'proven' ? 'On record.' : 'Being published. You can share the link now; the tick shows once it is on record.';
  return { title: 'Share · battery verdict', html: phoneShell({ tab: 'assets', back: `#/batteries/${b.id}`, backLabel: 'Battery passport' }, `
  <div class="col gap8"><div class="lbl">Battery verdict · ${esc(verdictLabel(v.rung))}</div><h1 class="h1">${v.withdrawn ? 'Link withdrawn' : 'Ready to share'}</h1><p class="small muted">${sub}</p>${!v.withdrawn && v.state !== 'proven' ? `<div>${jobPill(v.jobId)}</div>` : ''}</div>
  ${v.withdrawn ? '' : `<div class="card col gap12 center"><div class="qr">${qr(qrNum(v.code), `QR code for ${link} (demo)`)}</div><div class="mono small">${esc(link)}</div></div>
  <div class="duo"><button type="button" class="btn p big" data-action="copy-link" data-v="#/bv/${esc(v.code)}">${ic('copy')}Copy link</button><button type="button" class="btn s big" data-action="share-link" data-v="#/bv/${esc(v.code)}">${ic('send')}Share…</button></div>
  <a class="btn g flush as-start" href="#/bv/${esc(v.code)}">See exactly what a reader sees ${ic('right')}</a>`}
  <div class="card tight col gap8"><div class="lbl">Shared with</div><div class="small">${v.opens ? `Link opened <b>${plural(v.opens, 'time')}</b> · last ${ago(v.lastOpenedAt)}` : 'Not opened yet'}</div>
   ${v.withdrawn ? '' : `<button type="button" class="btn d as-start" data-action="bv-withdraw" data-v="${v.id}">Withdraw link</button>`}</div>`) };
}

/* ---------- Public: what the QR code opens, and a shared verdict. Point 1 only, never a value. ---------- */
function passportBody(b, v = null) {
  const mo = batteryModel(b);
  const what = v ? 'Battery verdict' : 'Battery passport';
  const verdict = v ? `<ul class="items" aria-label="Verdict"><li class="item">${tick(v.state === 'proven' ? 'proven' : 'pub')}<div><div class="q">${esc(verdictLabel(v.rung))}</div>
    <div class="meta">${writerChip(writerInfo(v.writer))}${grade('checked', BMS)}</div>
    <div class="meta">${src('trade')}<span class="when">Recorded ${proseDate(v.recordedAt)}</span>${v.state === 'proven' ? `<span class="when">Proven ${proseDate(v.provenAt)}</span>` : ps('pub')}</div></div></li></ul>` : '';
  const mrz = `P&lt;VINPASSPORT&lt;&lt;BATTERY&lt;&lt;${esc(b.identifier.replace(/-/g, ''))}${'&lt;'.repeat(5)}`;
  return `<div class="row sp reader-top">${logo('')}<span class="xs muted">${what}</span></div>
  <article class="cert" aria-label="${what}"><div class="wash" aria-hidden="true"></div>
   <div class="chead"><div><div class="lbl">Battery passport · ${esc(BATTERY_KINDS[mo.kind].label)}</div><h1 class="ctitle">${esc(mo.name)}</h1><div class="mono small vin">${esc(b.identifier)}</div></div>${issuerMark()}</div>
   <div class="cmeta"><div class="row sp"><span class="small">Placed on the market by</span>${writerChip(writerInfo(b.operator))}</div>
    ${v ? `<div class="row sp"><span class="small">Shared by</span>${writerChip(writerInfo(v.madeBy))}</div>` : ''}
    <div class="row sp"><span class="small">Issued</span>${b.state === 'issuing' ? ps('sub') : `<span class="small mono">${dataDate(b.issuedAt)}</span>`}</div></div>
   ${verdict}
   <div class="cmeta"><div class="lbl">What everyone sees</div>${publicFacts(b)}${docRows(DOCS.everyone)}</div>
   <div class="cfoot"><span class="stamp seal">Battery passport</span><span class="xs muted ta-r">Rules<br><b class="txt-ink">Regulation (EU) 2023/1542</b></span></div>
   <div class="mrz" aria-hidden="true">${mrz}</div></article>
  ${v ? '<p class="xs muted">A tick means the state of health on record was proven above the line shown, without showing the number. The grade says it was checked against the battery\'s own management system.</p>' : ''}
  <section class="card col gap8" aria-labelledby="more-h"><h2 class="h4" id="more-h">Who sees more</h2>
   <p class="small">Repairers, remanufacturers, second-life operators and recyclers see how it is built and taken apart, its state of health, status, charge cycles and negative events, once their access is checked.</p>
   <p class="small">Notified bodies, market surveillance authorities and the Commission see how it is built and taken apart, and the test reports.</p>
   <p class="small">Whoever bought the battery reads its state of health${v ? ', and the owner chose to show the verdict above' : ''}.</p>
   <p class="xs muted">Free to read, no account needed.</p></section>`;
}

const notThere = (title, text) => ({ title, html: publicShell(`<div class="row sp reader-top">${logo('')}<span class="xs muted">Battery passport</span></div><div class="card col gap12"><h1 class="h2">${esc(title)}</h1><p class="small muted">${esc(text)}</p></div>`) });

function publicPage({ m }) {
  const b = byIdentifier(m[1]);
  if (!b) return notThere('No battery passport here', 'Check the identifier printed beside the QR code on the battery.');
  return { title: `Battery passport · ${batteryModel(b).short}`, html: publicShell(passportBody(b)) };
}

function verdictPage({ m, path, ui }) {
  const v = verdictByCode(m[1]);
  const b = v && bat(v.batteryId);
  if (!v || !b) return notThere('No verdict at this link', 'Check the link with the person who sent it. Verdict links look like passport.vin/bv/7QK4-M2XD.');
  if (v.withdrawn) return notThere('This link was withdrawn', 'The owner stopped this link showing the verdict. Nothing proven was erased; ask them for a new link.');
  if (ui.lastPath !== path) { v.opens = (v.opens || 0) + 1; v.lastOpenedAt = Date.now(); save(); }
  return { title: 'Battery verdict', html: publicShell(passportBody(b, v)) };
}

export const routes = [
  [/^\/maker\/batteries$/, list],
  [/^\/maker\/batteries\/new$/, issueForm],
  [/^\/maker\/batteries\/([\w-]+)$/, detail],
  [/^\/batteries\/([\w-]+)$/, ownerPage],
  [/^\/batteries\/([\w-]+)\/share$/, sharePick],
  [/^\/batteries\/([\w-]+)\/verdicts\/([\w-]+)$/, verdictShare],
  [/^\/b\/([\w-]+)$/, publicPage],
  [/^\/bv\/([\w-]+)$/, verdictPage]
];

export const fields = {
  bpVin: (el) => { const d = draft(); d.vin = el.value; d.error = null; save(); }
};

export const actions = {
  'bp-model': (el, ev, c) => { const d = draft(); d.model = el.dataset.v; d.error = null; save(); c.rerender(); },
  'bp-issue': (el, ev, c) => {
    const st = S();
    const d = draft();
    const mo = modelFor(d);
    let vin = null, fitted = null;
    if (mo.kind === 'ev') {
      vin = String(d.vin || '').replace(/\s+/g, '').toUpperCase();
      const codes = (biz(MAKER).makerCodes || []).map(([k]) => k);
      const taken = all().find((x) => x.fittedVin === vin);
      const err = !/^[A-HJ-NPR-Z0-9]{17}$/.test(vin) ? 'A VIN has 17 letters and digits, without I, O or Q.'
        : !codes.includes(vin.slice(0, 3)) ? `Maker code ${vin.slice(0, 3)} is not yours.`
          : taken ? `This VIN is already linked to battery passport ${taken.identifier}.` : null;
      if (err) { d.error = err; save(); c.rerender(); c.announce(err); return; }
      fitted = st.assets.find((a) => a.identifier === vin) || null;
    }
    const b = { id: rid('bp'), model: mo.id, identifier: nextIdentifier(mo), operator: MAKER, issuedAt: Date.now(), issuedBy: meId(), fittedVin: vin, fittedTo: fitted ? fitted.id : null, status: 'original', state: 'issuing', readings: [] };
    st.batteries = st.batteries || [];
    st.batteries.unshift(b);
    /* Slot 29: the vehicle's passport gets the link, never the state of health. */
    if (fitted && !fitted.batteryPassportId) fitted.batteryPassportId = b.id;
    const job = start({ kind: 'register', label: `${mo.short} · battery passport`, sub: b.identifier, device: 'connector', onDone: { t: 'battery', id: b.id } });
    b.jobId = job.id;
    logAction('Issued a battery passport', { label: b.identifier, kind: 'battery', jobId: job.id });
    st.drafts.battery = null;
    save();
    c.go(`#/maker/batteries/${b.id}`);
    c.announce(`Battery passport ${b.identifier} is being created.`);
  },
  'bv-rung': (el, ev, c) => {
    const d = S().drafts.verdict;
    const b = d && bat(d.batteryId);
    const r = b && latest(b);
    const x = Number(el.dataset.v);
    if (!r || !(r.soh > x)) { c.toast('The reading on record is below this line, so it can\'t be proven.'); return; }
    d.rung = x;
    save(); c.rerender(); c.announce(verdictLabel(x));
  },
  'bv-make': (el, ev, c) => {
    const st = S();
    const d = st.drafts.verdict;
    const b = d && bat(d.batteryId);
    const r = b && latest(b);
    if (!r || !d.rung || !(r.soh > d.rung)) { c.toast('Pick a line the reading is above.'); return; }
    const used = new Set((st.verdicts || []).map((x) => x.code));
    let k;
    do k = newCode(); while (used.has(k));
    const v = { id: rid('bv'), code: k, batteryId: b.id, rung: d.rung, madeBy: meId(), madeAt: Date.now(), writer: r.writer, recordedAt: r.at, state: 'pub', provenAt: null, opens: 0, lastOpenedAt: null, withdrawn: false };
    st.verdicts = st.verdicts || [];
    st.verdicts.push(v);
    const a = asset(b.fittedTo);
    const job = start({ kind: 'claim', label: `${batteryModel(b).short} · ${verdictLabel(v.rung).toLowerCase()}`, sub: 'Battery verdict', assetId: a ? a.id : null, device: 'phone', onDone: { t: 'verdict', id: v.id } });
    v.jobId = job.id;
    st.drafts.verdict = null;
    save();
    c.go(`#/batteries/${b.id}/verdicts/${v.id}`);
  },
  'bv-withdraw': (el, ev, c) => c.modal({
    title: 'Withdraw this link?',
    body: '<p>The link stops showing the verdict. The proof behind it stays on record.</p>',
    buttons: [{ label: 'Keep it', action: 'modal-close' }, { label: 'Withdraw link', cls: 'd', action: 'bv-withdraw-yes', v: el.dataset.v }]
  }),
  'bv-withdraw-yes': (el, ev, c) => {
    const v = verdictById(el.dataset.v);
    if (v) { v.withdrawn = true; save(); }
    c.closeModal();
    c.toast('Link withdrawn.');
  }
};
