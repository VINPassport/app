/* Account: A2 create an account, A3 verification, A4 recovery code, restore on a new device, A5 settings, and the owner's Account page. */
import { esc, ic, proseDate, code as newCode, rid } from '../lib.js';
import { S, save, person, biz, view, mePerson, myBizId, isOwner, logAction } from '../store.js';
import { TRADE_STEPS } from '../data.js';
import { DECISIONS } from '../decisions.js';
import { demoBanner, logo, desktopShell, phoneShell } from '../shells.js';
import { chip, vchip } from '../parts.js';
import { copyText } from './reader.js';
import { START } from './account.js';

const KIND = { trade: 'trade', manufacturer: 'maker', staff: 'staff' };
const MAKER_STEPS = [...TRADE_STEPS.slice(0, 6), 'Maker codes', 'API access', 'Batch limits', TRADE_STEPS[6]];
const OWNER_STEPS = ['Email', 'Identity document', 'Face check'];
const COUNTRIES = ['United Kingdom', 'Ireland', 'Germany', 'Netherlands', 'France', 'South Africa', 'Other'];
const ALPHA = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]+$/;
const today = () => new Date().toISOString().slice(0, 10);
const step = (state, detail) => ({ state, detail });
const stand = (body, narrow = false) => `${demoBanner()}<main id="main" class="stand ${narrow ? 'narrow' : ''}" tabindex="-1">${logo('brand')}${body}</main>`;

/* ---------- verification cases ---------- */
export const stepNames = (k) => (k.owner ? OWNER_STEPS : k.kind === 'Manufacturer' ? MAKER_STEPS : TRADE_STEPS);
export function caseState(k) {
  const s = k.steps.map((x) => x.state);
  if (s.includes('rejected')) return 'rejected';
  if (s.every((x) => x === 'verified' || x === 'optional')) return k.owner || k.admittedAt ? 'verified' : 'review';
  if (s.includes('action')) return 'action';
  if (s.includes('review')) return 'review';
  return 'not-started';
}
/* Staff review opens once every other step is done or waiting on staff. */
export function syncCase(k) {
  const last = k.steps[k.steps.length - 1];
  if (!k.owner && last.state === 'not-started' && k.steps.slice(0, -1).every((x) => ['verified', 'review'].includes(x.state))) {
    last.state = 'review';
    last.detail = 'Waiting for VINPassport staff';
  }
  k.state = caseState(k);
}
function applicantSteps(kind, name, email, business) {
  const dom = (email.split('@')[1] || 'example.com').toLowerCase();
  const s = [step('verified', `Found: ${business}, active since 2014 (demo register)`), step('verified', 'Matches the register'), step('verified', dom),
    step('review', `${name} · document and face check sent ${proseDate(today())}`), step('action', 'Upload a board letter or register extract that names them'), step('not-started', 'Read and sign the trade terms')];
  if (kind === 'Manufacturer') s.push(step('not-started', 'The maker codes (WMI) you hold'), step('not-started', 'Access for your connector'), step('not-started', 'Rows per batch and per day'));
  s.push(step('not-started', 'VINPassport admits the profile once every step is done'));
  return s;
}
/* What a verified profile's steps say. Revoked keeps the history and says so at the top. */
function verifiedSteps(b) {
  const lead = person(b.id === 'biz-strendt' ? 'p-lena' : 'p-sam');
  const at = proseDate(b.since || '2026-12-02');
  const s = [step('verified', `Found: ${b.name} Ltd, active since 2009 (demo register)`), step('verified', 'Matches the register'), step('verified', `${b.writerIdentity || 'business'}.example.com`),
    step('verified', `${lead.name} · document and face check passed`), step('verified', 'Board letter (demo) accepted'), step('verified', `Signed by ${lead.name}`)];
  if (b.kind === 'manufacturer') s.push(step('verified', (b.makerCodes || []).map(([c]) => c).join(', ')), step('verified', 'Two keys in use'), step('verified', `${(b.limits || {}).rowsPerBatch || 2000} rows a batch, ${(b.limits || {}).rowsPerDay || 10000} a day`));
  s.push(step('verified', `Admitted ${at}`));
  return s;
}

