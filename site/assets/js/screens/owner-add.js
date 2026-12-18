/* O2 Add an asset (owner, phone): the same seven steps as the trade intake, signed by the owner.
   The demo starts with two typing mistakes, a VIN with an O and a meter reading with a wrong digit, so the checks show. */
import { esc, ic, nf, parseNum, clock, dataDate, proseDate, rid, code as newCode } from '../lib.js';
import { S, save, asset, logAction } from '../store.js';
import { OWNER_STAR, genericStates, LAST_READING_JUMP } from '../data.js';
import { DECISIONS } from '../decisions.js';
import { start, warmProver } from '../jobs.js';
import { phoneShell } from '../shells.js';
import { chip, grade, jobPill, stepsM, odoPhoto, platePhoto, vinPhoto, ps, km, atype } from '../parts.js';
import { vinCheck } from './intake.js';

const WIZ = ['Identify', 'Show possession', 'Details', 'Cross-check', 'Review', 'Sign-off', 'Create'];
const TYPES = [['car', 'Car and van'], ['bike', 'Motorcycle'], ['motorhome', 'Motorhome'], ['boat', 'Boat']];
const X = OWNER_STAR;
const LAST = X.lastReading;
const PLATE = 'DEMO 105';

function newDraft() {
  return { type: 'car', vin: X.typo, matches: false, code: '9HXE', shots: {}, meterShot: false, doc: null, meter: String(X.typoKm), again: '', photoOk: false,
    confirmed: null, sheet: false, signer: 'owner', truthful: false };
}
const draft = () => { const st = S(); if (!st.drafts.ownerAdd) st.drafts.ownerAdd = newDraft(); return st.drafts.ownerAdd; };

function vinMsg(v) {
  const s = String(v || '').toUpperCase();
  const bad = s.match(/[IOQ]/);
  if (bad) {
    const hint = bad[0] === 'O' || bad[0] === 'Q' ? ' Did you mean 0?' : ' Did you mean 1?';
    return { ok: false, err: `${s.length === 17 ? '' : `${s.length} of 17 characters, and `}"${bad[0]}" can't appear in a VIN.${hint}` };
  }
  return vinCheck(s);
}
function meterCheck(raw) {
  const n = parseNum(raw);
  if (n === null) return { ok: false, cls: 'err', msg: 'Type the reading from the meter.' };
  if (n < LAST.km) return { ok: false, cls: 'err', msg: `Lower than the last reading on record (${km(LAST.km)}). A reading can't go down.` };
  if (n - LAST.km > LAST_READING_JUMP) return { ok: true, jump: true, cls: 'warn', msg: `${km(n - LAST.km)} above the last reading on record. You type it again at the review.` };
  return { ok: true, cls: 'ok', msg: `It can never go below the last reading on record (${km(LAST.km)}).` };
}
const owned = (vin) => S().assets.find((a) => a.identifier === vin && a.keeperId === 'p-jordan');

function blockFor(step, d) {
  if (step === 1) {
    if (d.type !== 'car') return 'Only the Car and van profile is in the demo.';
    const v = vinMsg(d.vin);
    if (!v.ok) return v.err ? 'Fix the VIN above first.' : 'Finish the VIN first.';
    if (owned(d.vin)) return 'You already have a passport for this VIN.';
    if (d.vin !== X.identifier) return `The demo decodes one VIN only: ${X.identifier}.`;
    if (!d.matches) return 'Tick "This matches my vehicle" first.';
    if (!d.shots.plate || !d.shots.vin) return 'Take both photos: the plate, then the stamped number.';
    return null;
  }
  if (step === 2) {
    if (!d.shots.meter) return 'Take the meter photo and choose Use.';
    if (!d.doc) return 'Add the ownership document.';
    return null;
  }
  if (step === 3) return meterCheck(d.meter).ok ? null : 'Fix the reading above first.';
  if (step === 5) {
    if (meterCheck(d.meter).jump && d.confirmed !== parseNum(d.meter)) return 'Type the reading again to confirm the jump.';
    if (!d.photoOk) return 'Tick "The number matches the photo" to save.';
    return null;
  }
  if (step === 6) return d.truthful ? null : 'Tick the statement to sign off.';
  return null;
}
const firstBlocked = (d, upTo) => { for (let k = 1; k < upTo; k += 1) if (k !== 4 && blockFor(k, d)) return k; return null; };

