/* T2 Stock intake: seven steps at the desk, photos on a phone at the vehicle. Nothing is written until step 7. */
import { esc, ic, nf, parseNum, clock, rid, dataDate, code } from '../lib.js';
import { S, save, asset, logAction } from '../store.js';
import { STAR, STAR_STATES, starSources, LADDERS, LAST_READING_JUMP } from '../data.js';
import { DECISIONS } from '../decisions.js';
import { start, warmProver } from '../jobs.js';
import { desktopShell, phoneShell } from '../shells.js';
import { chip, grade, writer, jobPill, stepsD, stepsM, atype, odoPhoto, platePhoto, vinPhoto, docPhoto, qr, km, ps } from '../parts.js';

const WIZ = ['Identify', 'Show possession', 'Details', 'Cross-check', 'Review', 'Sign-off', 'Create'];
const LAST = STAR.lastReading;
const TYPES = [['car', 'Car and van'], ['bike', 'Motorcycle and quad'], ['motorhome', 'Motorhome'], ['caravan', 'Caravan and trailer'], ['boat', 'Boat and watercraft']];

function newDraft() {
  const taken = !!asset(STAR.id);
  return {
    id: rid('d'), type: 'car', vin: taken ? '' : STAR.identifier, matches: !taken, code: taken ? code(4, 1).slice(0, 4) : '4KQ7',
    shots: {}, phoneTarget: 'plate', meterShot: false, sentAt: null,
    meter: taken ? '' : String(STAR.photoKm), meterAgain: '', photoOk: false, inPerson: false, cantLower: false, savedAt: Date.now()
  };
}
const draft = () => S().drafts.intake;
const touch = (d) => { d.savedAt = Date.now(); save(); };

export function vinCheck(v) {
  const s = String(v || '').toUpperCase();
  const bad = s.match(/[IOQ]/);
  if (bad) return { ok: false, err: `"${bad[0]}" can't appear in a VIN. A VIN has no I, O or Q.` };
  if (/[^A-Z0-9]/.test(s)) return { ok: false, err: 'A VIN has letters and numbers only.' };
  if (!s.length) return { ok: false, msg: 'Type the 17 characters from the vehicle.' };
  if (s.length < 17) return { ok: false, msg: `${s.length} of 17 · keep going` };
  if (s.length > 17) return { ok: false, err: `${s.length} characters. A VIN has 17.` };
  return { ok: true, msg: 'Format checked: 17 characters, no I, O or Q.' };
}
export function meterCheck(raw) {
  const n = parseNum(raw);
  if (n === null) return { ok: false, cls: 'err', msg: 'Type the reading from the meter.' };
  if (n < LAST.km) return { ok: false, cls: 'err', msg: `Lower than the last reading (${km(LAST.km)}). A reading can't go down.` };
  if (n - LAST.km > LAST_READING_JUMP) return { ok: true, jump: true, cls: '', msg: `More than ${nf(LAST_READING_JUMP)} km above the last reading. You type it twice at the review.` };
  return { ok: true, cls: 'ok', msg: `It can never go below the last reading on record (${km(LAST.km)}).` };
}
const rungFor = (n) => LADDERS.mileageUnder.rungs.find((r) => n <= r) || null;

/* What still stands in the way of each step, in plain words. Null means "go on". */
function blockFor(step, d) {
  const v = vinCheck(d.vin);
  if (step === 1) {
    if (d.type !== 'car') return 'Only the Car and van profile is in the demo.';
    if (!v.ok) return v.err || 'Finish the VIN first.';
    if (asset(STAR.id) && d.vin === STAR.identifier) return 'This VIN already has a passport in your stock.';
    if (d.vin !== STAR.identifier) return `The demo decodes one VIN only: ${STAR.identifier}.`;
    if (!d.matches) return 'Tick "This matches the vehicle in front of me" first.';
    return null;
  }
  if (step === 2) return d.sentAt ? null : 'The photos haven\'t arrived from the phone yet.';
  if (step === 3) { const m = meterCheck(d.meter); return m.ok ? null : m.msg; }
  if (step === 5) {
    if (!d.photoOk) return 'Tick "The number matches the photo" to continue.';
    if (meterCheck(d.meter).jump && parseNum(d.meterAgain) !== parseNum(d.meter)) return 'Type the reading a second time. The two must match.';
    return null;
  }
  if (step === 6) return d.inPerson && d.cantLower ? null : 'Tick both statements to sign off.';
  return null;
}

