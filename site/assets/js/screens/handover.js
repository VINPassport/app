/* O6 Hand over: Released, Waiting for the buyer, Completed (or Cancelled). Also the buyer's side (passport.vin/claim/...). */
import { esc, ic, proseDate, clock, code as newCode, rid } from '../lib.js';
import { S, save, asset, person, keeps, isOwner, logAction, writersFor, writerInfo, meId } from '../store.js';
import { desktopShell, phoneShell, publicShell, logo } from '../shells.js';
import { chip, qr } from '../parts.js';

const DAY = 86400000;
const current = (a) => S().handovers.filter((h) => h.assetId === a.id).sort((x, y) => y.at - x.at)[0] || null;
const SEED = (k) => [...k].reduce((n, ch) => n + ch.charCodeAt(0), 3);

function statusLine(state) {
  const steps = [['released', 'Released'], ['waiting', 'Waiting for buyer'], ['completed', 'Completed']];
  const idx = state === 'completed' ? 2 : state === 'released' ? 1 : -1;
  const parts = steps.map(([, l], i) => {
    const done = idx > i || state === 'completed';
    const on = idx === i && state !== 'completed';
    const cls = done ? 'c-ok' : on ? 'c-info' : 'c-neutral';
    return `<span class="chip ${cls}" ${on ? 'aria-current="step"' : ''}>${done ? ic('check') : ''}${l}</span>`;
  });
  return `<div class="statusline" aria-label="Hand over status">${parts.join(ic('chev'))}${state === 'cancelled' ? chip('c-sup', 'Cancelled', 'x') : '<span class="xs muted">or Cancelled</span>'}</div>`;
}

function body(a, h, owner) {
  const keeperName = writerInfo(a.keeperId).name;
  const gets = `<section class="card col gap8" aria-label="What changes"><div class="lbl">What the buyer gets</div><p class="small">The vehicle, its timeline and every certificate. Values recorded by you stay visible to the new keeper inside their account.</p><hr class="hr"><div class="lbl">What you keep</div><p class="small">Your records, still named as yours. You lose the right to record on this vehicle.</p></section>`;
  if (!h || h.state === 'cancelled') {
    return `${statusLine(h ? 'cancelled' : 'none')}<div class="split"><section class="card col gap16" aria-labelledby="ho-h"><h2 class="h2" id="ho-h">${h ? 'The last hand over was cancelled' : 'Release it to the buyer'}</h2>
     <p class="small">Releasing makes a claim link for the buyer. They sign in or create an account, then accept. Until they do, ${esc(keeperName)} stays the keeper.</p>
     <button type="button" class="btn p big as-start" data-action="ho-release" data-v="${a.id}">${ic('hand')}${h ? 'Release it again' : 'Release for hand over'}</button></section>${gets}</div>`;
  }
  if (h.state === 'completed') {
    return `${statusLine('completed')}<div class="split"><section class="card col gap12" aria-labelledby="ho-h"><h2 class="h2" id="ho-h">Handed over</h2><p class="small"><b>${esc(person(h.to).name)}</b> accepted on ${proseDate(h.doneAt)} at ${clock(h.doneAt)}. They are the keeper now.</p>
     <p class="small muted">Your records stay on this vehicle, named as yours. You can't add more.</p>${owner ? '<a class="btn s as-start" href="#/assets">Back to my assets</a>' : '<a class="btn s as-start" href="#/stock">Back to stock</a>'}</section>${gets}</div>`;
  }
  const left = Math.max(0, Math.ceil((h.at + 14 * DAY - Date.now()) / DAY));
  return `${statusLine('released')}<div class="split"><section class="card col gap16" aria-labelledby="ho-h"><h2 class="h2" id="ho-h">Released · waiting for the buyer</h2><p class="small">Send this claim link to the buyer. They sign in or create an account, then accept.</p>
   <div class="row wrap"><div class="input mono grow"><input readonly value="passport.vin/claim/${esc(h.code)}" aria-label="Claim link"></div><button type="button" class="btn p" data-action="copy-link" data-v="#/claim/${esc(h.code)}">${ic('copy')}Copy</button></div>
   <div class="row gap16 wrap top"><div class="qr">${qr(SEED(h.code), `QR code for passport.vin/claim/${h.code} (demo)`)}</div><div class="col gap8 small"><div><b>Released</b> ${proseDate(h.at)} ${clock(h.at)} by ${esc(person(h.by).name)}</div><div class="muted">Expires in ${left} ${left === 1 ? 'day' : 'days'} if not accepted</div>
    <button type="button" class="btn d as-start" data-action="ho-cancel" data-v="${h.id}">Cancel hand over</button><a class="btn g flush as-start" href="#/claim/${esc(h.code)}">What the buyer sees (demo) ${ic('right')}</a></div></div></section>${gets}</div>`;
}