function foot(step, d, label = 'Continue', action = '') {
  const block = blockFor(step, d);
  if (block) return `<p class="small muted" id="why">${esc(block)}</p><button type="button" class="btn p big full" data-action="blocked" aria-disabled="true" aria-describedby="why" data-msg="${esc(block)}">${esc(label)}${label === 'Continue' ? ic('right') : ''}</button>`;
  if (action) return `<button type="button" class="btn p big full" data-action="${action}">${esc(label)}${label === 'Continue' ? ic('right') : ''}</button>`;
  return `<a class="btn p big full" href="#/assets/new/${step + 1}">${esc(label)}${ic('right')}</a>`;
}
const shellFor = (step, body, overlay = '') => phoneShell({ tabs: false, back: step > 1 && step < 7 ? `#/assets/new/${step - 1}` : '#/assets', backLabel: step > 1 && step < 7 ? WIZ[step - 2] : 'My assets', overlay }, `${stepsM(WIZ, step)}${body}`);

function camera(d, target) {
  const pic = target === 'plate' ? platePhoto(d.code, PLATE) : target === 'vin' ? vinPhoto(d.code, X.identifier) : odoPhoto(nf(X.photoKm), d.code);
  const hint = { plate: 'Plate inside the frame', vin: 'Stamped number inside the frame', meter: 'Meter and code in the frame' }[target];
  return `<div class="cam" role="img" aria-label="Camera view (demo picture)">${pic}<div class="guide ${target === 'plate' ? 'plate' : ''}"></div><div class="code">CODE ${esc(d.code)}</div><div class="hint">${hint}</div></div>
   <div class="cam-row"><span class="xs muted">Camera only</span><button type="button" class="shutter" data-action="oa-shutter" data-v="${target}"><i></i><span class="sr">Take the photo</span></button><span></span></div>`;
}