function wizHead(cur, d) {
  return `<nav class="crumbs" aria-label="Breadcrumb"><a href="#/stock">Stock</a> / Add a vehicle</nav>
  <div class="pagehead"><div class="col gap4"><h1 class="h1">Add a vehicle</h1><p class="muted">Recorded by Brightmere Motors as <b>Inspected</b>. Nothing is written until step 7.</p></div>
  ${d ? `<div class="row"><span class="small muted">Draft saved ${clock(d.savedAt)}</span><a class="btn s" href="#/stock">Save and close</a></div>` : ''}</div>
  ${stepsD(WIZ, cur, (k) => (cur < 7 ? `#/stock/new/${k}` : null))}`;
}
function foot(step, d, nextLabel = 'Continue', nextHref = `#/stock/new/${step + 1}`, nextAction = '') {
  const block = blockFor(step, d);
  const back = step > 1 ? `<a class="btn s" href="#/stock/new/${step - 1}">${ic('left')}Back</a>` : '<a class="btn s" href="#/stock">Cancel</a>';
  const next = block
    ? `<button type="button" class="btn p big" data-action="blocked" data-msg="${esc(block)}" aria-disabled="true">${esc(nextLabel)}${ic('right')}</button>`
    : nextAction ? `<button type="button" class="btn p big" data-action="${nextAction}">${esc(nextLabel)}${ic('right')}</button>`
      : `<a class="btn p big" href="${nextHref}">${esc(nextLabel)}${ic('right')}</a>`;
  return `<div class="wizfoot">${back}<div class="row wrap">${block ? `<span class="small muted" id="why-${step}">${esc(block)}</span>` : ''}${next}</div></div>`;
}
const shell = (body) => desktopShell({ kind: 'trade', nav: 'stock' }, body);

function proverNote() {
  const st = S();
  const job = st.jobs.find((j) => j.kind === 'prepare');
  if (st.prover.laptop === 'ready' || (job && job.state === 'done')) return `<div class="note">${ic('check')}<div class="small">Prover ready · fetched while you worked.</div></div>`;
  return `<div class="note">${ic('info')}<div class="small">Getting ready in the background: the prover downloads now (29.7 MB) so the save in step 7 won't wait for it. ${job ? jobPill(job.id) : ps('prep')}</div></div>`;
}
const photoChip = (done) => (done ? chip('c-ok', 'Received', 'check') : chip('c-np', 'To do'));

/* ---------- desk steps ---------- */
function step1(d) {
  const v = vinCheck(d.vin);
  const exists = asset(STAR.id) && d.vin === STAR.identifier;
  const known = v.ok && d.vin === STAR.identifier && !exists;
  const vinCls = v.err || exists ? 'err' : v.ok ? 'ok' : '';
  const decode = known ? `<div class="grid3"><div><div class="xs muted">Make</div><div class="h4">${STAR.make}</div></div><div><div class="xs muted">Model</div><div class="h4">${STAR.model}</div></div><div><div class="xs muted">Model year</div><div class="h4">${STAR.year}</div></div></div>
    <label class="check small"><input type="checkbox" id="matches" data-action="intake-tick" data-v="matches" ${d.matches ? 'checked' : ''}><span class="box">${ic('check')}</span>This matches the vehicle in front of me</label>`
    : `<p class="small muted">${exists ? 'This VIN already has a passport. <a href="#/assets/' + STAR.id + '">Open it</a>.' : v.ok ? `The demo decodes one VIN only. Try ${STAR.identifier}.` : 'Shown once the VIN is complete.'}</p>`;
  return `${wizHead(1, d)}
  <div class="split"><div class="card col gap24">
   <div class="field"><span class="flabel" id="type-l">Asset type</span><div class="ladder" role="radiogroup" aria-labelledby="type-l">${TYPES.map(([id, label]) =>
    `<button type="button" class="rung" role="radio" aria-checked="${d.type === id}" tabindex="${d.type === id ? 0 : -1}" data-action="intake-type" data-v="${id}">${label}</button>`).join('')}</div>
    ${d.type !== 'car' ? '<span class="help">Only the Car and van profile is in the demo.</span>' : ''}</div>
   <div class="field"><label for="vin">Vehicle identification number (VIN)</label>
    <div class="input mono big ${vinCls}"><input id="vin" data-field="vin" value="${esc(d.vin)}" maxlength="20" autocomplete="off" spellcheck="false" autocapitalize="characters" aria-describedby="vin-help">${v.ok ? chip('c-ok', '17 of 17', 'check') : ''}</div>
    <span class="help ${v.err || exists ? 'err' : v.ok ? 'ok' : ''}" id="vin-help">${esc(exists ? 'This VIN already has a passport in your stock.' : v.err || v.msg)}</span></div>
   <div class="well col gap8"><div class="lbl">Decoded from the VIN, for you to compare</div>${decode}</div>
   <div class="col gap8"><div class="flabel">Photos at the vehicle</div><p class="small muted">The number plate and the stamped number are taken in the app on a phone, with a one-time code in the frame. Gallery photos are not accepted.</p></div>
   <div class="grid2"><div class="opt ac">${atype('camera')}<div class="grow"><div class="h4">Number plate</div><div class="xs muted">${d.shots.plate ? `Taken ${clock(d.shots.plate)}` : 'Waiting for the phone'}</div></div>${photoChip(d.shots.plate)}</div>
   <div class="opt ac">${atype('camera')}<div class="grow"><div class="h4">Stamped number</div><div class="xs muted">${d.shots.vin ? `Taken ${clock(d.shots.vin)}` : 'Waiting for the phone'}</div></div>${photoChip(d.shots.vin)}</div></div>
  </div>
  <div class="col gap16"><div class="card col gap16 doc center"><div class="lbl">Continue on a phone</div><div class="qr">${qr(11, 'QR code that opens the phone steps (demo)')}</div><p class="small">Scan with the phone you'll use at the vehicle. Steps 1 and 2 open there; the photos land here.</p><a class="btn s full" href="#/intake/${d.id}/phone/1">${ic('device')}Open the phone steps</a></div>
   ${proverNote()}</div></div>
  ${d.sentAt ? foot(1, d) : `<div class="wizfoot"><a class="btn s" href="#/stock">Cancel</a><div class="row wrap">${blockFor(1, d) ? `<span class="small muted">${esc(blockFor(1, d))}</span>` : ''}<a class="btn p big" href="#/intake/${d.id}/phone/1">Continue on the phone${ic('right')}</a></div></div>`}`;
}

