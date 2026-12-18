/* A1 Sign in (desktop for business accounts, phone for owners). Passkeys and email links are mocked in the demo. */
import { esc, ic } from '../lib.js';
import { S, save, person } from '../store.js';
import { DECISIONS } from '../decisions.js';
import { demoBanner, logo, phoneShell } from '../shells.js';

export const START = { trade: '#/home', owner: '#/assets', manufacturer: '#/maker/batches', staff: '#/staff/verification', reader: '#/stock' };

function emailFor(st) {
  if (st.viewAs === 'owner') return st.ownerEmail ?? person('p-jordan').email;
  return st.email;
}

function form(st, phone) {
  const passkey = `<button type="button" class="btn p big full" data-action="sign-in">${ic('key')}Sign in with a passkey</button>`;
  const email = `<div class="field"><label for="em">Email</label><div class="input"><input id="em" type="email" data-field="email" value="${esc(emailFor(st))}" autocomplete="email"></div></div>
    <button type="button" class="btn ${DECISIONS.signIn === 'email-first' ? 'p' : 's'} big full" data-action="email-link">${ic('mail')}Email me a sign-in link</button>`;
  const or = '<div class="row gap8 muted small" aria-hidden="true"><span class="hr grow"></span>or<span class="hr grow"></span></div>';
  const methods = DECISIONS.signIn === 'passkey-only' ? passkey
    : DECISIONS.signIn === 'email-first' ? `${email}${or}${passkey.replace('btn p', 'btn s')}` : `${passkey}${or}${email}`;
  return `<div class="col gap16">${methods}
  <p class="small muted">No password to remember. Your passkey lives on this ${phone ? 'phone' : 'computer'} or your phone.</p>
  <hr class="hr"><p class="small">New here? <a href="#/create-account">Create an account</a> · <a href="#/restore">Lost your device?</a></p></div>`;
}

function checkEmail(st) {
  return `<div class="col gap16"><div class="note">${ic('mail')}<div class="small">We sent a sign-in link to <b>${esc(emailFor(st))}</b>. It works once, on this device.</div></div>
  <button type="button" class="btn p big full" data-action="sign-in">Open the link from the email</button>
  <p class="xs muted">The demo sends no email. This button stands in for the link.</p>
  <a class="btn g flush as-start" href="#/sign-in">${ic('left')}Use another email</a></div>`;
}

function signIn({ q }) {
  const st = S();
  const sent = q.get('sent') === '1';
  const card = sent ? checkEmail(st) : form(st, st.viewAs === 'owner');
  const title = sent ? 'Check your email' : 'Sign in';
  if (st.viewAs === 'owner') {
    return { title, html: phoneShell({ tabs: false }, `<div class="col gap8"><h1 class="h1">${title}</h1><p class="muted">${sent ? 'Open the link on this phone to sign in.' : 'Your assets, records and certificates.'}</p></div>${card}`) };
  }
  return { title, html: `${demoBanner()}<div class="signin">
  <div class="signin-side"><div class="w" aria-hidden="true"></div>${logo('signin-logo')}
   <div class="col gap16 signin-copy"><div class="lbl">app.passport.vin</div><p class="h-hero">Every vehicle's record, kept by the people who know it.</p>
    <p class="lead">Dealerships, workshops and manufacturers record what they inspect. Owners share certificates a buyer can check in seconds.</p></div>
   <div class="row gap16 small muted foot-line">${ic('shield')}Records name who wrote them. Readers see what was proven, never the record itself.</div></div>
  <main id="main" class="signin-main" tabindex="-1"><div class="card doc signin-card"><div class="col gap8 mb22"><h1 class="h1 s28">${title}</h1><p class="muted">${sent ? 'Open the link on this computer to sign in.' : 'Welcome back. Use the passkey on this computer or your phone.'}</p></div>${card}</div></main></div>` };
}

export const routes = [[/^\/sign-in$/, signIn]];

export const actions = {
  'sign-in': (el, ev, c) => {
    const st = S();
    st.signedIn = true;
    save();
    c.go(START[st.viewAs] || '#/home');
  },
  'email-link': (el, ev, c) => {
    const v = emailFor(S()).trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { c.toast('Type an email address, like name@example.com.'); return; }
    c.go('#/sign-in?sent=1');
  },
  'sign-out': (el, ev, c) => { S().signedIn = false; save(); c.go('#/sign-in'); }
};

export const fields = {
  email: (el) => {
    const st = S();
    if (st.viewAs === 'owner') st.ownerEmail = el.value; else st.email = el.value;
    save();
  }
};