function step1(d) {
  const v = vinMsg(d.vin);
  const known = v.ok && d.vin === X.identifier && !owned(d.vin);
  const partial = /^WVWZZZAW/.test(d.vin);
  const cls = v.err || owned(d.vin) ? 'err' : v.ok ? 'ok' : '';
  const decoded = known ? `<div class="small">Volkswagen · Polo 1.0 TSI · 2018</div><label class="check small"><input type="checkbox" data-action="oa-tick" data-v="matches" ${d.matches ? 'checked' : ''}><span class="box">${ic('check')}</span>This matches my vehicle</label>`
    : `<div class="small ${partial ? '' : 'muted'}">${partial ? 'Volkswagen · Polo' : 'Shown as you type'}</div>${v.ok && !owned(d.vin) ? `<p class="xs muted">The demo decodes one VIN only. Try ${X.identifier}.</p>` : ''}`;
  const target = !d.shots.plate ? 'plate' : !d.shots.vin ? 'vin' : null;
  const photos = target ? camera(d, target) : `<div class="grid2 g10">${platePhoto(d.code, PLATE)}${vinPhoto(d.code, X.identifier)}</div><button type="button" class="btn g flush as-start" data-action="oa-retake" data-v="ids">${ic('refresh')}Retake both</button>`;
  return `<p class="xs muted">This demo starts with two typing mistakes, so you can see the checks catch them.</p>
  <div class="field"><span class="flabel" id="otype-l">Type</span><div class="ladder" role="radiogroup" aria-labelledby="otype-l">${TYPES.map(([id, l]) => `<button type="button" class="rung" role="radio" aria-checked="${d.type === id}" tabindex="${d.type === id ? 0 : -1}" data-action="oa-type" data-v="${id}">${l}</button>`).join('')}</div>
   ${d.type !== 'car' ? '<span class="help">Only the Car and van profile is in the demo.</span>' : ''}</div>
  <div class="field"><label for="oa-vin">VIN</label><div class="input mono s16 ${cls}"><input id="oa-vin" data-field="oaVin" value="${esc(d.vin)}" maxlength="20" autocomplete="off" spellcheck="false" autocapitalize="characters" aria-describedby="oa-vin-help" aria-invalid="${cls === 'err'}">${v.ok ? chip('c-ok', '17 of 17', 'check') : ''}</div>
   <span class="help ${cls}" id="oa-vin-help">${esc(owned(d.vin) ? 'You already have a passport for this VIN.' : v.err || v.msg)}</span></div>
  <div class="well col gap8"><div class="lbl">Decoded so far</div>${decoded}</div>
  <div class="col gap8"><div class="flabel">Photos, in the app</div><p class="small muted">${target ? `Photograph the ${target === 'plate' ? 'number plate' : 'stamped number'} with this code in view. Gallery photos can't be used.` : 'Both photos taken.'}</p></div>
  ${photos}<div class="row gap8 wrap">${d.shots.plate ? chip('c-ok', 'Plate', 'check') : chip('c-neutral', 'Plate')}${d.shots.vin ? chip('c-ok', 'Stamped number', 'check') : chip('c-neutral', 'Stamped number')}</div>
  ${foot(1, d)}`;
}

function step2(d) {
  let cam;
  if (!d.meterShot) cam = camera(d, 'meter');
  else cam = `${odoPhoto(nf(X.photoKm), d.code)}${d.shots.meter ? `<div class="row gap8">${chip('c-ok', 'Meter photo used', 'check')}<button type="button" class="btn g" data-action="oa-retake" data-v="meter">${ic('refresh')}Retake</button></div>`
    : `<div class="duo"><button type="button" class="btn s" data-action="oa-retake" data-v="meter">${ic('refresh')}Retake</button><button type="button" class="btn s" data-action="oa-use">${ic('check')}Use</button></div>`}`;
  const doc = d.doc ? `<div class="card tight row sp"><div class="row gap8">${ic('doc')}<span class="small">Registration document · 1 page</span></div>${chip('c-ok', 'Added', 'check')}</div>`
    : `<div class="card tight row sp"><div class="row gap8">${ic('doc')}<span class="small">Ownership document</span></div><button type="button" class="btn s xs" data-action="oa-doc">${ic('camera')}Add</button></div>`;
  return `<p class="small muted">Take these in the app, with the code in view. Gallery photos can't be used.</p>${cam}${doc}
  <div class="note small">${ic('info')}<span>Photos are evidence, not proof. They are kept, never marked verified.</span></div>${foot(2, d)}`;
}

function step3(d) {
  const m = meterCheck(d.meter);
  const n = parseNum(d.meter);
  const rows = [['Keepers', '2', 'Registration document'], ['Last service', dataDate(X.lastService), 'Invoice · Kestrel Lane Autoworks'], ['Accidents', 'None', 'Your statement']];
  return `<div class="field"><label for="oa-meter">Odometer</label><div class="input mono big ${m.cls}"><input id="oa-meter" data-field="oaMeter" data-digits inputmode="numeric" autocomplete="off" value="${n === null ? '' : nf(n)}" aria-describedby="oa-meter-help" aria-invalid="${m.cls === 'err'}"><span class="unit">km</span></div>
   <span class="help ${m.cls}" id="oa-meter-help">${esc(m.msg)}</span><span class="xs muted">From the meter photo, taken at ${clock(d.shots.meter)}.</span></div>
  ${rows.map(([k, v, e]) => `<div class="card tight row sp"><div><div class="h4">${k}</div><div class="xs muted">${ic('file')} ${e}</div></div><span class="mono">${v}</span></div>`).join('')}
  <button type="button" class="btn g flush as-start" data-action="not-yet" data-msg="Adding more details comes in a later step of the demo.">${ic('plus')}Add a detail</button>${foot(3, d)}`;
}

function step4(d) {
  const xs = [['Odometer', `Above the last inspection (${km(LAST.km)})`, 'checked', 'against: inspection history'], ['Theft', 'Not on the stolen register', 'checked', 'against: police register (demo)'], ['Keepers', 'From your document', 'declared', ''], ['Accidents', 'No source to check against', 'declared', '']];
  return `${xs.map(([k, r, g, t]) => `<div class="card tight col gap8"><div class="row sp"><b>${k}</b>${g === 'checked' ? chip('c-ok', 'Matches', 'check') : chip('c-np', 'Not checked')}</div><div class="small">${esc(r)}</div><div>${grade(g, t)}</div></div>`).join('')}
  <p class="xs muted">Declared isn't an error. Invite your workshop to lift a detail to Inspected.</p>${foot(4, d)}`;
}

