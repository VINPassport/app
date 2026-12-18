/* O5 People: who may record on an asset. Withdrawing someone keeps what they wrote, marked as theirs.
   Also the invited professional's side of the link (passport.vin/join/...). */
import { esc, ic, dataDate, proseDate, plural, code as newCode } from '../lib.js';
import { S, save, asset, biz, keeps, isOwner, logAction, writersFor, writerInfo } from '../store.js';
import { start } from '../jobs.js';
import { desktopShell, phoneShell, publicShell, logo } from '../shells.js';
import { chip, writer } from '../parts.js';

const MAY = ['Readings', 'Services', 'Inspections', 'Repairs'];
const statusChip = (w) => (w.status === 'active' ? chip('c-ok', 'Active', 'check') : w.status === 'invited' ? chip('c-np', 'Invite sent') : chip('c-sup', `Withdrawn ${dataDate(w.withdrawnAt).slice(0, 6)}`));
const recordCount = (a, id) => S().records.filter((r) => r.assetId === a.id && r.writer === id && r.state !== 'refused').length;
const inviteDraft = (a) => {
  const st = S();
  if (!st.drafts.invite || st.drafts.invite.assetId !== a.id) {
    const first = candidates(a)[0];
    st.drafts.invite = { assetId: a.id, who: first ? first.id : '', may: ['Readings', 'Services'] };
  }
  return st.drafts.invite;
};
const candidates = (a) => S().businesses.filter((b) => b.verified && ['workshop', 'surveyor', 'dealership'].includes(b.kind) && b.id !== a.keeperId
  && !writersFor(a).some((w) => w.writerId === b.id && w.status !== 'withdrawn'));

function action(a, w) {
  if (w.writerId === a.keeperId) return '<span class="xs muted">Keeper</span>';
  if (w.status === 'invited') return `<button type="button" class="btn g xs" data-action="copy-link" data-v="#/join/${esc(w.code)}">${ic('copy')}Copy invite link</button>`;
  if (w.status === 'active') return `<button type="button" class="btn d xs" data-action="writer-withdraw" data-v="${esc(w.writerId)}">Withdraw<span class="sr"> ${esc(writerInfo(w.writerId).name)}</span></button>`;
  return '<span class="xs muted">Its records stay, marked as theirs</span>';
}

function inviteCard(a) {
  const d = inviteDraft(a);
  const list = candidates(a);
  const pending = writersFor(a).filter((w) => w.status === 'invited');
  const lastLink = pending.length ? pending[pending.length - 1] : null;
  if (!list.length) return `<section class="card col gap12" id="invite" aria-labelledby="inv-h"><h2 class="lbl" id="inv-h">Invite a professional</h2><p class="small muted">Every verified business in the demo already records here or has an invite.</p>${lastLink ? linkRow(lastLink) : ''}</section>`;
  return `<section class="card col gap12" id="invite" aria-labelledby="inv-h"><h2 class="lbl" id="inv-h">Invite a professional</h2>
   <div class="field"><label for="inv-who">Who</label><select class="select full" id="inv-who" data-action="invite-who">${list.map((b) => `<option value="${b.id}" ${d.who === b.id ? 'selected' : ''}>${esc(b.name)} · ${esc(b.kindLabel)} · verified</option>`).join('')}</select></div>
   <div class="field"><span class="flabel" id="may-l">They may record</span><div class="ladder" role="group" aria-labelledby="may-l">${MAY.map((m) => `<button type="button" class="rung" aria-pressed="${d.may.includes(m)}" data-action="invite-may" data-v="${m}">${m}</button>`).join('')}</div></div>
   ${d.may.length ? `<button type="button" class="btn p as-start" data-action="invite-make">${ic('link')}Make the invite link</button>` : '<button type="button" class="btn p as-start" data-action="blocked" aria-disabled="true" data-msg="Pick at least one kind of record.">Make the invite link</button>'}
   ${lastLink ? linkRow(lastLink) : ''}</section>`;
}
const linkRow = (w) => `<div class="col gap8"><div class="xs muted">Invite for ${esc(writerInfo(w.writerId).name)}</div><div class="row wrap"><div class="input mono small grow"><input readonly value="passport.vin/join/${esc(w.code)}" aria-label="Invite link"></div><button type="button" class="btn s" data-action="copy-link" data-v="#/join/${esc(w.code)}">${ic('copy')}Copy</button></div></div>`;