const STEP_ACT = {
  'Proof they may act for the company': ['Upload', 'Board letter (demo) · sent'],
  'Identity of a responsible person': ['Start the check', 'Document and face check sent'],
  'Maker codes': ['Add codes', 'XA1 (demo) · sent'],
  'API access': ['Ask for access', 'Asked'],
  'Batch limits': ['Ask for limits', '2,000 rows a batch asked for ·']
};
function stepRows(names, steps, { actions = false } = {}) {
  return `<ol class="vsteps">${steps.map((s, i) => {
    let act = '';
    if (actions && names[i] === 'Signed terms' && s.state !== 'verified') act = `<button type="button" class="btn s" data-action="apply-terms" data-v="${i}">Open terms</button>`;
    else if (actions && STEP_ACT[names[i]] && ['action', 'not-started'].includes(s.state)) act = `<button type="button" class="btn ${s.state === 'action' ? 'p' : 's'}" data-action="apply-step" data-v="${i}">${STEP_ACT[names[i]][0]}<span class="sr">: ${esc(names[i])}</span></button>`;
    return `<li><span class="n">${i + 1}</span><div class="col gap2"><span class="h4">${esc(names[i])}</span><span class="small muted">${esc(s.detail)}</span></div><div class="acts">${vchip(s.state)}${act}</div></li>`;
  }).join('')}</ol>`;
}
const sideCards = () => `<aside class="col gap16"><section class="card col gap8" aria-labelledby="op-h"><h2 class="lbl" id="op-h">For other profiles</h2>
  <p class="small"><b>Owner:</b> email, identity document and face check, optional at first.</p><p class="small"><b>Manufacturer:</b> every trade step, plus maker codes, API access and batch limits.</p></section>
  <section class="card col gap8" aria-labelledby="st-h"><h2 class="lbl" id="st-h">States</h2><div class="row wrap gap8">${['not-started', 'review', 'action', 'verified', 'revoked'].map(vchip).join('')}</div></section></aside>`;