function step5(d) {
  const n = parseNum(d.meter);
  const m = meterCheck(d.meter);
  const jump = m.jump && d.confirmed !== n;
  const body = `<div class="card accent col gap12"><div class="row sp wrap"><span class="lbl">Check it against the photo</span>${chip('c-np', 'Can\'t be lowered once saved', 'lock')}</div>${odoPhoto(nf(X.photoKm), d.code)}
   <div class="row sp wrap gap8"><div><div class="xs muted">You typed</div><div class="typed">${nf(n)} <span class="u">km</span></div></div></div>
   <div class="small ${jump ? 'txt-np' : 'muted'}">${jump ? `${ic('alert')} ` : ''}+${nf(n - LAST.km)} km since the last reading on record (${km(LAST.km)}, ${proseDate(LAST.at)}).${jump ? ' That\'s a big jump.' : ''}</div>
   <label class="check"><input type="checkbox" data-action="oa-tick" data-v="photoOk" ${d.photoOk ? 'checked' : ''}><span class="box">${ic('check')}</span><span class="small"><b>The number matches the photo.</b> A reading can never be lowered after it is saved.</span></label></div>
  <div class="card tight col gap8"><div class="lbl">Also recorded</div><div class="small">Keepers 2 · last service ${proseDate(X.lastService)} · accidents: none (your statement)</div></div>`;
  const tickFirst = 'Tick "The number matches the photo" to save.';
  const save = !jump ? foot(5, d, 'Save these details')
    : d.photoOk ? '<button type="button" class="btn p big full" data-action="oa-sheet">Save these details</button>'
      : `<p class="small muted" id="why">${esc(tickFirst)}</p><button type="button" class="btn p big full" data-action="blocked" aria-disabled="true" aria-describedby="why" data-msg="${esc(tickFirst)}">Save these details</button>`;
  return `${body}${save}`;
}

