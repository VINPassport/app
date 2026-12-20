/* T4 Team and log: members with roles, and a read-only log of every action against the person who took it. */
import { esc, ic, initials, toDate, rid } from '../lib.js';
import { S, save, person, view, meId, myBizId, logAction } from '../store.js';
import { desktopShell } from '../shells.js';
import { chip } from '../parts.js';
import { logResult, logTarget } from './home.js';
import { DECISIONS } from '../decisions.js';

const ROLES = [['Admin', 'Members, billing, API keys'], ['Recorder', 'Adds vehicles and records'], ['Viewer', 'Reads only']];
const MAKER_ROLES = [['Admin', 'Members, batches, API keys, approvals'], ['Recorder', 'Uploads batches'], ['Viewer', 'Reads only']];
const PERIODS = [['all', 'All time'], ['today', 'Today'], ['week', 'Last 7 days']];
const KINDS = { trade: [['all', 'All actions'], ['intake', 'Intakes'], ['reading', 'Readings'], ['record', 'Other records'], ['certificate', 'Certificates'], ['request', 'Buyer requests'], ['people', 'People']],
  manufacturer: [['all', 'All actions'], ['batch', 'Batches'], ...(DECISIONS.batteries === 'on' ? [['battery', 'Battery passports']] : []), ['api', 'API keys'], ['people', 'People']] };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const when = (v) => { const d = toDate(v); return `${d.getDate()} ${MON[d.getMonth()]} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

function page() {
  const st = S();
  const kind = view() === 'manufacturer' ? 'manufacturer' : 'trade';
  const bizId = myBizId();
  const members = st.people.filter((p) => p.businessId === bizId);
  const meIsAdmin = person(meId()).role === 'Admin';
  const roles = kind === 'manufacturer' ? MAKER_ROLES : ROLES;
  const f = st.ui && st.ui.logFilter || {};
  /* A saved "What" that this view no longer offers (a hidden kind) falls back to everything. */
  const fp = f.person || 'all', fper = f.period || 'all', fk = KINDS[kind].some(([k]) => k === f.kind) ? f.kind : 'all';
  const now = Date.now();
  let log = (st.log || []).filter((e) => { const p = person(e.who); return p && p.businessId === bizId; });
  if (fp !== 'all') log = log.filter((e) => e.who === fp);
  if (fper === 'today') log = log.filter((e) => toDate(e.at).toDateString() === new Date(now).toDateString());
  if (fper === 'week') log = log.filter((e) => now - toDate(e.at).getTime() < 7 * 86400000);
  if (fk !== 'all') log = log.filter((e) => e.kind === fk);
  log.sort((a, b) => toDate(b.at) - toDate(a.at));

  const memberRows = members.map((p) => {
    const desc = (roles.find(([r]) => r === p.role) || ['', ''])[1];
    const ctl = meIsAdmin ? `<label class="sr" for="role-${p.id}">Role for ${esc(p.name)}</label><select class="select" id="role-${p.id}" data-action="member-role" data-v="${p.id}">${roles.map(([r]) => `<option ${p.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select>`
      : `<span class="rung">${esc(p.role)}</span>`;
    return `<div class="act"><div class="row gap8"><span class="writer"><span class="wa" aria-hidden="true">${esc(initials(p.name))}</span></span><div><div class="small"><b>${esc(p.name)}</b>${p.id === meId() ? ' <span class="xs muted">(you)</span>' : ''}${p.invited ? ` ${chip('c-np', 'Invite sent')}` : ''}</div><div class="xs muted">${esc(desc)}</div></div></div>${ctl}</div>`;
  }).join('');

  const sel = (id, label, opts, val) => `<label class="row gap8 small"><span class="muted">${label}</span><select class="select" id="${id}" data-action="log-filter" data-v="${id.replace('lf-', '')}">${opts.map(([v, l]) => `<option value="${v}" ${val === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const rows = log.map((e) => `<tr><td class="mono small muted nowrap">${when(e.at)}</td><td class="small">${esc(person(e.who).name)}</td><td class="small">${esc(e.did)}</td><td class="small">${logTarget(e)}</td><td>${logResult(e)}</td></tr>`).join('');

  return { title: 'Team and log', html: desktopShell({ kind: kind === 'manufacturer' ? 'maker' : 'trade', nav: 'team' }, `
  <div class="pagehead"><div class="col gap4"><h1 class="h1">Team and log</h1><p class="muted">Every action in this account is logged against the person who took it.</p></div>
   ${meIsAdmin ? `<button type="button" class="btn p" data-action="member-invite">${ic('plus')}Invite a member</button>` : ''}</div>
  <div class="team-grid"><section class="card col gap8" aria-labelledby="mem-h"><h2 class="lbl" id="mem-h">Members</h2>${memberRows}
   ${meIsAdmin ? '' : '<p class="xs muted">Only an Admin can change roles.</p>'}</section>
  <section class="col gap12" aria-labelledby="log-h"><div class="row sp wrap"><h2 class="h3" id="log-h">Log</h2><span class="small muted">Read only</span></div>
   <div class="row wrap gap12">${sel('lf-person', 'Who', [['all', 'Everyone'], ...members.map((p) => [p.id, p.name])], fp)}${sel('lf-period', 'When', PERIODS, fper)}${sel('lf-kind', 'What', KINDS[kind], fk)}</div>
   ${rows ? `<table class="tbl"><caption class="sr">Log</caption><thead><tr><th scope="col">When</th><th scope="col">Who</th><th scope="col">Did</th><th scope="col">${kind === 'manufacturer' ? (DECISIONS.batteries === 'on' ? 'Batch, key or battery' : 'Batch or key') : 'Vehicle'}</th><th scope="col">Result</th></tr></thead><tbody>${rows}</tbody></table>`
    : '<div class="card col gap8 center"><p class="small muted">Nothing matches these filters.</p></div>'}</section></div>`) };
}

export const routes = [[/^\/team$/, page]];

export const actions = {
  'member-role': (el, ev, c) => {
    const st = S();
    const p = person(el.dataset.v);
    const admins = st.people.filter((x) => x.businessId === p.businessId && x.role === 'Admin');
    if (p.role === 'Admin' && el.value !== 'Admin' && admins.length === 1) { c.toast('There must be at least one Admin.'); c.rerender(); return; }
    const was = p.role;
    p.role = el.value;
    logAction(`Changed ${p.name}'s role from ${was} to ${p.role}`, { kind: 'people', label: p.name });
    save(); c.rerender(); c.announce(`${p.name} is now ${p.role}.`);
  },
  'log-filter': (el, ev, c) => {
    const st = S();
    st.ui = st.ui || {};
    st.ui.logFilter = { ...(st.ui.logFilter || {}), [el.dataset.v]: el.value };
    save(); c.rerender();
  },
  'member-invite': (el, ev, c) => c.modal({
    title: 'Invite a member',
    body: `<div class="col gap12"><div class="field"><label for="inv-name">Name</label><div class="input"><input id="inv-name" autocomplete="off" placeholder="Their full name"></div></div>
     <div class="field"><label for="inv-email">Work email</label><div class="input"><input id="inv-email" type="email" autocomplete="off" placeholder="name@example.com"></div></div>
     <div class="field"><label for="inv-role">Role</label><select class="select full" id="inv-role"><option>Recorder</option><option>Viewer</option><option>Admin</option></select></div>
     <p class="xs muted">They get an email link to make their own passkey. The demo sends no email.</p></div>`,
    buttons: [{ label: 'Cancel', action: 'modal-close' }, { label: 'Send the invite', cls: 'p', action: 'member-invite-send' }]
  }),
  'member-invite-send': (el, ev, c) => {
    const name = (document.getElementById('inv-name') || {}).value || '';
    const email = (document.getElementById('inv-email') || {}).value || '';
    const role = (document.getElementById('inv-role') || {}).value || 'Recorder';
    if (!name.trim()) { c.toast('Type their name.'); return; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) { c.toast('Type a work email, like name@example.com.'); return; }
    const st = S();
    st.people.push({ id: rid('p'), name: name.trim(), email: email.trim(), businessId: myBizId(), role, invited: true });
    logAction(`Invited ${name.trim()} as ${role}`, { kind: 'people', label: name.trim() });
    save();
    c.closeModal();
    c.toast('Invite sent.');
  }
};