function step2(d) {
  const body = d.sentAt ? `<div class="card col gap20"><div class="row sp wrap"><h2 class="h2">Photos from Priya's phone</h2>${chip('c-ok', `Code ${d.code} matched`, 'check')}</div>
   <div class="grid3"><div class="col gap8">${platePhoto(d.code)}<div class="small"><b>Number plate</b> · ${clock(d.shots.plate)} · in-app</div></div><div class="col gap8">${vinPhoto(d.code)}<div class="small"><b>Stamped number</b> · ${clock(d.shots.vin)} · in-app</div></div><div class="col gap8">${odoPhoto(nf(STAR.photoKm), d.code)}<div class="small"><b>Meter</b> · ${clock(d.shots.meter)} · in-app</div></div></div>
   <hr class="hr"><div class="row sp"><div class="row">${ic('doc')}<div><div class="h4">Ownership document</div><div class="small muted">Part-exchange invoice, 1 page · added ${clock(d.sentAt)}</div></div></div><button type="button" class="btn g" data-action="not-yet" data-msg="Replacing a document comes in a later step of the demo.">Replace</button></div></div>`
    : `<div class="card col gap16 center"><span class="ring txt-blue" aria-hidden="true"></span><h2 class="h3">Waiting for the photos from the phone</h2><p class="small muted">Open the phone steps, take the photos at the vehicle and send them to the desk.</p><a class="btn p" href="#/intake/${d.id}/phone/1">${ic('device')}Open the phone steps</a></div>`;
  return `${wizHead(2, d)}<div class="split">${body}
  <div class="col gap16"><div class="card col gap8"><div class="lbl">Why the code</div><p class="small">The one-time code shows the photos were taken at this vehicle during this intake. Gallery uploads are refused.</p></div>${proverNote()}</div></div>${foot(2, d)}`;
}

