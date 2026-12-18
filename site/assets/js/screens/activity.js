/* O7 Activity: a drawer over any desktop screen, a tab on the phone. Proofs carry on when you leave a screen. */
import { esc, ic, nf, clock, whenShort } from '../lib.js';
import { S, save, asset, view } from '../store.js';
import { progress } from '../batches.js';
import { statusCell } from './maker.js';
import { isRunning, resume } from '../jobs.js';
import { phoneShell } from '../shells.js';
import { jobPill, ps } from '../parts.js';

const row = (title, sub, pill, extra = '') => `<div class="act"><div><div class="small"><b>${esc(title)}</b></div><div class="xs muted">${esc(sub)}</div>${extra}</div>${pill}</div>`;

export function activityBody() {
  const st = S();
  const now = Date.now();
  const jobs = st.jobs.filter((j) => (j.scope || 'trade') === view());
  const running = jobs.filter((j) => isRunning(j, now));
  /* A certificate's items are one row: "5 on record, 3 sealing". */
  const certRows = new Map();
  const loose = [];
  for (const j of running) {
    if (j.onDone && j.onDone.t === 'item') {
      const list = certRows.get(j.onDone.cert) || [];
      list.push(j);
      certRows.set(j.onDone.cert, list);
    } else loose.push(j);
  }
  const batches = view() === 'manufacturer' ? (st.batches || []).filter((b) => ['running', 'paused'].includes(b.status)).map((b) => {
    const p = progress(b, now);
    return row(`Batch ${b.id} · ${b.model}`, `${nf(b.toWrite)} rows on the connector`, `<span class="nowrap" data-batch="${b.id}" data-part="status">${statusCell(b, p)}</span>`,
      `<a class="btn s xs mt6" href="#/maker/batches/${b.id}">Open the batch</a>`);
  }) : [];
  const inProgress = [
    ...batches,
    ...loose.map((j) => row(j.label, j.kind === 'prepare' ? j.sub : `Started ${clock(j.startedAt)} on this ${j.device === 'phone' ? 'phone' : 'computer'}`, jobPill(j.id))),
    ...[...certRows.entries()].map(([certId, list]) => {
      const cert = st.certificates.find((c) => c.id === certId);
      const done = cert ? cert.items.filter((i) => i.state === 'proven').length : 0;
      const label = cert ? `${asset(cert.assetId).short} · certificate, ${cert.items.length} items` : 'Certificate';
      return row(label, `${done} on record, ${list.length} sealing`, jobPill(list[0].id));
    })
  ];
  const waiting = jobs.filter((j) => j.state === 'waiting').map((j) => row(j.label, j.sub || 'Its tab closed before it finished', ps('wait'),
    `<button type="button" class="btn s xs mt6" data-action="job-resume" data-v="${j.id}">${ic('play')}Resume</button>`));
  const refused = jobs.filter((j) => j.state === 'refused').map((j) => row(j.label, j.reason || 'Refused', ps('ref'),
    `<div class="row gap8 mt6 wrap"><a class="btn s xs" href="#/assets/${j.assetId}/records/new">Try again</a><a class="btn g xs" href="#/assets/${j.assetId}">Open the vehicle</a></div>`));
  const recent = jobs.filter((j) => j.state === 'done' && j.kind !== 'prepare').sort((a, b) => b.doneAt - a.doneAt).slice(0, 5)
    .map((j) => row(j.label, `${whenShort(j.doneAt)} · ${j.sub || ''}`, ps('ok')));
  const group = (title, rows) => (rows.length ? `<section class="col gap4" aria-label="${title}"><h3 class="lbl">${title}</h3>${rows.join('')}</section>` : '');
  const all = group('In progress', inProgress) + group('Waiting to resume', waiting) + group('Refused', refused) + group('Recently on record', recent);
  return all || '<p class="small muted">Nothing in progress. Saved records show here while they seal.</p>';
}

export function drawer(closeHref) {
  return `<a class="scrim" href="${closeHref}" tabindex="-1" aria-hidden="true"></a><aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="act-title" data-trap>
  <div class="dh"><h2 class="h2" id="act-title">Activity</h2><a class="btn g" href="${closeHref}" data-autofocus>${ic('x')}<span class="sr">Close Activity</span></a></div>
  <div class="db"><p class="small muted">Proofs carry on when you leave a screen. A closed tab waits here and resumes.</p>${activityBody()}</div></aside>`;
}

function page() {
  return { title: 'Activity', html: phoneShell({ tab: 'activity' }, `<h1 class="h1">Activity</h1><p class="small muted mtn8">Proofs carry on when you leave a screen. A closed app waits here and resumes.</p>${activityBody()}`) };
}

export const routes = [[/^\/activity$/, page]];

export const actions = {
  'job-resume': (el, ev, c) => { resume(el.dataset.v); save(); c.rerender(); c.announce('Resumed.'); }
};