/* ---------- A2 Create an account ---------- */
function signupDraft() {
  const st = S();
  if (!st.drafts.signup) st.drafts.signup = { who: 'business', kind: 'Trade', name: 'Alex Morgan', email: 'alex.morgan@ashcombe-motors.example.com', business: 'Ashcombe Motors (demo)', country: 'United Kingdom', errs: {} };
  return st.drafts.signup;
}
function createAccount() {
  const d = signupDraft();
  const e = d.errs || {};
  const bizOn = d.who === 'business';
  const opt = (id, icon, title, sub) => `<button type="button" class="opt colm signup" role="radio" aria-checked="${d.who === id}" tabindex="${d.who === id ? 0 : -1}" data-action="su-who" data-v="${id}">
   <span class="row sp w100"><span class="atype" aria-hidden="true">${ic(icon)}</span><span class="radio ${d.who === id ? 'on' : ''}" aria-hidden="true"></span></span><span class="h4">${title}</span><span class="small muted">${sub}</span></button>`;
  const field = (id, label, key, type = 'text', auto = 'off') => `<div class="field"><label for="${id}">${label}</label><div class="input ${e[key] ? 'err' : ''}"><input id="${id}" type="${type}" data-field="${id}" value="${esc(d[key])}" autocomplete="${auto}" ${e[key] ? `aria-invalid="true" aria-describedby="${id}-e"` : ''}></div>${e[key] ? `<span class="help err" id="${id}-e">${esc(e[key])}</span>` : ''}</div>`;
  const note = DECISIONS.signIn === 'email-first' ? ['We\'ll email you a sign-in link next. You can add a passkey after.', 'mail', 'Email link']
    : [`You'll make a passkey on this device next.${DECISIONS.signIn === 'passkey-only' ? ' A passkey is the only way in.' : ' Email sign-in can be added as a second way in.'}`, 'key', 'Passkey'];
  const body = `<div class="col gap8"><h1 class="h1">Create an account</h1><p class="muted">Who are you setting it up for?</p></div>
  <div class="grid2" role="radiogroup" aria-label="Who the account is for">${opt('owner', 'car', 'I own an asset', 'A car, motorcycle, motorhome, boat or machine of your own. Personal account.')}${opt('business', 'building', 'I run a business', 'Records under your company name, with members and roles.')}</div>
  ${bizOn ? `<div class="row gap8 wrap" role="radiogroup" aria-label="Kind of business">${[['Trade', 'Trade: dealership, workshop, surveyor'], ['Manufacturer', 'Manufacturer']].map(([v, l]) => `<button type="button" class="rung" role="radio" aria-checked="${d.kind === v}" tabindex="${d.kind === v ? 0 : -1}" data-action="su-kind" data-v="${v}">${l}</button>`).join('')}</div>` : ''}
  <section class="card col gap16" aria-label="Your details"><div class="grid2">${field('suName', 'Your name', 'name', 'text', 'name')}${field('suEmail', bizOn ? 'Work email' : 'Email', 'email', 'email', 'email')}
   ${bizOn ? field('suBiz', 'Business name', 'business', 'text', 'organization') : ''}
   <div class="field"><label for="suCountry">Country</label><select class="select full" id="suCountry" data-action="su-country">${COUNTRIES.map((c) => `<option ${d.country === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div></div>
   <div class="row sp wrap gap8"><p class="small">${note[0]}</p><span class="row gap8 small"><b class="row gap8">${ic(note[1])}${note[2]}</b></span></div></section>
  <div class="row sp wrap gap12"><a class="btn g" href="#/sign-in">I already have an account</a><button type="button" class="btn p big" data-action="su-create">${DECISIONS.signIn === 'email-first' ? 'Create account' : 'Create account and passkey'}${ic('right')}</button></div>`;
  return { title: 'Create an account', html: stand(body) };
}

/* ---------- A4 Recovery code ---------- */
function recoveryDraft(purpose) {
  const st = S();
  let d = st.drafts.recovery;
  if (!d || d.for !== purpose) {
    const groups = [];
    while (groups.length < 8) groups.push(...newCode().split('-'));
    d = st.drafts.recovery = { for: purpose, groups: groups.slice(0, 8), typed: '', saved: false };
    save();
  }
  return d;
}
function recovery({ q }) {
  const purpose = ['apply', 'owner', 'renew', 'restore'].includes(q.get('for')) ? q.get('for') : 'renew';
  const d = recoveryDraft(purpose);
  const fifth = d.groups[4];
  const typed = d.typed || '';
  const wrong = typed.length === 4 && typed !== fifth;
  const ok = typed === fifth && d.saved;
  const why = typed !== fifth ? 'Type the 5th group of the code first.' : 'Tick that you stored the code first.';
  const body = `<div class="col gap8"><div class="lbl">Shown once</div><h1 class="h1">Save your recovery code</h1>
   <p class="muted">If you lose this device <b>and</b> this code, the hidden values in your records can't be opened again. Not by us, not by anyone.</p></div>
  <section class="card doc col gap16" aria-label="Your recovery code"><div class="code-box" aria-label="Recovery code: ${d.groups.join(' ')}">${d.groups.map((g) => `<span>${g}</span>`).join('')}</div>
   <div class="row gap8 wrap center-x"><button type="button" class="btn s" data-action="rc-copy">${ic('copy')}Copy</button><button type="button" class="btn s" data-action="rc-download">${ic('download')}Download as a file</button><button type="button" class="btn s" data-action="rc-print">${ic('print')}Print</button></div></section>
  <section class="card col gap12" aria-labelledby="prove-h"><h2 class="lbl" id="prove-h">Prove you saved it</h2><p class="small muted">Type the 5th group to continue.</p>
   <div class="field w220"><label class="sr" for="rcType">5th group</label><div class="input mono code-in ${wrong ? 'err' : typed === fifth ? 'ok' : ''}"><input id="rcType" data-field="rcType" maxlength="4" autocomplete="off" spellcheck="false" value="${esc(typed)}" ${wrong ? 'aria-invalid="true" aria-describedby="rcType-e"' : ''}></div>${wrong ? '<span class="help err" id="rcType-e">That isn\'t the 5th group. Look at the code again.</span>' : ''}</div>
   <label class="check small"><input type="checkbox" data-action="rc-saved" ${d.saved ? 'checked' : ''}><span class="box">${ic('check')}</span>I've stored this code somewhere safe, away from this device.</label></section>
  <div class="row sp wrap gap12"><p class="small muted">You can make a new code later in Settings; the old one stops working.</p>
   ${ok ? `<button type="button" class="btn p big" data-action="rc-done">I've saved it${ic('right')}</button>` : `<span class="col gap4"><span class="sr" id="rc-why">${esc(why)}</span><button type="button" class="btn p big" data-action="blocked" aria-disabled="true" aria-describedby="rc-why" data-msg="${esc(why)}">I've saved it${ic('right')}</button></span>`}</div>`;
  if (isOwner() && ['renew', 'restore'].includes(purpose)) return { title: 'Save your recovery code', html: phoneShell({ tabs: false, back: purpose === 'renew' ? '#/settings' : '', backLabel: 'Account' }, `<div class="col gap16">${body}</div>`) };
  return { title: 'Save your recovery code', html: stand(body, true) };
}

/* ---------- Restore on a new device ---------- */
function restore({ q }) {
  const st = S();
  if (!st.drafts.restore) st.drafts.restore = { email: (mePerson() || {}).email || '', code: '', err: '' };
  const d = st.drafts.restore;
  const second = q.get('step') === '2' && d.checked;
  const body = second
    ? `<div class="col gap8"><div class="lbl">Step 2 of 3</div><h1 class="h1">Make a passkey on this device</h1><p class="muted">Then you get a new recovery code, and the old one stops working. Remove the lost device in Settings once you're in.</p></div>
      <button type="button" class="btn p big" data-action="rs-passkey">${ic('key')}Make a passkey</button><a class="btn g as-start" href="#/restore">${ic('left')}Back</a>`
    : `<div class="col gap8"><div class="lbl">Step 1 of 3</div><h1 class="h1">Lost your device?</h1><p class="muted">Sign in with your email and your recovery code. Then make a passkey on this device and save a new code.</p></div>
      <section class="card col gap16" aria-label="Email and recovery code"><div class="field"><label for="rsEmail">Email</label><div class="input"><input id="rsEmail" type="email" data-field="rsEmail" value="${esc(d.email)}" autocomplete="email"></div></div>
       <div class="field"><label for="rsCode">Recovery code</label><div class="input mono ${d.err ? 'err' : ''}"><input id="rsCode" data-field="rsCode" value="${esc(d.code)}" autocomplete="off" spellcheck="false" placeholder="8 groups of 4" ${d.err ? 'aria-invalid="true" aria-describedby="rsCode-e"' : ''}></div>${d.err ? `<span class="help err" id="rsCode-e">${esc(d.err)}</span>` : ''}</div>
       <p class="xs muted">In the demo any well-formed code works: 32 letters and numbers, for example QF7M K2XR 9WTN B4HD L8VC Z3PJ R6YE M5GA.</p></section>
      <div class="row sp wrap gap12"><a class="btn g" href="#/sign-in">${ic('left')}Sign in</a><button type="button" class="btn p big" data-action="rs-check">Continue${ic('right')}</button></div>`;
  if (isOwner()) return { title: 'Lost your device?', html: phoneShell({ tabs: false, back: '#/sign-in', backLabel: 'Sign in' }, `<div class="col gap16">${body}</div>`) };
  return { title: 'Lost your device?', html: stand(body, true) };
}

/* ---------- A3 Verification ---------- */
function applicantPage() {
  const st = S();
  const k = st.cases.find((x) => x.id === 'case-applicant');
  if (!k) return { redirect: '#/create-account' };
  const names = stepNames(k);
  const done = k.state === 'verified';
  const body = `<div class="pagehead"><div class="col gap4"><div class="lbl">Your new ${esc(k.kind.toLowerCase())} profile</div><h1 class="h1">Get ${esc(k.name)} verified</h1>
   <p class="muted">${done ? 'Admitted. Records are written under this business name now.' : 'Until then you can add stock as drafts. Records are written once the profile is admitted.'}</p></div>${vchip(k.state)}</div>
  <div class="split"><div class="col gap16">${stepRows(names, k.steps, { actions: !done })}
   <section class="card col gap12" aria-labelledby="play-h"><h2 class="h4" id="play-h">${done ? 'All steps done' : 'Play the other side'}</h2><p class="small muted">${done ? 'In the demo this profile has no stock of its own. Carry on as the demo dealership.' : 'In the demo you can also act as VINPassport staff and review this case.'}</p>
    <div class="row wrap gap8">${done ? '' : `<button type="button" class="btn s" data-action="apply-staff">${ic('shield')}Open the staff queue</button>`}<button type="button" class="btn ${done ? 'p' : 'g'}" data-action="apply-back">Back to the demo dealership</button></div></section></div>
  ${sideCards()}</div>`;
  return { title: `Get ${k.name} verified`, html: stand(body) };
}

function verification() {
  const st = S();
  const v = view();
  if (v === 'owner') {
    const k = st.cases.find((x) => x.id === 'case-jordan');
    return { title: 'Verification', html: phoneShell({ tab: 'account', back: '#/settings', backLabel: 'Account' }, `<div class="col gap8"><div class="row sp wrap gap8"><h1 class="h1">Verification</h1>${vchip(k.state)}</div>
      <p class="muted">Optional at first: you can add assets and records before it's done.</p></div>${stepRows(OWNER_STEPS, k.steps)}
      <p class="xs muted">The check is run by an identity provider (demo). VINPassport keeps the result, not the document.</p>`) };
  }
  if (v === 'staff') return { redirect: '#/settings' };
  const b = biz(myBizId());
  const revoked = b.status === 'revoked';
  const names = b.kind === 'manufacturer' ? MAKER_STEPS : TRADE_STEPS;
  const body = `<nav class="crumbs" aria-label="Breadcrumb"><a href="#/settings">Settings</a> / Verification</nav>
  <div class="pagehead"><div class="col gap4"><h1 class="h1">${esc(b.name)} is ${revoked ? 'revoked' : 'verified'}</h1><p class="muted">${revoked ? `VINPassport revoked this profile on ${proseDate(b.revokedAt)}. Its records stay, marked as its own.` : `Admitted ${proseDate(b.since)}. Records are written under ${esc(b.name)}.`}</p></div>${vchip(revoked ? 'revoked' : 'verified')}</div>
  <div class="split"><div class="col gap16">${stepRows(names, verifiedSteps(b))}
   <div class="note small">${ic('info')}<span>To see the steps a new business goes through, <a href="#/create-account">create an account</a> in the demo.</span></div></div>${sideCards()}</div>`;
  return { title: 'Verification', html: desktopShell({ kind: KIND[v], nav: 'settings' }, body) };
}

/* ---------- A5 Settings ---------- */
const TABS = [['profile', 'Profile'], ['members', 'Members and roles'], ['devices', 'Sign-in devices'], ['recovery', 'Recovery'], ['notifications', 'Notifications'], ['billing', 'Billing'], ['verification', 'Verification']];
const NOTIFY = {
  trade: [['requests', 'Buyer requests'], ['readings', 'Readings to confirm'], ['refused', 'Something refused']],
  manufacturer: [['batches', 'Batches waiting for approval or done'], ['refused', 'Rows refused while running']],
  staff: [['requests', 'New cases in the queue'], ['refused', 'Corrections to vote on']],
  owner: [['requests', 'Buyer requests'], ['readings', 'Records added by people you invited'], ['refused', 'Something refused']]
};
const INVOICES = [['INV-2026-0012', 'Dec 2026', 'due'], ['INV-2026-0011', 'Nov 2026', 'paid'], ['INV-2026-0010', 'Oct 2026', 'paid']];

function devicesPanel(v, phone = false) {
  const st = S();
  const list = st.devices[v] || [];
  const passkeys = list.filter((x) => !x.email).length;
  const rows = list.map((x) => {
    const lastKey = !x.email && passkeys < 2;
    const ctl = x.note === 'This device' ? `<span class="xs muted">This device</span>` : lastKey ? '' : `<button type="button" class="btn g xs" data-action="dev-remove" data-v="${esc(x.id)}">Remove<span class="sr"> ${esc(x.label)}</span></button>`;
    return `<li class="row sp gap8 devrow"><span class="row gap8 small">${ic(x.icon)}<span class="dl">${esc(x.label)}</span></span><span class="row gap8">${x.note !== 'This device' ? `<span class="xs muted">${esc(x.note)}</span>` : ''}${ctl}</span></li>`;
  }).join('');
  return `<section class="card col gap12" aria-labelledby="dev-h"><div class="row sp wrap"><h2 class="${phone ? 'h4' : 'h3'}" id="dev-h">Sign-in devices</h2><span class="xs muted">Passkeys · email</span></div>
   <ul class="plain col gap10">${rows}</ul><button type="button" class="btn s as-start" data-action="dev-add">${ic('plus')}Add a passkey</button></section>`;
}
function recoveryPanel(v, phone = false) {
  const at = S().recovery[v];
  return `<section class="card col gap12" aria-labelledby="rec-h"><h2 class="${phone ? 'h4' : 'h3'}" id="rec-h">Recovery</h2><p class="small">Recovery code made ${proseDate(at)}. <b>Confirmed saved.</b></p>
   <a class="btn s as-start" href="#/recovery?for=renew">Make a new code</a><p class="xs muted">The old code stops working when you make a new one.</p></section>`;
}
function notifyPanel(v, phone = false) {
  const n = S().notify[v] || {};
  return `<section class="card col gap12" aria-labelledby="not-h"><h2 class="${phone ? 'h4' : 'h3'}" id="not-h">Notifications</h2><div class="col gap10">${NOTIFY[v].map(([key, l]) =>
    `<label class="check small"><input type="checkbox" data-action="notify" data-v="${key}" ${n[key] ? 'checked' : ''}><span class="box">${ic('check')}</span>${esc(l)} · email</label>`).join('')}</div></section>`;
}
function profilePanel(v) {
  if (v === 'staff') {
    const p = mePerson();
    return `<section class="card col gap12" aria-labelledby="pro-h"><h2 class="h3" id="pro-h">Profile</h2><p class="small">${esc(p.name)} · VINPassport staff console</p>${chip('c-info', 'Staff')}</section>`;
  }
  const b = biz(myBizId());
  const st = b.status === 'revoked' ? 'revoked' : 'verified';
  return `<section class="card col gap12" aria-labelledby="pro-h"><h2 class="h3" id="pro-h">Profile</h2><p class="small">${esc(b.name)} · ${esc(b.kindLabel)}${b.city ? ` · ${esc(b.city)}` : ''}</p>
   <div class="row gap12 wrap">${vchip(st)}<a href="#/settings/verification" class="small b">Verification steps</a></div></section>`;
}
function membersPanel(v) {
  const st = S();
  const members = st.people.filter((p) => p.businessId === myBizId());
  return `<section class="card col gap12" aria-labelledby="mem-h"><h2 class="h3" id="mem-h">Members and roles</h2><p class="small">${members.length} members · you are ${esc(mePerson().role === 'Admin' ? 'an Admin' : `a ${mePerson().role}`)}</p>
   <a class="btn s as-start" href="#/team">${ic('users')}Open Team and log</a></section>`;
}
function billingPanel(v) {
  const label = v === 'manufacturer' ? ['Manufacturer', 'Up to [N] rows a month · [N] connector machines · renews [DATE]'] : ['Trade', 'Up to [N] vehicles a month · [N] members · renews [DATE]'];
  return `<section class="card col gap16" aria-labelledby="bill-h"><div class="row sp wrap"><h2 class="h3" id="bill-h">Billing</h2><span class="small muted">Plan and invoices only</span></div>
   <div class="card accent plan"><span class="atype" aria-hidden="true">${ic('cert')}</span><div class="col gap2 grow"><span class="lbl blue">Current plan</span><span class="h4">${label[0]} · [PLAN NAME]</span><span class="small muted">${label[1]}</span></div>
    <div class="col gap2 ta-r"><span class="mono s18">[PRICE]</span><span class="xs muted">per month, excl. VAT</span></div><button type="button" class="btn s" data-action="not-yet" data-msg="Changing the plan comes in a later step of the demo.">Change plan</button></div>
   <table class="tbl"><caption class="sr">Invoices</caption><thead><tr><th scope="col">Invoice</th><th scope="col">Period</th><th scope="col">Status</th><th scope="col" class="num">Amount</th><th scope="col"><span class="sr">Download</span></th></tr></thead><tbody>
   ${INVOICES.map(([n, p, s]) => `<tr><th scope="row" class="mono small">${n}</th><td class="small">${p}</td><td>${s === 'due' ? chip('c-np', 'Due 31 Dec') : chip('c-ok', 'Paid', 'check')}</td><td class="num">[AMOUNT]</td><td class="ta-r"><button type="button" class="btn g xs" data-action="not-yet" data-msg="Invoices as PDF come in a later step of the demo.">${ic('download')}PDF<span class="sr"> ${n}</span></button></td></tr>`).join('')}
   </tbody></table></section>`;
}
function verificationPanel() {
  const b = biz(myBizId());
  const n = (b.kind === 'manufacturer' ? MAKER_STEPS : TRADE_STEPS).length;
  return `<section class="card col gap12" aria-labelledby="ver-h"><h2 class="h3" id="ver-h">Verification</h2><p class="small">${b.status === 'revoked' ? 'Revoked by VINPassport' : `${n} of ${n} steps verified`}</p>
   <div class="row gap12 wrap">${vchip(b.status === 'revoked' ? 'revoked' : 'verified')}<a href="#/settings/verification" class="small b">See the steps</a></div></section>`;
}

function ownerAccount() {
  const st = S();
  const p = mePerson();
  const k = st.cases.find((x) => x.id === 'case-jordan');
  return { title: 'Account', html: phoneShell({ tab: 'account' }, `<h1 class="h1">Account</h1>
   <section class="card col gap12" aria-labelledby="pro-h"><h2 class="h4" id="pro-h">Profile</h2><p class="small">${esc(p.name)} · ${esc(p.email)}</p>
    <div class="row gap12 wrap">${vchip(k ? k.state : 'not-started')}<a href="#/settings/verification" class="small b">Verification</a></div></section>
   ${devicesPanel('owner', true)}${recoveryPanel('owner', true)}${notifyPanel('owner', true)}
   <button type="button" class="btn s full" data-action="sign-out">${ic('logout')}Sign out</button>`) };
}

function settings({ m }) {
  const v = view();
  if (v === 'reader') return { redirect: '#/sign-in' };
  if (v === 'owner') return ownerAccount();
  const tabs = TABS.filter(([id]) => v !== 'staff' || !['members', 'billing', 'verification'].includes(id));
  const want = m[1] && tabs.some(([id]) => id === m[1]) ? m[1] : v === 'staff' ? 'devices' : 'billing';
  const panels = { profile: () => profilePanel(v), members: () => membersPanel(v), devices: () => devicesPanel(v), recovery: () => recoveryPanel(v), notifications: () => notifyPanel(v), billing: () => billingPanel(v), verification: () => verificationPanel() };
  const rest = ['billing', 'devices', 'recovery', 'profile', 'notifications'].filter((id) => id !== want && tabs.some(([t]) => t === id));
  const nav = tabs.map(([id, l]) => {
    const href = id === 'members' ? '#/team' : id === 'verification' ? '#/settings/verification' : `#/settings/${id}`;
    return `<a href="${href}" ${id === want ? 'aria-current="page"' : ''}>${esc(l)}</a>`;
  }).join('');
  return { title: 'Settings', html: desktopShell({ kind: KIND[v], nav: 'settings' }, `<h1 class="h1">Settings</h1>
   <div class="set-grid"><nav class="setnav" aria-label="Settings">${nav}</nav><div class="col gap20">${panels[want]()}<div class="grid2">${rest.map((id) => panels[id]()).join('')}</div></div></div>`) };
}

