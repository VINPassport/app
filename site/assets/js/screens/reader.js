/* R1, R2, R2-2: what a reader sees, with no account. Built from a projection only, so a value can't leak by accident. */
import { esc, ic, proseDate, dataDate, code as newCode, rid } from '../lib.js';
import { S, save, asset, person, writerInfo, certByCode, requestByCode } from '../store.js';
import { Q, GROUPS, purposeOf, ABSENCE, MAX_ITEMS, validUntil, outOfDate } from '../data.js';
import { DECISIONS } from '../decisions.js';
import { publicShell, phoneShell, logo, issuerMark } from '../shells.js';
import { grade, src, writerChip, ps, tick, counter, chip } from '../parts.js';
import { itemLabel } from './certificate.js';

const vinShown = (vin) => {
  if (DECISIONS.vinShown === 'none') return null;
  if (DECISIONS.vinShown === 'full') return esc(vin);
  return `${esc(vin.slice(0, 4))}<span class="muted" aria-hidden="true">${'•'.repeat(Math.max(0, vin.length - 8))}</span><span class="sr"> (middle hidden) </span>${esc(vin.slice(-4))}`;
};

/* The only fields a reader page may use. No record values pass through here. */
export function readerView(cert) {
  const a = asset(cert.assetId);
  const maker = person(cert.madeBy);
  const sharedBy = writerInfo(maker && maker.businessId ? maker.businessId : cert.madeBy);
  const items = cert.items.map((it) => ({
    claimId: it.claimId, rung: it.rung ?? null, proven: it.state === 'proven',
    writer: writerInfo(it.writer), grade: it.grade, note: it.note || null, source: it.source, recordedAt: it.recordedAt, provenAt: it.provenAt,
    old: it.state === 'proven' && outOfDate(it), validUntil: validUntil(it)
  })).filter((it) => it.proven || DECISIONS.liveReads === 'on');
  return {
    code: cert.code, purpose: purposeOf(cert.purpose).label, withdrawn: cert.withdrawn,
    vehicle: a.name, vin: vinShown(a.identifier), profile: a.profile, standard: a.standard,
    sharedBy, madeAt: cert.madeAt, items
  };
}

export function certBody(v, embedded = false) {
  const old = v.items.filter((i) => i.old).length;
  const proven = v.items.filter((i) => i.proven).length - old;
  const pending = v.items.length - proven - old;
  const items = v.items.map((it) => `<li class="item">${tick(it.old ? 'old' : it.proven ? 'proven' : 'pub')}<div><div class="q">${esc(itemLabel(it.claimId, it.rung))}</div>
   ${ABSENCE.has(it.claimId) ? '<div class="afar">As far as this record goes</div>' : ''}
   <div class="meta">${writerChip(it.writer)}${grade(it.grade, it.note)}</div>
   <div class="meta">${src(it.source)}<span class="when">Recorded ${proseDate(it.recordedAt)}</span>${it.proven ? `<span class="when">Proven ${proseDate(it.provenAt)}</span>` : ps('pub')}</div>
   ${it.old ? `<div class="old-line">Out of date since ${proseDate(it.validUntil)}. It was true when proven; ask for a fresh proof.</div>` : ''}</div></li>`).join('');
  const mrz = `P&lt;VINPASSPORT&lt;&lt;${esc(v.purpose.toUpperCase().replace(/[^A-Z]/g, ''))}&lt;&lt;${esc(v.code.replace('-', ''))}${'&lt;'.repeat(7)}`;
  const Tag = embedded ? 'div' : 'h1';
  return `<div class="row sp reader-top">${logo('')}<span class="xs muted">Certificate</span></div>
  <article class="cert" aria-label="Certificate"><div class="wash" aria-hidden="true"></div>
   <div class="chead"><div><div class="lbl">Certificate · ${esc(v.purpose)}</div><${Tag} class="ctitle">${esc(v.vehicle)}</${Tag}>${v.vin ? `<div class="mono small vin">VIN ${v.vin}</div>` : ''}</div>${issuerMark()}</div>
   <div class="cmeta"><div class="row sp"><span class="small">Shared by</span>${writerChip(v.sharedBy)}</div><div class="row sp"><span class="small">Made</span><span class="small mono">${dataDate(v.madeAt)}</span></div>
    <div class="row sp"><span class="small">Items</span><span class="small"><b>${proven} proven</b>${old ? ` · ${old} out of date` : ''}${pending ? ` · ${pending} being published` : ''}</span></div></div>
   <ul class="items" aria-label="Items">${items}</ul>
   <div class="cfoot"><span class="stamp seal">VINPassport Standard ${esc(v.standard)}</span><span class="xs muted ta-r">Profile<br><b class="txt-ink">${esc(v.profile)}</b></span></div>
   <div class="mrz" aria-hidden="true">${mrz}</div></article>
  <p class="xs muted">A tick means the recorded value was proven against the line shown, without showing the value. Where the line is zero, as in "No reported accidents", a tick does tell you the count is zero. The grade beside each item says whether anyone checked it: Declared means nobody did.</p>
  ${embedded ? '' : `<div class="col gap8"><a class="btn p big full" href="#/c/${esc(v.code)}/ask">Ask for more proofs</a><button type="button" class="btn s big full" data-action="check-yourself">${ic('shield')}Check it yourself</button></div>`}`;
}

