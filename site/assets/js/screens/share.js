/* C2 Share a certificate (trade, desktop): link, QR, print, opens, withdraw, and a live preview of the reader's page. */
import { esc, ic, proseDate, ago } from '../lib.js';
import { S, save, asset, person, certById, isOwner } from '../store.js';
import { purposeOf } from '../data.js';
import { desktopShell } from '../shells.js';
import { chip, qr, qrCells, certStatus } from '../parts.js';
import { readerView, certBody, appLink } from './reader.js';
import { ownerSharePage } from './owner.js';

const SEED = (c) => [...c.code].reduce((n, ch) => n + ch.charCodeAt(0), 0);

function page({ m }) {
  const c = certById(m[1]);
  if (c && isOwner()) return ownerSharePage(c);
  if (!c) return { title: 'Not found', html: desktopShell({ kind: 'trade', nav: 'certificates' }, '<h1 class="h1">No certificate here</h1><p class="muted"><a href="#/stock">Back to stock</a></p>') };
  const a = asset(c.assetId);
  const p = purposeOf(c.purpose).label;
  const maker = person(c.madeBy);
  const link = `passport.vin/c/${c.code}`;
  const withdrawn = c.withdrawn;
  return { title: `Share · ${p}`, html: desktopShell({ kind: 'trade', nav: c.requestId ? 'requests' : 'certificates' }, `
  <nav class="crumbs" aria-label="Breadcrumb"><a href="#/assets/${a.id}">${esc(a.short)}</a> / <a href="#/assets/${a.id}?tab=certificates">Certificates</a> / ${esc(p)}</nav>
  <div class="pagehead"><div class="col gap4"><h1 class="h1">Share the certificate</h1><p class="muted">${esc(p)} · ${c.items.length} items · made ${proseDate(c.madeAt)} by ${esc(maker ? maker.name : '')}</p></div>
   ${certStatus(c, true)}</div>
  <div class="share-grid"><div class="col gap16">
   <div class="card col gap16"><div class="lbl" id="link-l">Link</div><div class="row wrap"><div class="input mono s16 grow"><input readonly value="${esc(link)}" aria-labelledby="link-l" ${withdrawn ? 'disabled' : ''}></div>
    ${withdrawn ? '' : `<button type="button" class="btn p" data-action="copy-link" data-v="#/c/${esc(c.code)}">${ic('copy')}Copy link</button>`}</div>
    <p class="small muted">${withdrawn ? 'This link no longer shows the certificate. The proofs behind it stay on record.' : 'Anyone with the link can read it. No account needed. You can withdraw it at any time.'}</p></div>
   <div class="grid2"><div class="card col gap12 center"><div class="lbl">QR code</div><div class="qr">${qr(SEED(c), `QR code for ${link} (demo)`)}</div>
     <div class="row gap8"><button type="button" class="btn s" data-action="qr-png" data-v="${c.id}">${ic('download')}PNG</button><button type="button" class="btn s" data-action="qr-svg" data-v="${c.id}">${ic('download')}SVG</button></div><p class="xs muted">Demo picture: it encodes nothing yet.</p></div>
    <div class="card col gap12"><div class="lbl">Printable page</div><p class="small">A4 with the QR and every item, for the windscreen or the sale folder.</p><button type="button" class="btn s as-start" data-action="not-yet" data-msg="The printable page comes in a later step of the demo.">${ic('print')}Print</button>
     <hr class="hr"><div class="lbl">Shared with</div><div class="small">${c.opens ? `Link opened <b>${c.opens} ${c.opens === 1 ? 'time' : 'times'}</b> · last ${ago(c.lastOpenedAt)}` : 'Not opened yet'}</div>
     ${withdrawn ? '' : `<button type="button" class="btn d as-start" data-action="withdraw" data-v="${c.id}">Withdraw link</button>`}</div></div></div>
  <div class="col gap8"><div class="lbl">Exactly what a reader sees</div><div class="reader-preview" inert><div class="reader">${certBody(readerView(c), true)}</div></div>
   ${withdrawn ? '' : `<a class="btn g flush" href="#/c/${esc(c.code)}">Open the reader view ${ic('right')}</a>`}</div></div>`) };
}

function download(name, blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const routes = [[/^\/certificates\/([\w-]+)\/share$/, page]];

export const actions = {
  withdraw: (el, ev, c) => c.modal({
    title: 'Withdraw this link?',
    body: '<p>The link stops showing the certificate. Anyone who opens it sees that it was withdrawn.</p><p class="small muted">The proofs behind it stay on record, and you can make a new certificate at any time.</p>',
    buttons: [{ label: 'Keep the link', action: 'modal-close' }, { label: 'Withdraw link', cls: 'd', action: 'withdraw-confirm', v: el.dataset.v }]
  }),
  'withdraw-confirm': (el, ev, c) => {
    const cert = certById(el.dataset.v);
    if (cert) { cert.withdrawn = true; save(); }
    c.closeModal();
    c.toast('Link withdrawn.');
  },
  'qr-svg': (el) => {
    const cert = certById(el.dataset.v);
    const svg = qr(SEED(cert), `QR code (demo) for passport.vin/c/${cert.code}`).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500" ');
    download(`vinpassport-${cert.code}-demo.svg`, new Blob([svg], { type: 'image/svg+xml' }));
  },
  'qr-png': (el) => {
    const cert = certById(el.dataset.v);
    const { n, cells, finders } = qrCells(SEED(cert));
    const px = 20, pad = 2, size = (n + pad * 2) * px;
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    const g = canvas.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, size, size);
    const box = (x, y, w, colour) => { g.fillStyle = colour; g.fillRect((x + pad) * px, (y + pad) * px, w * px, w * px); };
    cells.forEach(([x, y]) => box(x, y, 1, '#0f1c35'));
    finders.forEach(([x, y]) => { box(x, y, 7, '#0f1c35'); box(x + 1, y + 1, 5, '#ffffff'); box(x + 2, y + 2, 3, '#0f1c35'); });
    canvas.toBlob((b) => b && download(`vinpassport-${cert.code}-demo.png`, b), 'image/png');
  }
};

export { appLink };