/* ---------- routes ---------- */
export const routes = [
  [/^\/create-account$/, createAccount],
  [/^\/recovery$/, recovery],
  [/^\/restore$/, restore],
  [/^\/apply$/, applicantPage],
  [/^\/settings\/verification$/, verification],
  [/^\/settings(?:\/([\w-]+))?$/, settings]
];

/* ---------- fields and actions ---------- */
const touch = (c) => { save(); c.rerender(); };
const signupField = (key) => (el) => { const d = signupDraft(); d[key] = el.value; if (d.errs) delete d.errs[key]; save(); };

export const fields = {
  suName: signupField('name'),
  suEmail: signupField('email'),
  suBiz: signupField('business'),
  rcType: (el, ev, c) => {
    const d = S().drafts.recovery;
    if (!d) return;
    d.typed = el.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    touch(c);
  },
  rsEmail: (el) => { S().drafts.restore.email = el.value; save(); },
  rsCode: (el) => { const d = S().drafts.restore; d.code = el.value; d.err = ''; save(); }
};

function reasonFor(d) {
  const errs = {};
  if (!d.name.trim()) errs.name = 'Type your name.';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email.trim())) errs.email = 'Type an email, like name@example.com.';
  if (d.who === 'business' && !d.business.trim()) errs.business = 'Type the business name, as on the company register.';
  return errs;
}