function sheet(d) {
  const first = parseNum(d.meter);
  const again = parseNum(d.again);
  const differs = again !== null && again !== first;
  const same = again !== null && again === first;
  const acts = differs ? `<div class="duo stack-s"><button type="button" class="btn p big" data-action="oa-use-value" data-v="${again}">Use ${nf(again)}</button><button type="button" class="btn s big" data-action="oa-use-value" data-v="${first}">Use ${nf(first)}</button></div>`
    : same ? `<button type="button" class="btn p big full" data-action="oa-use-value" data-v="${first}">Continue with ${nf(first)}</button>`
      : '<button type="button" class="btn p big full" data-action="blocked" aria-disabled="true" data-msg="Type the reading again first.">Continue</button>';
  return `<div class="scrim" data-action="oa-sheet-close"></div><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-h" data-trap><div class="grab" aria-hidden="true"></div>
   <div>${chip('c-np', 'Big jump', 'alert')}</div><h2 class="h2" id="sheet-h">Type the reading again</h2>
   <p class="small">That's <b>+${nf(first - LAST.km)} km</b> since the last reading on record (${km(LAST.km)}). Look at the photo once more: once saved, a reading can never be lowered.</p>
   <div class="field"><label for="oa-again">Odometer, again</label><div class="input mono big ${differs ? 'err' : same ? 'ok' : ''}"><input id="oa-again" data-field="oaAgain" data-digits data-autofocus inputmode="numeric" autocomplete="off" value="${again === null ? '' : nf(again)}" aria-describedby="oa-again-help"><span class="unit">km</span></div>
    <span class="help ${differs ? 'err' : same ? 'ok' : ''}" id="oa-again-help">${differs ? `Doesn't match what you typed before (${nf(first)}). Which is right?` : same ? 'Both entries match.' : 'Type it from the photo, without looking at the first entry.'}</span></div>
   ${acts}<button type="button" class="btn g" data-action="oa-sheet-close">Back to review</button></div>`;
}

function step6(d) {
  const opt = (id, title, sub) => `<button type="button" class="opt ac" role="radio" aria-checked="${d.signer === id}" tabindex="${d.signer === id ? 0 : -1}" data-action="oa-signer" data-v="${id}"><span class="radio ${d.signer === id ? 'on' : ''}" aria-hidden="true"></span><span class="grow"><span class="h4 d-block">${title}</span><span class="small muted">${sub}</span></span></button>`;
  return `<div class="col gap8" role="radiogroup" aria-label="Who signs">${opt('owner', 'Jordan Vale', 'Owner statement · grade Declared, or Checked where a source backs it')}${opt('workshop', 'Ask my workshop to sign', 'Kestrel Lane Autoworks records it under their name · Inspected')}</div>
  ${d.signer === 'workshop' ? '<p class="xs muted">The passport is made now. The record waits until Kestrel Lane Autoworks accepts your invitation and signs it.</p>' : ''}
  <label class="check small"><input type="checkbox" data-action="oa-tick" data-v="truthful" ${d.truthful ? 'checked' : ''}><span class="box">${ic('check')}</span>The details and photos are true, and the reading can't be lowered later.</label>
  ${foot(6, d, 'Create', 'oa-create')}`;
}

function step7(a) {
  const st = S();
  const r = st.records.find((x) => x.assetId === a.id && x.kind === 'intake');
  const job = r && st.jobs.find((j) => j.onDone && j.onDone.id === r.id);
  const recPill = r.state === 'awaiting' ? chip('c-np', 'Waiting for Kestrel Lane Autoworks') : job ? jobPill(job.id) : ps('ok');
  const passport = a.passportJob ? jobPill(a.passportJob) : ps('ok');
  return `<div class="card doc col gap16"><div class="row gap8">${atype(a.type)}<span class="grow"><span class="h4 d-block">${esc(a.name)}</span><span class="mono xs muted">${esc(a.identifier)}</span></span></div>
   <div class="row sp wrap gap8"><span class="small">Passport</span>${passport}</div><div class="row sp wrap gap8"><span class="small">Your record</span>${recPill}</div></div>
  <div class="note small">${ic('info')}<span>You can close the app. It carries on and lets you know when it's on record. On a phone this takes about a minute.</span></div>
  <a class="btn p big full" href="#/assets/${a.id}">Open the asset</a><a class="btn s big full" href="#/assets">Back to my assets</a>`;
}

function route({ m }) {
  const step = Number(m[1]);
  const st = S();
  if (st.viewAs !== 'owner') return { redirect: '#/stock' };
  if (DECISIONS.ownersRegister === 'off') {
    return { title: 'Add an asset', html: phoneShell({ tabs: false, back: '#/assets', backLabel: 'My assets' }, `<h1 class="h1">Ask a business to add it</h1><p class="muted">A dealer, workshop or surveyor adds the asset and records what they inspect. You keep it in your account and share certificates.</p><a class="btn s" href="#/assets">Back to my assets</a>`) };
  }
  if (step === 7) {
    const a = asset(st.lastOwnerAdd || '');
    if (!a) return { redirect: '#/assets/new/1' };
    return { title: 'Add an asset · Create', html: shellFor(7, step7(a)) };
  }
  const d = draft();
  const back = firstBlocked(d, step);
  if (back) return { redirect: `#/assets/new/${back}` };
  const body = [null, step1, step2, step3, step4, step5, step6][step](d);
  return { title: `Add an asset · ${WIZ[step - 1]}`, html: shellFor(step, body, step === 5 && d.sheet ? sheet(d) : ''), after: () => warmProver('phone') };
}