const DETAILS = (d) => [
  ['Odometer', `<span class="mono">${parseNum(d.meter) !== null ? km(parseNum(d.meter)) : 'Not typed yet'}</span>`, 'Meter photo', 'gauge'],
  ['First registration', `<span class="mono">${dataDate(STAR.firstRegistration)}</span>`, 'Registration document', 'doc'],
  ['Keepers', '<span class="mono">1</span>', 'Registration document', 'users'],
  ['Colour', STAR.colour, 'Plate photo', 'photo'],
  ['Battery state of health', '<span class="mono">97%</span>', 'Diagnostic report', 'activity'],
  ['Accidents', 'None reported to us', 'Seller statement', 'alert']
];
function meterField(d) {
  const m = meterCheck(d.meter);
  const n = parseNum(d.meter);
  return `<div class="field"><label for="meter">Odometer</label><div class="input mono big ${m.cls}"><input id="meter" data-field="meter" data-digits inputmode="numeric" autocomplete="off" value="${n === null ? '' : nf(n)}" aria-describedby="meter-help" aria-invalid="${m.cls === 'err'}"><span class="unit">km</span></div>
   <span class="help ${m.cls}" id="meter-help">${esc(m.msg)}</span></div>`;
}
function step3(d) {
  return `${wizHead(3, d)}
  <div class="split"><div class="card col gap16"><div class="row sp wrap"><h2 class="h2">Details, each with its evidence</h2><span class="small muted">Profile: Car and van · 6 of 14 filled</span></div>
   <table class="tbl flat"><caption class="sr">Details and evidence</caption><thead><tr><th scope="col">Detail</th><th scope="col">Value</th><th scope="col">Evidence</th><th scope="col"><span class="sr">Change</span></th></tr></thead><tbody>
   ${DETAILS(d).map(([k, v, e, i]) => `<tr><th scope="row"><div class="row gap8">${ic(i)}<b>${k}</b></div></th><td>${v}</td><td class="small">${ic('file')} ${e}</td><td class="ta-r"><button type="button" class="btn g" data-action="not-yet" data-msg="${k === 'Odometer' ? 'Change the reading in the meter field beside the table.' : 'Changing this detail comes in a later step of the demo.'}">Edit<span class="sr"> ${k}</span></button></td></tr>`).join('')}
   <tr><td colspan="4"><button type="button" class="btn g flush" data-action="not-yet" data-msg="Adding more details comes in a later step of the demo.">${ic('plus')}Add a detail: service history, inspection, recalls…</button></td></tr></tbody></table></div>
  <div class="col gap16"><div class="card col gap12"><div class="lbl">Meter reading</div>${meterField(d)}<div class="photo-sm">${odoPhoto(nf(STAR.photoKm), d.code)}</div></div>
   <div class="note warn">${ic('alert')}<div class="small">"Accidents: none reported to us" stays a seller statement (<b>Declared</b>) unless a check or inspection backs it.</div></div></div></div>
  ${foot(3, d, 'Run the cross-checks')}`;
}

function step4(d) {
  const n = parseNum(d.meter);
  const X = [
    ['VIN decode', 'Make, model and year match', 'ok', 'checked', 'against: VIN decode'],
    ['Odometer', `${km(n)} is above the last known reading`, 'ok', 'checked', `against: inspection history (${km(LAST.km)}, 3 Mar 2026)`],
    ['Theft', 'Not on the stolen register', 'ok', 'checked', 'against: police register (demo)'],
    ['Keepers', 'One keeper, matches the document', 'ok', 'inspected', 'Brightmere Motors'],
    ['Battery health', '97%, from the diagnostic report', 'ok', 'inspected', 'Brightmere Motors'],
    ['Accidents', 'No source to check against', 'np', 'declared', 'Seller statement']
  ];
  return `${wizHead(4, d)}
  <div class="card col gap16"><div class="row sp wrap"><h2 class="h2">Cross-check results, per detail</h2><span class="row gap8">${chip('c-ok', '5 checked', 'check')}${chip('c-np', '1 not checked')}</span></div>
  <table class="tbl"><caption class="sr">Cross-check results</caption><thead><tr><th scope="col">Detail</th><th scope="col">Result</th><th scope="col">Grade it will carry</th><th scope="col"><span class="sr">Action</span></th></tr></thead><tbody>
  ${X.map((x) => `<tr><th scope="row"><b>${x[0]}</b></th><td class="pad"><div class="row gap8 wrap">${x[2] === 'ok' ? chip('c-ok', 'Matches', 'check') : chip('c-np', 'Not checked')}<span class="small">${esc(x[1])}</span></div></td><td>${grade(x[3], x[4])}</td><td class="ta-r">${x[2] === 'np' ? '<button type="button" class="btn g" data-action="not-yet" data-msg="Adding evidence comes in a later step of the demo.">Add evidence</button>' : ''}</td></tr>`).join('')}
  </tbody></table>
  <p class="small muted">Lines say "checked against", never more. A Declared detail is not an error; it tells a reader who said it.</p></div>
  ${foot(4, d)}`;
}