function notThere(title, text) {
  return { title, html: publicShell(`<div class="row sp reader-top">${logo('')}<span class="xs muted">Certificate</span></div><div class="card col gap12"><h1 class="h2">${title}</h1><p class="small muted">${text}</p></div>`) };
}

function certPage({ m, path, ui }) {
  const c = certByCode(m[1]);
  if (!c) return notThere('No certificate at this link', 'Check the link with the person who sent it. Certificate links look like passport.vin/c/7QK4-M2XD.');
  if (c.withdrawn) return notThere('This link was withdrawn', 'The person who shared it stopped this link showing the certificate. Nothing proven was erased; ask them for a new link.');
  if (ui.lastPath !== path) { c.opens = (c.opens || 0) + 1; c.lastOpenedAt = Date.now(); save(); }
  return { title: `Certificate · ${purposeOf(c.purpose).label}`, html: publicShell(certBody(readerView(c))) };
}

/* ---------- R2 Ask for more proofs ---------- */
function askPage({ m }) {
  const c = certByCode(m[1]);
  if (!c) return notThere('No certificate at this link', 'Ask the seller for a new link.');
  if (c.withdrawn) return notThere('This link was withdrawn', 'Nothing proven was erased. Ask the seller for a new link.');
  const st = S();
  if (!st.drafts.ask || st.drafts.ask.code !== c.code) { st.drafts.ask = { code: c.code, items: [], blocked: null }; save(); }
  const d = st.drafts.ask;
  const a = asset(c.assetId);
  const onCert = new Set(c.items.map((i) => i.claimId));
  const full = d.items.length >= MAX_ITEMS;
  const groups = GROUPS.map((g) => {
    const ids = Object.keys(Q).filter((id) => Q[id].group === g.id && !onCert.has(id));
    if (!ids.length) return '';
    const open = ['title', 'damage', 'service'].includes(g.id) || ids.some((id) => d.items.includes(id));
    return `<details class="group" ${open ? 'open' : ''}><summary class="gh"><span class="lbl ink">${esc(g.label)}</span><span class="xs muted">${ids.length}</span></summary>${ids.map((id) => {
      const on = d.items.includes(id);
      return `<div class="irow ${on ? 'on' : ''}"><span class="ctl"><input type="checkbox" id="ask-${id}" data-action="ask-tick" data-v="${id}" ${on ? 'checked' : ''}><span class="box ${full && !on ? 'dim' : ''}">${ic('check')}</span></span>
       <div><label class="q h4" for="ask-${id}">${esc(id === 'mileageUnder' ? `${Q[id].openLabel} a stated ceiling` : Q[id].label)}</label>${d.blocked === id ? '<div class="xs blocked" role="alert">Eight is the most. Untick one to add this.</div>' : ''}</div>
       <span>${on ? chip('c-info', 'Asking') : chip('c-neutral', 'Not on it yet')}</span></div>`;
    }).join('')}</details>`;
  }).join('');
  const make = d.items.length ? '<button type="button" class="btn p big full" data-action="ask-make">Make my request link</button>'
    : '<button type="button" class="btn p big full" data-action="blocked" aria-disabled="true" data-msg="Pick at least one item to ask for.">Make my request link</button>';
  return { title: 'Ask for more proofs', html: phoneShell({ tabs: false, back: `#/c/${c.code}`, backLabel: 'Certificate', right: '<span class="xs muted">No account needed</span>' }, `
  <div class="col gap8"><h1 class="h1">Ask the seller for more</h1><p class="small muted">Pick up to eight. You'll get a link to send to the seller. Nothing is sent from this page.</p></div>
  <div class="row sp wrap"><span class="small"><b>${esc(a.short)}</b> · ${esc(purposeOf(c.purpose).label)} certificate</span>${counter(d.items.length)}</div>
  <div class="group"><div class="gh"><span class="lbl ink">Already on this certificate</span><span class="xs muted">${c.items.length}</span></div><div class="irow locked"><span class="box on dim" aria-hidden="true">${ic('check')}</span><div class="small muted">${c.items.map((i) => esc(itemLabel(i.claimId, i.rung))).join(' · ')}</div><span></span></div></div>
  ${groups}${make}`) };
}