export const actions = {
  'su-who': (el, ev, c) => { signupDraft().who = el.dataset.v; touch(c); },
  'su-kind': (el, ev, c) => { signupDraft().kind = el.dataset.v; touch(c); },
  'su-country': (el) => { signupDraft().country = el.value; save(); },
  'su-create': (el, ev, c) => {
    const st = S();
    const d = signupDraft();
    d.errs = reasonFor(d);
    const first = Object.keys(d.errs)[0];
    if (first) {
      touch(c);
      const el2 = document.getElementById({ name: 'suName', email: 'suEmail', business: 'suBiz' }[first]);
      if (el2) el2.focus();
      c.announce(d.errs[first]);
      return;
    }
    if (d.who === 'owner') { st.drafts.signup = null; save(); c.go('#/recovery?for=owner'); return; }
    const k = st.cases.find((x) => x.id === 'case-applicant');
    st.applicant = { kind: d.kind, name: d.name.trim(), email: d.email.trim(), business: d.business.trim(), country: d.country, createdAt: Date.now(), admitted: false };
    Object.assign(k, { name: st.applicant.business, person: st.applicant.name, kind: d.kind, opened: today(), steps: applicantSteps(d.kind, st.applicant.name, st.applicant.email, st.applicant.business) });
    syncCase(k);
    st.drafts.signup = null;
    save();
    c.go('#/recovery?for=apply');
  },
  'rc-copy': (el, ev, c) => copyText(S().drafts.recovery.groups.join(' '), c, 'Code copied. Paste it somewhere safe, away from this device.'),
  'rc-download': (el, ev, c) => {
    const g = S().drafts.recovery.groups;
    const text = `VINPassport recovery code (demo)\n\n${g.slice(0, 4).join(' ')}\n${g.slice(4).join(' ')}\n\nKeep it away from the device you sign in with.\n`;
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vinpassport-recovery-code.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    c.toast('Saved as vinpassport-recovery-code.txt.');
  },
  'rc-print': () => window.print(),
  'rc-saved': (el, ev, c) => { S().drafts.recovery.saved = el.checked; touch(c); },
  'rc-done': (el, ev, c) => {
    const st = S();
    const d = st.drafts.recovery;
    if (!d || d.typed !== d.groups[4] || !d.saved) return;
    st.drafts.recovery = null;
    if (d.for === 'apply') { save(); c.go('#/apply'); c.toast('Account created. Now the verification steps.'); return; }
    if (d.for === 'owner') {
      st.viewAs = 'owner'; st.signedIn = true; save();
      c.go('#/assets');
      c.toast('Account created. The demo carries on as Jordan Vale, an owner with three assets.');
      return;
    }
    st.recovery[view()] = today();
    if (!isOwner()) logAction('Made a new recovery code', { kind: 'people' });
    if (d.for === 'restore') { st.signedIn = true; save(); c.go(START[view()] || '#/home'); c.toast('You\'re in. Remove the lost device in Settings.'); return; }
    save();
    c.go('#/settings/recovery');
    c.toast('New code saved. The old one no longer works.');
  },
  'rs-check': (el, ev, c) => {
    const d = S().drafts.restore;
    const raw = d.code.toUpperCase().replace(/[\s-]/g, '');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email.trim())) { c.toast('Type an email, like name@example.com.'); return; }
    if (/[01IO]/.test(raw)) d.err = 'Recovery codes have no 0, 1, I or O. Check the characters that look alike.';
    else if (raw.length !== 32 || !ALPHA.test(raw)) d.err = `${raw.length} of 32 letters and numbers. A recovery code is 8 groups of 4.`;
    else d.err = '';
    d.checked = !d.err;
    save();
    if (d.err) { c.rerender(); const i = document.getElementById('rsCode'); if (i) i.focus(); c.announce(d.err); return; }
    c.go('#/restore?step=2');
  },
  'rs-passkey': (el, ev, c) => {
    const st = S();
    const v = view();
    (st.devices[v] || []).forEach((x) => { if (x.note === 'This device') x.note = 'Lost device'; });
    (st.devices[v] = st.devices[v] || []).unshift({ id: rid('d'), icon: isOwner() ? 'device' : 'laptop', label: 'New device · passkey', note: 'This device' });
    st.drafts.restore = null;
    save();
    c.go('#/recovery?for=restore');
  },
  'apply-step': (el, ev, c) => {
    const k = S().cases.find((x) => x.id === 'case-applicant');
    const i = Number(el.dataset.v);
    const name = stepNames(k)[i];
    k.steps[i] = step('review', `${STEP_ACT[name][1]} ${proseDate(today())}`);
    syncCase(k);
    touch(c);
    c.toast(`${name}: sent for review.`);
  },
  'apply-terms': (el, ev, c) => c.modal({
    title: 'Trade terms (demo)',
    body: `<div class="col gap8 small"><p>You record only what you inspected, checked or were told, and say which.</p><p>A record names your business. It can't be lowered or deleted later; a correction is a new record.</p><p>Members act for the business, and every action is logged against the person who took it.</p><p class="xs muted">Demo text. The real terms come from counsel.</p></div>`,
    buttons: [{ label: 'Not now', action: 'modal-close' }, { label: 'Sign the terms', cls: 'p', action: 'apply-sign', v: el.dataset.v }]
  }),
  'apply-sign': (el, ev, c) => {
    const st = S();
    const k = st.cases.find((x) => x.id === 'case-applicant');
    k.steps[Number(el.dataset.v)] = step('verified', `Signed by ${k.person} · ${proseDate(today())}`);
    syncCase(k);
    save();
    c.closeModal();
    c.toast('Terms signed.');
  },
  'apply-staff': (el, ev, c) => { const st = S(); st.viewAs = 'staff'; st.signedIn = true; save(); c.go('#/staff/verification?case=case-applicant'); },
  'apply-back': (el, ev, c) => { const st = S(); st.viewAs = 'trade'; st.signedIn = true; save(); c.go('#/home'); },
  notify: (el, ev, c) => {
    const st = S();
    const v = view();
    st.notify[v] = st.notify[v] || {};
    st.notify[v][el.dataset.v] = el.checked;
    save();
    c.announce(el.checked ? 'Email on.' : 'Email off.');
  },
  'dev-add': (el, ev, c) => c.modal({
    title: 'Add a passkey',
    body: `<p class="small">Make a passkey on another device you sign in with. In the demo nothing is made; the list just grows.</p>
     <div class="field"><label for="dev-kind">Device</label><select class="select full" id="dev-kind"><option value="device">Phone</option><option value="laptop">Laptop or desktop</option><option value="key">Security key</option></select></div>`,
    buttons: [{ label: 'Cancel', action: 'modal-close' }, { label: 'Make the passkey', cls: 'p', action: 'dev-add-confirm' }]
  }),
  'dev-add-confirm': (el, ev, c) => {
    const st = S();
    const v = view();
    const sel = document.getElementById('dev-kind');
    const kind = sel ? sel.value : 'device';
    const label = { device: 'Phone', laptop: 'Laptop', key: 'Security key' }[kind];
    (st.devices[v] = st.devices[v] || []).splice(-1, 0, { id: rid('d'), icon: kind, label: `${label} · passkey`, note: 'Added today' });
    if (!isOwner()) logAction('Added a passkey', { kind: 'people' });
    save();
    c.closeModal();
    c.toast('Passkey added.');
  },
  'dev-remove': (el, ev, c) => {
    const x = (S().devices[view()] || []).find((d) => d.id === el.dataset.v);
    if (!x) return;
    c.modal({
      title: 'Remove this sign-in?',
      body: `<p><b>${esc(x.label)}</b> can't sign in to this account any more. Records made with it stay as they are.</p>`,
      buttons: [{ label: 'Keep it', action: 'modal-close' }, { label: 'Remove', cls: 'd', action: 'dev-remove-confirm', v: x.id }]
    });
  },
  'dev-remove-confirm': (el, ev, c) => {
    const st = S();
    const v = view();
    st.devices[v] = (st.devices[v] || []).filter((d) => d.id !== el.dataset.v);
    if (!isOwner()) logAction('Removed a sign-in device', { kind: 'people' });
    save();
    c.closeModal();
    c.toast('Removed.');
  }
};