function step5(d) {
  const n = parseNum(d.meter);
  const m = meterCheck(d.meter);
  const again = m.jump ? `<div class="field mt8"><label for="meter2">Type the reading again</label><div class="input mono big ${parseNum(d.meterAgain) === n ? 'ok' : ''}"><input id="meter2" data-field="meterAgain" data-digits inputmode="numeric" autocomplete="off" value="${parseNum(d.meterAgain) === null ? '' : nf(parseNum(d.meterAgain))}"><span class="unit">km</span></div>
   <span class="help">A jump of more than ${nf(LAST_READING_JUMP)} km is typed twice.</span></div>` : '';
  const recorded = [['Vehicle', `${esc(STAR.name)} · <span class="mono">${STAR.identifier}</span>`], ['Photos', `Plate, stamped number, meter · code ${esc(d.code)}`], ['Ownership document', 'Part-exchange invoice'], ['First registration', '14 Mar 2025'], ['Keepers', '1'], ['Colour', STAR.colour], ['Battery state of health', '97%'], ['Accidents', 'None reported (seller statement)']];
  return `${wizHead(5, d)}
  <div class="split"><div class="col gap16"><div class="card accent col gap16"><div class="row sp wrap"><span class="lbl">Meter reading · check it against the photo</span>${chip('c-np', 'Can\'t be lowered once saved', 'lock')}</div>
   <div class="grid2 ac">${odoPhoto(nf(STAR.photoKm), d.code)}<div class="col gap8"><div class="xs muted">You typed</div><div class="typed">${nf(n)} <span class="u">km</span></div>
   <div class="small muted">Last on record: ${km(LAST.km)} on 3 Mar 2026 (+${nf(n - LAST.km)} km)</div>
   <label class="check mt8"><input type="checkbox" id="photoOk" data-action="intake-tick" data-v="photoOk" ${d.photoOk ? 'checked' : ''}><span class="box">${ic('check')}</span><span class="small"><b>The number matches the photo.</b> A reading can never be lowered after it is saved.</span></label>${again}</div></div></div>
   <div class="card col gap8"><div class="lbl">Everything that will be recorded</div>${recorded.map(([k, v]) => `<div class="kv"><span class="muted small">${k}</span><span class="small">${v}</span></div>`).join('')}</div></div>
  <div class="col gap16"><div class="note warn">${ic('alert')}<div class="small"><b>Big jump check.</b> If a reading is more than ${nf(LAST_READING_JUMP)} km above the last one, you type it twice before saving.</div></div>
   <div class="card col gap8"><div class="lbl">Grades on this intake</div><div class="row wrap gap8">${grade('inspected', 'Brightmere Motors')}${grade('checked', 'against: VIN decode')}${grade('declared')}</div></div></div></div>
  ${foot(5, d)}`;
}

function step6(d) {
  return `${wizHead(6, d)}
  <div class="split"><div class="card col gap24"><h2 class="h2">Who stands behind this record</h2>
   <div class="opt on ac"><span class="radio on" aria-hidden="true"></span>${atype('building', true)}<div class="grow"><div class="h4">Brightmere Motors</div><div class="small muted">Verified business · records carry the grade <b>Inspected</b></div></div>${writer('biz-brightmere')}</div>
   <div class="field"><span class="flabel">Recorded by</span><div class="input">Sam Okafor · Admin<span class="muted small ml-auto">logged against you in Team and log</span></div></div>
   <label class="check"><input type="checkbox" id="inPerson" data-action="intake-tick" data-v="inPerson" ${d.inPerson ? 'checked' : ''}><span class="box">${ic('check')}</span><span>I inspected this vehicle in person today, and the details and photos are as I found them.</span></label>
   <label class="check"><input type="checkbox" id="cantLower" data-action="intake-tick" data-v="cantLower" ${d.cantLower ? 'checked' : ''}><span class="box">${ic('check')}</span><span>I understand the meter reading cannot be lowered later, by anyone.</span></label></div>
  <div class="card col gap8"><div class="lbl">What a reader will see</div><p class="small">"Recorded by Brightmere Motors" with the grade Inspected and the date. Never the reading itself.</p></div></div>
  ${foot(6, d, 'Create the passport', '', 'intake-create')}`;
}