function page({ m }) {
  const a = asset(m[1]);
  const owner = isOwner();
  if (!a || !keeps(a)) {
    const body = '<h1 class="h1">Not in your account</h1><p class="muted">You can only manage people on vehicles you keep.</p>';
    return { title: 'People', html: owner ? phoneShell({ tab: 'assets' }, body) : desktopShell({ kind: 'trade', nav: 'stock' }, body) };
  }
  const ws = writersFor(a);
  const see = '<section class="card col gap8" aria-label="What they can see"><div class="lbl">What they can see</div><p class="small">Only what they record and the vehicle\'s identity. Values others recorded stay hidden from them.</p></section>';
  const lead = 'Each records under their own name. Withdrawing someone keeps what they wrote, marked as theirs.';
  if (owner) {
    const cards = ws.map((w) => `<div class="card tight col gap8"><div class="row sp wrap">${writer(w.writerId)}${statusChip(w)}</div><div class="xs muted">${esc(w.role)} · since ${proseDate(w.since)} · ${plural(recordCount(a, w.writerId), 'record')}${w.may ? ` · may record ${esc(w.may.join(', ').toLowerCase())}` : ''}</div>${w.writerId === a.keeperId ? '' : `<div>${action(a, w)}</div>`}</div>`).join('');
    return { title: 'People', html: phoneShell({ tabs: false, back: `#/assets/${a.id}`, backLabel: a.short }, `
     <div class="col gap8"><div class="lbl">${esc(a.short)}</div><h1 class="h1">Who may record</h1><p class="small muted">${lead}</p></div>${cards}${inviteCard(a)}${see}`) };
  }
  const rows = ws.map((w) => `<tr><th scope="row">${writer(w.writerId)}</th><td class="small">${esc(w.role)}</td><td class="mono small">${dataDate(w.since)}</td><td class="num">${recordCount(a, w.writerId)}</td><td>${statusChip(w)}</td><td class="ta-r">${action(a, w)}</td></tr>`).join('');
  return { title: 'People', html: desktopShell({ kind: 'trade', nav: 'stock' }, `
  <nav class="crumbs" aria-label="Breadcrumb"><a href="#/stock">Stock</a> / <a href="#/assets/${a.id}">${esc(a.short)}</a> / People</nav>
  <div class="pagehead"><div class="col gap4"><h1 class="h1">Who may record on this vehicle</h1><p class="muted">${lead}</p></div><a class="btn p" href="#/assets/${a.id}/people" data-action="focus-invite">${ic('link')}Invite a professional</a></div>
  <table class="tbl"><caption class="sr">Writers</caption><thead><tr><th scope="col">Writer</th><th scope="col">Role</th><th scope="col">Since</th><th scope="col" class="num">Records</th><th scope="col">Status</th><th scope="col"><span class="sr">Action</span></th></tr></thead><tbody>${rows}</tbody></table>
  <div class="grid2">${inviteCard(a)}${see}</div>`) };
}

/* ---------- the professional's side: passport.vin/join/CODE ---------- */
function join({ m }) {
  const st = S();
  let found = null;
  for (const a of st.assets) for (const w of a.writers || []) if (w.code === m[1].toUpperCase()) found = { a, w };
  const top = `<div class="row sp reader-top">${logo('')}<span class="xs muted">Invitation</span></div>`;
  if (!found) return { title: 'Invitation', html: publicShell(`${top}<div class="card col gap12"><h1 class="h2">No invitation at this link</h1><p class="small muted">Ask the keeper for a new link.</p></div>`) };
  const { a, w } = found;
  const b = biz(w.writerId);
  const keeper = writerInfo(a.keeperId).name;
  if (w.status !== 'invited') {
    return { title: 'Invitation', html: publicShell(`${top}<div class="card col gap12"><h1 class="h2">${w.status === 'active' ? 'Invitation accepted' : 'This invitation was withdrawn'}</h1><p class="small muted">${w.status === 'active' ? `${esc(b.name)} records on the ${esc(a.name)} under its own name.` : 'Ask the keeper for a new link.'}</p></div>`) };
  }
  return { title: 'Invitation', html: publicShell(`${top}
  <div class="col gap8"><div class="lbl">For ${esc(b.name)}</div><h1 class="h1">Record on the ${esc(a.name)}</h1><p class="small muted">${esc(keeper)} invites you to record on this vehicle under your own name.</p></div>
  <div class="card col gap12"><div class="kv"><span class="small muted">Vehicle</span><span class="small mono">${esc(a.identifier)}</span></div><div class="kv"><span class="small muted">You may record</span><span class="small">${esc((w.may || []).join(', '))}</span></div>
   <div class="kv"><span class="small muted">You will see</span><span class="small">The vehicle's identity and what you record. Nothing else.</span></div></div>
  <div class="note small">${ic('info')}<span>You sign in as ${esc(b.name)} to accept. In the demo, the button stands in for that.</span></div>
  <button type="button" class="btn p big full" data-action="join-accept" data-v="${esc(w.code)}">Accept as ${esc(b.name)}</button>
  <button type="button" class="btn s big full" data-action="join-decline" data-v="${esc(w.code)}">Decline</button>`) };
}