/* ---------- R2-2 The request link ---------- */
function readyPage({ m }) {
  const r = requestByCode(m[1]);
  if (!r) return notThere('No request at this link', 'Request links look like passport.vin/ask/R8T2-W6.');
  const c = S().certificates.find((x) => x.id === r.certificateId);
  return { title: 'Request ready', html: phoneShell({ tabs: false, back: c ? `#/c/${c.code}/ask` : '', backLabel: 'Items', right: '<span class="xs muted">No account needed</span>' }, `
  <div class="col gap8"><span class="stamp ok as-start">Request ready</span><h1 class="h1 mt8">Send this to the seller</h1><p class="small muted">It opens their certificate tool with your ${r.items.length === 1 ? 'item' : `${r.items.length} items`} already ticked. They decide whether to add ${r.items.length === 1 ? 'it' : 'them'}.</p></div>
  <div class="card col gap12"><div class="lbl">Your request</div>${r.items.map((id) => `<div class="row gap8 small">${ic('check')}${esc(Q[id].label)}</div>`).join('')}
   <div class="input mono small mt6" aria-label="Request link">passport.vin/ask/${esc(r.code)}</div></div>
  <div class="grid2 g10"><button type="button" class="btn p big" data-action="copy-link" data-v="#/requests/${r.id}">${ic('copy')}Copy link</button><button type="button" class="btn s big" data-action="share-link" data-v="#/requests/${r.id}">${ic('send')}Share…</button></div>
  <div class="note small">${ic('info')}<span>If the seller doesn't add an item, you'll just see it missing. No reason is given, by design.</span></div>
  <a class="btn g flush as-start" href="#/requests/${r.id}" data-action="as-seller" data-v="#/requests/${r.id}">What the seller sees (demo) ${ic('right')}</a>`) };
}

export const routes = [
  [/^\/c\/([\w-]+)$/, certPage],
  [/^\/c\/([\w-]+)\/ask$/, askPage],
  [/^\/ask\/([\w-]+)$/, readyPage]
];

export async function copyText(text, c, msg) {
  try { await navigator.clipboard.writeText(text); c.toast(msg); }
  catch { c.toast('Copying isn\'t allowed here. Select the link and copy it yourself.'); }
}
export const appLink = (hash) => `${location.origin}${location.pathname}${hash}`;

export const actions = {
  'check-yourself': (el, ev, c) => c.modal({
    title: 'Check it yourself',
    body: '<p>Each tick on this certificate is a proof kept in a public record. Anyone can check it with open tools, without an account and without asking us or the seller.</p><p class="small muted">This demo isn\'t connected to that record, so there is nothing to check here yet.</p>',
    buttons: [{ label: 'Close', cls: 'p', action: 'modal-close' }]
  }),
  'ask-tick': (el, ev, c) => {
    const d = S().drafts.ask;
    const id = el.dataset.v;
    d.blocked = null;
    if (el.checked) {
      if (d.items.length >= MAX_ITEMS) { el.checked = false; d.blocked = id; save(); c.rerender(); c.announce('Eight is the most. Untick one to add this.'); return; }
      d.items.push(id);
    } else d.items = d.items.filter((x) => x !== id);
    save(); c.rerender(); c.announce(`${d.items.length} of 8 chosen`);
  },
  'ask-make': (el, ev, c) => {
    const st = S();
    const d = st.drafts.ask;
    const cert = certByCode(d.code);
    const used = new Set(st.requests.map((r) => r.code));
    const k = used.has('R8T2-W6') ? (() => { let x; do x = newCode(4, 2); while (used.has(x)); return x; })() : 'R8T2-W6';
    st.requests.push({ id: rid('req'), code: k, assetId: cert.assetId, certificateId: cert.id, items: [...d.items], receivedAt: Date.now(), state: 'waiting' });
    st.drafts.ask = null;
    save();
    c.go(`#/ask/${k}`);
  },
  'copy-link': (el, ev, c) => copyText(appLink(el.dataset.v), c, 'Link copied. In the demo it opens this app\'s copy of the page.'),
  'share-link': async (el, ev, c) => {
    const url = appLink(el.dataset.v);
    if (navigator.share) { try { await navigator.share({ title: 'VINPassport', url }); } catch { /* cancelled */ } }
    else copyText(url, c, 'Sharing isn\'t available here, so the link was copied instead.');
  },
  'as-seller': (el, ev, c) => {
    const st = S();
    const r = st.requests.find((x) => x.id === el.dataset.v.split('/').pop());
    const a = r && st.assets.find((x) => x.id === r.assetId);
    st.viewAs = a && a.keeperId === 'p-jordan' ? 'owner' : 'trade';
    save();
    c.go(el.dataset.v);
  }
};