function step7(a) {
  const intake = S().records.find((r) => r.assetId === a.id && r.kind === 'intake');
  const intakeJob = intake && S().jobs.find((j) => j.onDone && j.onDone.id === intake.id);
  const passportRow = a.passportJob ? `<div class="rowbox fill"><div><div class="h4">Passport</div><div class="xs muted">VINPassport creates it after reviewing the intake.</div></div>${jobPill(a.passportJob)}</div>`
    : `<div class="rowbox fill"><div><div class="h4">Passport</div><div class="xs muted">Created by Brightmere Motors</div></div>${ps('ok')}</div>`;
  return `${wizHead(7, null)}
  <div class="split"><div class="card doc col gap24 p28">
   <div class="row gap16">${atype('car')}<div class="grow"><h2 class="h2">${esc(a.name)}</h2><div class="mono small muted">${esc(a.identifier)}</div></div></div>
   <div class="col gap12">${passportRow}
    <div class="rowbox line"><div><div class="h4">Intake record · 6 details</div><div class="xs muted">Recorded by Brightmere Motors · Sam Okafor</div></div>${intakeJob ? jobPill(intakeJob.id) : ps('ok')}</div>
    <div class="rowbox"><div><div class="h4">Photos and documents</div><div class="xs muted">Kept with the record, as evidence</div></div>${chip('c-neutral', 'Stored', 'check')}</div></div>
   <div class="note">${ic('info')}<div class="small"><b>You don't need to wait here.</b> Sealing keeps going in the background and shows in Activity. Close this page or add the next vehicle.</div></div>
   <div class="row wrap"><a class="btn p big" href="#/assets/${a.id}">Open the vehicle page ${ic('right')}</a><button type="button" class="btn s big" data-action="intake-new">${ic('plus')}Add another vehicle</button></div></div>
  <div class="col gap16"><div class="card col gap8"><div class="lbl">Why it takes a moment</div><p class="small">Sealing makes a proof on this computer. A record like this takes about 42 to 49 seconds here, and longer on a phone. There's no progress bar because the time inside a proof can't be measured.</p></div></div></div>`;
}

function desk({ m, q }) {
  const step = Number(m[1]);
  const st = S();
  if (step === 7) {
    const a = asset(q.get('asset') || st.lastIntake || '');
    if (!a) return { redirect: '#/stock/new/1' };
    return { title: 'Add a vehicle · Create', html: shell(step7(a)) };
  }
  if (!st.drafts.intake) { st.drafts.intake = newDraft(); save(); }
  const d = draft();
  if (step > 2 && !d.sentAt) return { redirect: '#/stock/new/2' };
  if (step > 3 && blockFor(3, d)) return { redirect: '#/stock/new/3' };
  if (step > (d.lastStep || 1)) d.lastStep = step;
  const body = [null, step1, step2, step3, step4, step5, step6][step](d);
  return { title: `Add a vehicle · ${WIZ[step - 1]}`, html: shell(body), after: () => { if (step === 1) warmProver(); } };
}