function page({ m }) {
  const a = asset(m[1]);
  const owner = isOwner();
  const h = a && current(a);
  if (!a || (!keeps(a) && !(h && h.state === 'completed' && h.from === (owner ? 'p-jordan' : 'biz-brightmere')))) {
    const b = '<h1 class="h1">Not in your account</h1><p class="muted">You can only hand over vehicles you keep.</p>';
    return { title: 'Hand over', html: owner ? phoneShell({ tab: 'assets' }, b) : desktopShell({ kind: 'trade', nav: 'stock' }, b) };
  }
  const lead = 'The buyer becomes the keeper. You keep what you recorded; you can\'t add more.';
  if (owner) {
    return { title: 'Hand over', html: phoneShell({ tabs: false, back: keeps(a) ? `#/assets/${a.id}` : '#/assets', backLabel: keeps(a) ? a.short : 'My assets' }, `<div class="col gap8"><div class="lbl">${esc(a.short)}</div><h1 class="h1">Hand over to the buyer</h1><p class="small muted">${lead}</p></div>${body(a, h, true)}`) };
  }
  return { title: 'Hand over', html: desktopShell({ kind: 'trade', nav: 'stock' }, `
  <nav class="crumbs" aria-label="Breadcrumb"><a href="#/stock">Stock</a> / ${keeps(a) ? `<a href="#/assets/${a.id}">${esc(a.short)}</a>` : esc(a.short)} / Hand over</nav>
  <div class="pagehead"><div class="col gap4"><h1 class="h1">Hand over to the buyer</h1><p class="muted">${lead}</p></div></div>${body(a, h, false)}`) };
}

/* ---------- the buyer's side ---------- */
function claim({ m }) {
  const h = S().handovers.find((x) => x.code === m[1].toUpperCase());
  const top = `<div class="row sp reader-top">${logo('')}<span class="xs muted">Hand over</span></div>`;
  const gone = (t, s) => ({ title: 'Hand over', html: publicShell(`${top}<div class="card col gap12"><h1 class="h2">${t}</h1><p class="small muted">${s}</p></div>`) });
  if (!h) return gone('No hand over at this link', 'Ask the seller for a new link.');
  if (h.state === 'cancelled') return gone('This hand over was cancelled', 'The seller cancelled it. Ask them for a new link.');
  if (Date.now() > h.at + 14 * DAY && h.state !== 'completed') return gone('This link has expired', 'Claim links last 14 days. Ask the seller to release it again.');
  const a = asset(h.assetId);
  const buyer = person(h.to);
  if (h.state === 'completed') return gone('Handed over', `${esc(buyer.name)} is the keeper of the ${esc(a.name)} now.`);
  return { title: 'Hand over', html: publicShell(`${top}
  <div class="col gap8"><div class="lbl">From ${esc(writerInfo(h.from).name)}</div><h1 class="h1">Become the keeper of the ${esc(a.name)}</h1><p class="small muted">Accept to take over its passport. Nothing is paid here.</p></div>
  <div class="card col gap12"><div class="kv"><span class="small muted">Vehicle</span><span class="small mono">${esc(a.identifier)}</span></div><div class="kv"><span class="small muted">You get</span><span class="small">Its timeline, every certificate, and the values recorded on it, inside your account</span></div>
   <div class="kv"><span class="small muted">The seller keeps</span><span class="small">Their records, still named as theirs. They can't add more.</span></div></div>
  <div class="note small">${ic('info')}<span>You sign in or create an account to accept. In the demo, the button stands in for that.</span></div>
  <button type="button" class="btn p big full" data-action="ho-accept" data-v="${esc(h.code)}">Accept as ${esc(buyer.name)}</button>`) };
}

export const routes = [[/^\/assets\/([\w-]+)\/handover$/, page], [/^\/claim\/([\w-]+)$/, claim]];

export const actions = {
  'ho-release': (el, ev, c) => {
    const st = S();
    const a = asset(el.dataset.v);
    const used = new Set(st.handovers.map((h) => h.code));
    const k = used.has('6WXN-QQ3R') ? (() => { let x; do x = newCode(); while (used.has(x)); return x; })() : '6WXN-QQ3R';
    const from = a.keeperId;
    st.handovers.push({ id: rid('h'), code: k, assetId: a.id, from, by: meId(), to: from === 'p-jordan' ? 'p-sam' : 'p-jordan', at: Date.now(), state: 'released' });
    logAction('Released a vehicle for hand over', { assetId: a.id, kind: 'people', result: 'ok' });
    save(); c.rerender(); c.toast('Released. Send the claim link to the buyer.');
  },
  'ho-cancel': (el, ev, c) => c.modal({
    title: 'Cancel this hand over?',
    body: '<p>The claim link stops working. You stay the keeper, and you can release it again later.</p>',
    buttons: [{ label: 'Keep it open', action: 'modal-close' }, { label: 'Cancel hand over', cls: 'd', action: 'ho-cancel-confirm', v: el.dataset.v }]
  }),
  'ho-cancel-confirm': (el, ev, c) => {
    const h = S().handovers.find((x) => x.id === el.dataset.v);
    if (h) { h.state = 'cancelled'; logAction('Cancelled a hand over', { assetId: h.assetId, kind: 'people' }); save(); }
    c.closeModal(); c.toast('Hand over cancelled.');
  },
  'ho-accept': (el, ev, c) => {
    const st = S();
    const h = st.handovers.find((x) => x.code === el.dataset.v);
    if (!h || h.state !== 'released') return;
    const a = asset(h.assetId);
    const newKeeper = h.to === 'p-sam' ? 'biz-brightmere' : h.to;
    for (const w of writersFor(a)) if (w.writerId === h.from && w.status === 'active') { w.status = 'withdrawn'; w.withdrawnAt = Date.now(); w.role = 'Former keeper'; }
    a.writers.push({ writerId: newKeeper, role: newKeeper === 'biz-brightmere' ? 'Keeper (stock)' : 'Keeper', since: Date.now(), status: 'active' });
    a.keeperId = newKeeper;
    a.handedOver = false;
    h.state = 'completed';
    h.doneAt = Date.now();
    st.viewAs = newKeeper === 'p-jordan' ? 'owner' : 'trade';
    save();
    c.toast(`Done. ${person(h.to).name} is the keeper now.`);
    c.go(`#/assets/${a.id}`);
  }
};