export const routes = [[/^\/assets\/([\w-]+)\/people$/, page], [/^\/join\/([\w-]+)$/, join]];

function findInvite(codeText) {
  for (const a of S().assets) for (const w of a.writers || []) if (w.code === codeText) return { a, w };
  return null;
}

export const actions = {
  'focus-invite': (el, ev) => { const t = document.getElementById('inv-who'); if (t) { t.focus(); t.scrollIntoView({ block: 'center' }); } },
  'invite-who': (el, ev, c) => { const a = asset(S().drafts.invite.assetId); inviteDraft(a).who = el.value; save(); },
  'invite-may': (el, ev, c) => {
    const d = S().drafts.invite;
    d.may = d.may.includes(el.dataset.v) ? d.may.filter((x) => x !== el.dataset.v) : [...d.may, el.dataset.v];
    d.may.sort((x, y) => MAY.indexOf(x) - MAY.indexOf(y));
    save(); c.rerender();
  },
  'invite-make': (el, ev, c) => {
    const st = S();
    const d = st.drafts.invite;
    const a = asset(d.assetId);
    const used = new Set(st.assets.flatMap((x) => (x.writers || []).map((w) => w.code)).filter(Boolean));
    const k = used.has('KL4Q-77TX') ? (() => { let x; do x = newCode(); while (used.has(x)); return x; })() : 'KL4Q-77TX';
    const b = biz(d.who);
    writersFor(a).push({ writerId: d.who, role: b.kindLabel, since: Date.now(), status: 'invited', code: k, may: [...d.may] });
    logAction(`Invited ${b.name}`, { assetId: a.id, kind: 'people', result: 'ok' });
    st.drafts.invite = null;
    save(); c.rerender(); c.toast('Invite link made. Copy it and send it to them.');
  },
  'writer-withdraw': (el, ev, c) => c.modal({
    title: `Withdraw ${writerInfo(el.dataset.v).name}?`,
    body: '<p>They can\'t add more records to this vehicle. What they wrote stays on record, marked as theirs.</p>',
    buttons: [{ label: 'Keep them', action: 'modal-close' }, { label: 'Withdraw', cls: 'd', action: 'writer-withdraw-confirm', v: el.dataset.v }]
  }),
  'writer-withdraw-confirm': (el, ev, c) => {
    const m = location.hash.match(/assets\/([\w-]+)\/people/);
    const a = m && asset(m[1]);
    const w = a && writersFor(a).find((x) => x.writerId === el.dataset.v && x.status === 'active');
    if (w) { w.status = 'withdrawn'; w.withdrawnAt = Date.now(); logAction(`Withdrew ${writerInfo(w.writerId).name}`, { assetId: a.id, kind: 'people' }); save(); }
    c.closeModal(); c.toast('Withdrawn. Their records stay, marked as theirs.');
  },
  'join-accept': (el, ev, c) => {
    const f = findInvite(el.dataset.v);
    if (!f) return;
    f.w.status = 'active';
    f.w.since = Date.now();
    /* A record the owner asked this business to sign now seals under its name. */
    for (const r of S().records) {
      if (r.assetId === f.a.id && r.state === 'awaiting' && r.writer === f.w.writerId) {
        r.state = 'sealing';
        r.at = Date.now();
        start({ kind: 'record', label: `${f.a.short} · ${(r.title || r.kind).toLowerCase()}`, sub: `Recorded by ${biz(f.w.writerId).name}`, assetId: f.a.id, scope: f.a.keeperId === 'p-jordan' ? 'owner' : 'trade', onDone: { t: 'record', id: r.id, unlock: { odometerReadRecently: 'ready' } } });
      }
    }
    save(); c.rerender(); c.toast('Accepted. You can record on this vehicle now.');
  },
  'join-decline': (el, ev, c) => {
    const f = findInvite(el.dataset.v);
    if (!f) return;
    f.w.status = 'withdrawn';
    f.w.withdrawnAt = Date.now();
    save(); c.rerender(); c.toast('Declined. The keeper sees that you said no.');
  }
};