/* ---------- phone steps, at the vehicle ---------- */
function phone({ m }) {
  const d = draft();
  const right = '<span class="xs muted">BM · Priya</span>';
  if (!d || d.id !== m[1]) {
    return { title: 'Intake link', html: phoneShell({ tabs: false }, `<h1 class="h1">This intake link has closed</h1><p class="muted">The intake was finished or cancelled at the desk. Scan the code on the desk screen again.</p><a class="btn s" href="#/stock">Back to stock</a>`) };
  }
  const step = Number(m[2]);
  if (step === 1) {
    const target = !d.shots.plate ? 'plate' : !d.shots.vin ? 'vin' : 'done';
    const cam = target === 'done'
      ? `<div class="grid2 g10">${platePhoto(d.code)}${vinPhoto(d.code)}</div>`
      : `<div class="cam" role="img" aria-label="Camera view (demo picture)">${target === 'plate' ? platePhoto(d.code) : vinPhoto(d.code)}<div class="guide ${target === 'plate' ? 'plate' : ''}"></div><div class="code">CODE ${esc(d.code)}</div><div class="hint">${target === 'plate' ? 'Plate inside the frame' : 'Stamped number inside the frame'}</div></div>
         <div class="cam-row"><span class="xs muted">Camera only</span><button type="button" class="shutter" data-action="shutter" data-v="${target}"><i></i><span class="sr">Take the photo of the ${target === 'plate' ? 'number plate' : 'stamped number'}</span></button><span></span></div>`;
    const next = target === 'done' ? `<a class="btn p big full" href="#/intake/${d.id}/phone/2">Next: possession ${ic('right')}</a>`
      : `<button type="button" class="btn p big full" data-action="blocked" aria-disabled="true" data-msg="Take both photos first: the plate, then the stamped number.">Next: possession ${ic('right')}</button>`;
    return { title: 'Intake · Identify (phone)', html: phoneShell({ tabs: false, back: '#/stock/new/1', backLabel: 'Intake', right }, `
      ${stepsM(WIZ, 1)}<p class="small muted">${target === 'done' ? 'Both photos taken. They go to the desk with step 2.' : `Photograph the ${target === 'plate' ? 'number plate' : 'stamped number'} with this code in view.`}</p>${cam}
      <div class="row gap8 wrap">${d.shots.plate ? chip('c-ok', 'Plate', 'check') : chip('c-neutral', 'Plate')}${d.shots.vin ? chip('c-ok', 'Stamped number', 'check') : chip('c-neutral', 'Stamped number')}${chip('c-neutral', 'Meter')}</div>
      ${target === 'done' ? '<button type="button" class="btn g flush as-start" data-action="retake" data-v="plate">' + ic('refresh') + 'Retake both</button>' : ''}${next}`) };
  }
  if (!d.shots.plate || !d.shots.vin) return { redirect: `#/intake/${d.id}/phone/1` };
  let cam;
  if (!d.meterShot) {
    cam = `<div class="cam" role="img" aria-label="Camera view (demo picture)">${odoPhoto(nf(STAR.photoKm), d.code)}<div class="guide"></div><div class="code">CODE ${esc(d.code)}</div><div class="hint">Meter and code in the frame</div></div>
     <div class="cam-row"><span class="xs muted">Camera only</span><button type="button" class="shutter" data-action="shutter" data-v="meter"><i></i><span class="sr">Take the photo of the meter</span></button><span></span></div>`;
  } else {
    cam = `${odoPhoto(nf(STAR.photoKm), d.code)}${d.shots.meter ? `<div class="row gap8">${chip('c-ok', 'Meter photo used', 'check')}<button type="button" class="btn g" data-action="retake" data-v="meter">${ic('refresh')}Retake</button></div>`
      : `<div class="row gap8"><button type="button" class="btn s grow" data-action="retake" data-v="meter">${ic('refresh')}Retake</button><button type="button" class="btn s grow" data-action="use-photo">${ic('check')}Use photo</button></div>`}`;
  }
  const send = d.shots.meter ? `<button type="button" class="btn p big full" data-action="send-to-desk">Send to the desk ${ic('right')}</button>`
    : `<button type="button" class="btn p big full" data-action="blocked" aria-disabled="true" data-msg="Take the meter photo and choose Use photo first.">Send to the desk ${ic('right')}</button>`;
  return { title: 'Intake · Show possession (phone)', html: phoneShell({ tabs: false, back: `#/intake/${d.id}/phone/1`, backLabel: 'Identify', right }, `
    ${stepsM(WIZ, 2)}<p class="small muted">Take the meter with the same code beside it, so we know the photos were taken at the vehicle, today.</p>${cam}
    <div class="card tight col gap8"><div class="row sp"><span class="h4">Ownership document</span>${chip('c-ok', 'Added', 'check')}</div><div class="row gap8">${ic('doc')}<span class="small">Part-exchange invoice · 1 page</span></div><p class="xs muted">Evidence only. It is kept with the record, never shown to a reader.</p></div>
    <div class="note small">${ic('info')}<span>Photos are evidence, not proof. They are kept, never marked verified.</span></div>${send}`) };
}

