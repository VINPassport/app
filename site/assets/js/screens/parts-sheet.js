/* The living parts sheet: every part with every state. Only with ?dev in the address. */
import { ic, nf } from '../lib.js';
import { demoBanner, logo } from '../shells.js';
import { chip, grade, src, writerChip, STATE, ps, tick, counter, odoPhoto, platePhoto, atype } from '../parts.js';
import { notFound } from './later.js';

const vchip = (s) => ({ 'Not started': chip('c-neutral', 'Not started'), 'In review': chip('c-info', 'In review', 'clock'), 'Action needed': chip('c-np', 'Action needed', 'alert'), Verified: chip('c-ok', 'Verified', 'check'), Revoked: chip('c-bad', 'Revoked', 'x') }[s]);
const brow = (s) => ({ Valid: chip('c-info', 'Valid'), Refused: chip('c-bad', 'Refused', 'x'), Rehearsed: chip('c-neutral', 'Rehearsed', 'check'), Written: chip('c-ok', 'Written', 'check'), 'Already registered': chip('c-sup', 'Already registered') }[s]);

function sheet({ q }) {
  if (!q.has('dev')) return notFound();
  const swatches = [['paper', '#f5f0e6', 'Page'], ['paper-deep', '#eae2d2', 'Side panel, table head'], ['paper-raised', '#fbf8f2', 'Cards, forms'], ['ink', '#0f1c35', 'Text'], ['passport-blue', '#004bb0', 'Main actions'], ['verified', '#1d6b4b', 'Proven'], ['not-proven', '#8a5a0b', 'Not proven, waiting'], ['refused', '#a33a1f', 'Refused, revoked']];
  return { title: 'Parts sheet', html: `${demoBanner()}<main id="main" class="content parts" tabindex="-1">
  <div class="row sp top wrap"><div>${logo('')}<h1 class="h1 mt12">Parts sheet</h1><p class="muted">Every shared part with every state. Each status carries its word; colour is never alone.</p></div></div>
  <div class="grid2">
  <section class="card col gap12"><h2 class="h3">Proof status</h2><div class="row wrap gap8">${ps('prep', { detail: '22 of 55.4 MB' })}${ps('seal', { t: 18, range: '42 to 49 s' })}${ps('send')}${ps('ok')}${ps('ref')}${ps('wait')}</div>
   <p class="xs muted">Sealing shows elapsed time and the usual range, never a percentage. Two more: ${ps('sub')} ${ps('pub')}</p>
   <table class="tbl small"><caption class="sr">Measured times</caption><thead><tr><th scope="col">Action</th><th scope="col">Laptop</th><th scope="col">Phone</th><th scope="col">Connector</th></tr></thead><tbody><tr><th scope="row">Register an asset</th><td>25 s</td><td>37 s</td><td>2 to 3 s</td></tr><tr><th scope="row">One value or simple claim</th><td>42 to 49 s</td><td>71 s</td><td>2.6 to 3.7 s</td></tr><tr><th scope="row">Comparison claim</th><td>89 s</td><td>141 s</td><td>3.7 to 5.5 s</td></tr></tbody></table></section>
  <section class="card col gap12"><h2 class="h3">Grade badge · source level · writer</h2><div class="row wrap gap8">${grade('declared')}${grade('checked', 'against: inspection history')}${grade('inspected', 'Brightmere Motors')}</div><p class="xs muted">Neutral on purpose: Declared is not an error.</p>
   <div class="row wrap gap16">${src('owner')}${src('trade')}${src('official')}</div>
   <div class="row wrap gap8">${writerChip({ name: 'Brightmere Motors', biz: true, verified: true })}${writerChip({ name: 'Jordan Vale', biz: false })}${writerChip({ name: 'Owner statement', biz: false })}${writerChip({ name: 'Unverified business', biz: true, verified: false })}</div></section>
  <section class="card col gap12"><h2 class="h3">Item state (owner side only)</h2><div class="row wrap gap8">${STATE.ready()}${STATE.proven()}${STATE.needs()}${STATE.na()}${STATE.old()}${STATE.cannot()}</div><p class="xs muted">A reader sees only a tick or "Not proven". "Cannot be shown" never leaves the account.</p>
   <h2 class="h3 mt6">Reader item</h2><div class="row gap16 wrap"><span class="row gap8">${tick('proven')}<span class="small">Proven</span></span><span class="row gap8">${tick('np')}<span class="small">Not proven</span></span><span class="row gap8">${tick('pub')}<span class="small">Being published</span></span></div></section>
  <section class="card col gap12"><h2 class="h3">Verification chip · batch row</h2><div class="row wrap gap8">${['Not started', 'In review', 'Action needed', 'Verified', 'Revoked'].map(vchip).join('')}</div><div class="row wrap gap8">${['Valid', 'Refused', 'Rehearsed', 'Written', 'Already registered'].map(brow).join('')}</div></section>
  <section class="card col gap12"><h2 class="h3">Identifier field</h2><div class="input mono s16">WVGZZZE2Z</div><span class="help">9 of 17 · keep going</span><div class="input mono s16 ok">WVGZZZE2ZSP004821${chip('c-ok', '17 of 17', 'check')}</div><div class="input mono s16 err">WVWZZZAUZKWO1234</div><span class="help err">"O" can't appear in a VIN. A VIN has no I, O or Q.</span></section>
  <section class="card col gap12"><h2 class="h3">Meter field</h2><div class="grid2"><div class="col gap8"><div class="input mono big ok">12,480<span class="unit">km</span></div><span class="help">Can't go below 9,940 km.</span><div class="input mono big err">9,100<span class="unit">km</span></div><span class="help err">Lower than the last reading (9,940 km). A reading can't go down.</span><div class="input mono big">1,860<span class="unit">hours</span></div></div><div>${odoPhoto(nf(12480))}</div></div></section>
  <section class="card col gap12"><h2 class="h3">Photo capture</h2><div class="grid3 g8"><div class="cam"><div class="guide"></div><div class="code">CODE 4KQ7</div><div class="hint">Plate in the frame</div></div>${platePhoto()}<div class="col gap8"><button type="button" class="btn s full">${ic('refresh')}Retake</button><button type="button" class="btn s full">${ic('check')}Use photo</button><span class="xs muted">Camera only. Gallery is off.</span></div></div></section>
  <section class="card col gap12"><h2 class="h3">Ladder picker · counter</h2><div class="ladder" role="radiogroup" aria-label="Mileage ceiling, example">${[50000, 100000, 150000].map((r, i) => `<button type="button" class="rung" role="radio" aria-checked="${i === 1}" tabindex="${i === 1 ? 0 : -1}">Under ${nf(r)} km</button>`).join('')}</div>
   <div class="ladder" role="radiogroup" aria-label="Machine hours, example">${[1000, 3000, 5000, 8000, 10000].map((r, i) => `<button type="button" class="rung" role="radio" aria-checked="${i === 1}" aria-disabled="${i === 0}" tabindex="${i === 1 ? 0 : -1}">Under ${nf(r)} h</button>`).join('')}</div><span class="xs muted">A rung the value doesn't meet is struck through. No free number field anywhere.</span>
   <div class="row gap8 wrap">${counter(5)}${counter(8)}<span class="xs muted">The ninth box is blocked.</span></div></section>
  <section class="card col gap12"><h2 class="h3">Empty · loading · error · offline</h2><div class="grid2 g10">
   <div class="well col gap8 center">${atype('car')}<b class="small">Add your first asset</b><button type="button" class="btn p sm">${ic('plus')}Add</button></div>
   <div class="well col gap8" aria-label="Loading"><div class="skel w70"></div><div class="skel"></div><div class="skel w50"></div><span class="xs muted">Loading</span></div>
   <div class="note bad">${ic('alert')}<div class="small"><b>Couldn't load your stock.</b> <button type="button" class="btn g xs flush">Try again</button></div></div>
   <div class="note warn">${ic('alert')}<div class="small"><b>You're offline.</b> Drafts are kept. Saving resumes when you're back.</div></div></div></section>
  <section class="card col gap12"><h2 class="h3">Buttons · DEMO banner</h2><div class="row wrap gap8"><button type="button" class="btn p">Primary</button><button type="button" class="btn s">Secondary</button><button type="button" class="btn g">Text</button><button type="button" class="btn d">Withdraw</button><button type="button" class="btn p" disabled>Disabled</button></div></section>
  <section class="card col gap12"><h2 class="h3">Colours, as the site uses them</h2><div class="grid4 g8">${swatches.map(([n, h, u]) => `<div class="col gap4"><span class="sw sw-${n}" aria-hidden="true"></span><span class="xs"><b>${n}</b> <span class="mono">${h}</span></span><span class="xs muted">${u}</span></div>`).join('')}</div><p class="xs muted">Seal #7a2333 and guilloche #8fa3c7 appear on the certificate only, so it reads as a document.</p></section>
  </div></main>` };
}

export const routes = [[/^\/dev\/parts$/, sheet]];