function create(c) {
  const st = S();
  const d = draft();
  if ([1, 2, 3, 5, 6].some((k) => blockFor(k, d))) { c.toast('Finish the earlier steps first.'); return; }
  const now = Date.now();
  const meter = parseNum(d.meter);
  const workshop = d.signer === 'workshop';
  const usedCodes = new Set(st.assets.flatMap((x) => (x.writers || []).map((w) => w.code)).filter(Boolean));
  let inviteCode; do inviteCode = newCode(); while (usedCodes.has(inviteCode));
  const a = {
    id: X.id, type: 'car', name: X.name, short: X.short, colour: X.colour, identifier: X.identifier, plate: PLATE, profile: X.profile, standard: X.standard, engineCc: X.engineCc,
    keeperId: 'p-jordan', createdBy: 'p-jordan', createdAt: now, meterKm: meter, photoCode: d.code,
    defaultSource: { writer: 'p-jordan', grade: 'declared', source: 'owner', at: now },
    sources: { neverStolen: { writer: 'police-register', grade: 'checked', source: 'official', at: now }, noOdometerAnomaly: { writer: 'inspection-history', grade: 'checked', source: 'official', at: LAST.at } },
    writers: [{ writerId: 'p-jordan', role: 'Keeper', since: now, status: 'active' }, ...(workshop ? [{ writerId: 'biz-kestrel', role: 'Workshop', since: now, status: 'invited', code: inviteCode, may: ['Readings', 'Services', 'Inspections'] }] : [])],
    passport: 'created'
  };
  a.items = genericStates(a);
  st.assets.push(a);
  const recId = rid('r');
  st.records.push({ id: recId, assetId: a.id, kind: 'intake', at: now, writer: workshop ? 'biz-kestrel' : 'p-jordan', by: workshop ? null : 'p-jordan', grade: workshop ? 'inspected' : 'declared', source: workshop ? 'trade' : 'owner',
    values: { odometerKm: meter, keepers: 2 }, state: workshop ? 'awaiting' : 'sealing', title: 'Added by owner' });
  st.records.push({ id: rid('r'), assetId: a.id, kind: 'cross-check', at: now - 30000, writer: 'p-jordan', by: 'p-jordan', grade: 'checked', source: 'owner', values: {}, state: 'on-record', checks: ['against: inspection history', 'against: police register (demo)'] });
  st.records.push({ id: rid('r'), assetId: a.id, kind: 'inspection', at: LAST.at, writer: 'official-inspection', by: null, grade: 'checked', source: 'official', values: { odometerKm: LAST.km, result: 'passed' }, state: 'on-record', note: 'against: inspection history' });
  st.evidence.push(
    { id: rid('e'), assetId: a.id, kind: 'photo', label: 'Number plate', code: d.code, takenAt: d.shots.plate },
    { id: rid('e'), assetId: a.id, kind: 'photo', label: 'Stamped number', code: d.code, takenAt: d.shots.vin },
    { id: rid('e'), assetId: a.id, kind: 'photo', label: 'Meter', code: d.code, takenAt: d.shots.meter },
    { id: rid('e'), assetId: a.id, kind: 'document', label: 'Registration document', takenAt: d.doc });
  if (!workshop) start({ kind: 'record', label: `${a.short} · added by owner`, sub: 'Recorded by Jordan Vale', assetId: a.id, device: 'phone', onDone: { t: 'record', id: recId, unlock: { odometerReadRecently: 'ready' } } });
  if (DECISIONS.passportCreation === 'registrar') {
    a.passport = 'submitted';
    a.passportJob = start({ kind: 'passport', label: `${a.short} · passport`, sub: 'Created after a review', assetId: a.id, device: 'phone', onDone: { t: 'asset', id: a.id } }).id;
  }
  logAction('Added an asset', { assetId: a.id, kind: 'intake' });
  st.drafts.ownerAdd = null;
  st.lastOwnerAdd = a.id;
  save();
  c.go('#/assets/new/7');
}