/* ---------- create: the only step that writes ---------- */
function create(c) {
  const st = S();
  const d = draft();
  if (!d || blockFor(6, d) || blockFor(5, d) || blockFor(3, d)) { c.toast('Finish the earlier steps first.'); return; }
  const now = Date.now();
  const meter = parseNum(d.meter);
  const rung = rungFor(meter);
  const a = {
    ...STAR, keeperId: 'biz-brightmere', createdAt: now, createdBy: 'p-sam', meterKm: meter, certCount: 0,
    items: { ...STAR_STATES, ...(rung ? {} : { mileageUnder: 'cannot' }) }, sources: starSources(now),
    provenAt: { neverStolen: now, ...(rung ? { mileageUnder: now } : {}) }, provenRung: rung, passport: 'created', photoCode: d.code,
    writers: [{ writerId: 'biz-brightmere', role: 'Keeper (stock)', since: now, status: 'active' }]
  };
  st.assets.push(a);
  const rec = (id, kind, at, w, by, g, source, values, state, extra = {}) => st.records.push({ id, assetId: a.id, kind, at, writer: w, by, grade: g, source, values, state, ...extra });
  rec('r-id7-intake', 'intake', now, 'biz-brightmere', 'p-sam', 'inspected', 'trade',
    { odometerKm: meter, keepers: 1, batteryHealthPct: 97, firstRegistration: STAR.firstRegistration, colour: STAR.colour, accidents: 'none reported to us (seller statement)' }, 'sealing', { details: 6 });
  rec('r-id7-xcheck', 'cross-check', now - 60000, 'biz-brightmere', 'p-sam', 'checked', 'trade', {}, 'on-record',
    { checks: ['against: VIN decode', 'against: police register (demo)'] });
  rec('r-id7-insp', 'inspection', LAST.at, 'official-inspection', null, 'checked', 'official', { odometerKm: LAST.km, result: 'passed' }, 'on-record', { title: 'Inspection (previous keeper)' });
  rec('r-id7-reg', 'registration', STAR.firstRegistration, null, null, 'checked', 'official', {}, 'on-record', { note: 'against: registration document' });
  st.evidence.push(
    { id: 'e-plate', assetId: a.id, kind: 'photo', label: 'Number plate', code: d.code, takenAt: d.shots.plate },
    { id: 'e-vin', assetId: a.id, kind: 'photo', label: 'Stamped number', code: d.code, takenAt: d.shots.vin },
    { id: 'e-meter', assetId: a.id, kind: 'photo', label: 'Meter', code: d.code, takenAt: d.shots.meter },
    { id: 'e-invoice', assetId: a.id, kind: 'document', label: 'Part-exchange invoice', takenAt: d.sentAt });
  const job = start({ kind: 'record', label: `${a.short} · intake`, sub: 'Recorded by Sam Okafor', assetId: a.id, onDone: { t: 'record', id: 'r-id7-intake' } });
  logAction('Recorded an intake', { assetId: a.id, jobId: job.id, kind: 'intake' });
  if (DECISIONS.passportCreation === 'registrar') {
    a.passport = 'submitted';
    a.passportJob = start({ kind: 'passport', label: `${a.short} · passport`, sub: 'Created after the intake review', assetId: a.id, onDone: { t: 'asset', id: a.id } }).id;
  }
  st.drafts.intake = null;
  st.lastIntake = a.id;
  save();
  c.go(`#/stock/new/7?asset=${a.id}`);
}

export const routes = [
  [/^\/stock\/new\/([1-7])$/, desk],
  [/^\/intake\/([\w-]+)\/phone\/([12])$/, phone]
];

export const actions = {
  'intake-type': (el, ev, c) => { const d = draft(); d.type = el.dataset.v; touch(d); c.rerender(); },
  'intake-tick': (el, ev, c) => { const d = draft(); d[el.dataset.v] = el.checked; touch(d); c.rerender(); },
  shutter: (el, ev, c) => {
    const d = draft();
    const now = Date.now();
    if (el.dataset.v === 'meter') { d.meterShot = true; c.announce('Meter photo taken. Use it or retake it.'); }
    else { d.shots[el.dataset.v] = now; c.announce(el.dataset.v === 'plate' ? 'Plate photo taken. Now the stamped number.' : 'Stamped number taken.'); }
    touch(d); c.rerender();
  },
  retake: (el, ev, c) => {
    const d = draft();
    if (el.dataset.v === 'meter') { d.meterShot = false; delete d.shots.meter; }
    else { delete d.shots.plate; delete d.shots.vin; }
    d.sentAt = null;
    touch(d); c.rerender();
  },
  'use-photo': (el, ev, c) => { const d = draft(); d.shots.meter = Date.now(); touch(d); c.rerender(); },
  'send-to-desk': (el, ev, c) => { const d = draft(); d.sentAt = Date.now(); touch(d); c.toast('Photos sent to the desk.'); c.go('#/stock/new/2'); },
  'intake-create': (el, ev, c) => create(c),
  'intake-new': (el, ev, c) => { S().drafts.intake = newDraft(); save(); c.go('#/stock/new/1'); }
};

function digitsBefore(el) {
  return (el.value.slice(0, el.selectionStart || 0).match(/[0-9]/g) || []).length;
}
export const fields = {
  vin: (el, ev, c) => {
    const d = draft();
    const pos = el.selectionStart;
    d.vin = el.value.toUpperCase().replace(/\s+/g, '');
    el.value = d.vin;
    try { el.setSelectionRange(pos, pos); } catch { /* ignore */ }
    if (d.vin !== STAR.identifier) d.matches = false;
    touch(d); c.rerender();
  },
  meter: (el, ev, c) => { const d = draft(); c.ui.caretDigits = digitsBefore(el); d.meter = el.value.replace(/[^0-9]/g, ''); touch(d); c.rerender(); },
  meterAgain: (el, ev, c) => { const d = draft(); c.ui.caretDigits = digitsBefore(el); d.meterAgain = el.value.replace(/[^0-9]/g, ''); touch(d); c.rerender(); }
};

