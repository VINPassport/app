/* C3 Buyer requests (trade). A request reaches the dealer only when a buyer sends the link. */
import { esc, ic, whenShort, plural } from '../lib.js';
import { S, save, asset, requestById, keeps, isOwner, logAction, staleUntil } from '../store.js';
import { Q } from '../data.js';
import { desktopShell, phoneShell } from '../shells.js';
import { chip, STATE } from '../parts.js';

const STATUS = {
  waiting: () => chip('c-np', 'Waiting for you'),
  accepted: () => chip('c-ok', 'Answered', 'check'),
  declined: () => chip('c-sup', 'Declined'),
  forwarded: () => chip('c-info', 'Forwarded')
};

function page({ m }) {
  const st = S();
  const list = st.requests.filter((r) => keeps(asset(r.assetId))).sort((a, b) => (a.state === 'waiting') - (b.state === 'waiting') || new Date(a.receivedAt) - new Date(b.receivedAt)).reverse();
  const shell = (body) => (isOwner() ? phoneShell({ tab: 'certificates', back: '#/certificates', backLabel: 'Certificates' }, `<div class="col gap16">${body}</div>`) : desktopShell({ kind: 'trade', nav: 'requests' }, body));
  const head = '<div class="pagehead"><div class="col gap4"><h1 class="h1">Buyer requests</h1><p class="muted">Requests arrive when a buyer sends you a link. Nothing reaches you otherwise.</p></div></div>';
  if (!list.length) return { title: 'Buyer requests', html: shell(`${head}<div class="card col gap8 center"><p class="h4">No requests yet.</p><p class="small muted">When a buyer asks for more proofs, their request shows here.</p></div>`) };
  const sel = (m[1] && list.find((r) => r.id === m[1])) || list.find((r) => r.state === 'waiting') || list[0];
  const rows = list.map((r) => {
    const a = asset(r.assetId);
    return `<a class="opt colm" href="#/requests/${r.id}" ${r.id === sel.id ? 'aria-current="true"' : ''}><span class="row sp"><b>${esc(a.short)}</b><span class="xs muted">${r.state === 'waiting' ? whenShort(r.receivedAt) : `${whenShort(r.receivedAt)} · ${r.state === 'accepted' ? 'answered' : r.state}`}</span></span><span class="small muted">${plural(r.items.length, 'item')} · from a passport.vin/ask link</span></a>`;
  }).join('');
  const a = asset(sel.assetId);
  const itemRows = sel.items.map((id) => {
    const s0 = a.items ? a.items[id] : 'needs';
    const s = (s0 === 'ready' || s0 === 'proven') && staleUntil(a, id) ? 'old' : s0;
    const right = s === 'ready' ? '<span class="small muted">Can be proven now</span>'
      : s === 'proven' ? '<span class="small muted">Already proven</span>'
        : s === 'needs' || s === 'old' ? `<span class="row gap8 end wrap"><a class="btn s xs" href="#/assets/${a.id}/records/new">Record it now</a><a class="btn g xs" href="#/assets/${a.id}/people">Forward to Kestrel Lane Autoworks</a></span>`
          : s === 'na' ? '<span class="small muted">Doesn\'t fit this vehicle</span>' : '<span class="small muted">The record doesn\'t support this</span>';
    return `<tr><th scope="row"><b>${esc(Q[id].label)}</b></th><td>${STATE[s]()}</td><td class="ta-r pad">${right}</td></tr>`;
  }).join('');
  const actions = sel.state === 'waiting'
    ? `<div class="row wrap"><button type="button" class="btn p big" data-action="request-accept" data-v="${sel.id}">Accept · open with items ticked</button><a class="btn s big" href="#/assets/${a.id}/people">${ic('send')}Forward to the workshop</a><button type="button" class="btn d big" data-action="request-decline" data-v="${sel.id}">Decline</button></div>`
    : sel.answerCertId ? `<a class="btn s as-start" href="#/certificates/${sel.answerCertId}/share">Open the certificate made for this request ${ic('right')}</a>` : '';
  return { title: 'Buyer requests', html: shell(`${head}
  <div class="req-grid"><nav class="col gap8" aria-label="Requests">${rows}</nav>
  <div class="card col gap16 p24"><div class="row sp top wrap"><div><div class="lbl">Request ${esc(sel.code)} · ${esc(a.name)}</div><h2 class="h2 mt4">A buyer asks for ${sel.items.length === 1 ? '1 more item' : `${sel.items.length} more items`}</h2></div>${STATUS[sel.state]()}</div>
   <table class="tbl req"><caption class="sr">Items asked for</caption><thead><tr><th scope="col">Item asked for</th><th scope="col">State on this vehicle</th><th scope="col"><span class="sr">Action</span></th></tr></thead><tbody>${itemRows}</tbody></table>
   ${actions}
   <div class="note">${ic('eyeoff')}<div class="small">If you decline, the buyer sees no reason. A declined item and an item that isn't true look the same to them, by design.</div></div></div></div>`) };
}

export const routes = [[/^\/requests(?:\/([\w-]+))?$/, page]];

export const actions = {
  'request-accept': (el, ev, c) => { S().drafts.cert = null; save(); c.go(`#/certificates/new/4?request=${el.dataset.v}`); },
  'request-decline': (el, ev, c) => c.modal({
    title: 'Decline this request?',
    body: '<p>The buyer sees no reason. To them, a declined item looks the same as an item that isn\'t true.</p>',
    buttons: [{ label: 'Keep it', action: 'modal-close' }, { label: 'Decline', cls: 'd', action: 'request-decline-confirm', v: el.dataset.v }]
  }),
  'request-decline-confirm': (el, ev, c) => {
    const r = requestById(el.dataset.v);
    if (r) { r.state = 'declined'; if (!isOwner()) logAction('Declined a buyer request', { assetId: r.assetId, kind: 'request' }); save(); }
    c.closeModal();
    c.toast('Request declined.');
  }
};