export const routes = [[/^\/assets\/new\/([1-7])$/, route]];

function digitsBefore(el) { return (el.value.slice(0, el.selectionStart || 0).match(/[0-9]/g) || []).length; }
const touch = (c) => { save(); c.rerender(); };

export const fields = {
  oaVin: (el, ev, c) => {
    const d = draft();
    const pos = el.selectionStart;
    d.vin = el.value.toUpperCase().replace(/\s+/g, '');
    el.value = d.vin;
    try { el.setSelectionRange(pos, pos); } catch { /* ignore */ }
    if (d.vin !== X.identifier) d.matches = false;
    touch(c);
  },
  oaMeter: (el, ev, c) => { const d = draft(); c.ui.caretDigits = digitsBefore(el); d.meter = el.value.replace(/[^0-9]/g, ''); d.photoOk = false; d.confirmed = null; touch(c); },
  oaAgain: (el, ev, c) => { const d = draft(); c.ui.caretDigits = digitsBefore(el); d.again = el.value.replace(/[^0-9]/g, ''); touch(c); }
};

export const actions = {
  'oa-type': (el, ev, c) => { draft().type = el.dataset.v; touch(c); },
  'oa-tick': (el, ev, c) => { draft()[el.dataset.v] = el.checked; touch(c); },
  'oa-shutter': (el, ev, c) => {
    const d = draft();
    if (el.dataset.v === 'meter') { d.meterShot = true; c.announce('Meter photo taken. Use it or retake it.'); }
    else { d.shots[el.dataset.v] = Date.now(); c.announce(el.dataset.v === 'plate' ? 'Plate photo taken. Now the stamped number.' : 'Stamped number taken.'); }
    touch(c);
  },
  'oa-retake': (el, ev, c) => {
    const d = draft();
    if (el.dataset.v === 'meter') { d.meterShot = false; delete d.shots.meter; } else { delete d.shots.plate; delete d.shots.vin; }
    touch(c);
  },
  'oa-use': (el, ev, c) => { draft().shots.meter = Date.now(); touch(c); },
  'oa-doc': (el, ev, c) => { draft().doc = Date.now(); touch(c); c.announce('Ownership document added.'); },
  'oa-sheet': (el, ev, c) => { const d = draft(); d.sheet = true; d.again = ''; touch(c); },
  'oa-sheet-close': (el, ev, c) => { draft().sheet = false; touch(c); const b = document.querySelector('[data-action="oa-sheet"]'); if (b) b.focus(); },
  'oa-use-value': (el, ev, c) => {
    const d = draft();
    const v = Number(el.dataset.v);
    d.meter = String(v);
    d.confirmed = v;
    d.photoOk = true;
    d.sheet = false;
    d.again = '';
    save();
    c.go('#/assets/new/6');
  },
  'oa-signer': (el, ev, c) => { draft().signer = el.dataset.v; touch(c); },
  'oa-create': (el, ev, c) => create(c)
};
