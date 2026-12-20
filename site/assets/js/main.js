/* app.passport.vin, phase 0: a clickable prototype on demo data. No backend, no framework, no build step. */
import { load, S, save, reset, onExternalChange, jobById } from './store.js';
import { tick, runningJobs } from './jobs.js';
import { batchTick } from './batches.js';
import { pillFor } from './parts.js';
import { activityButtonInner } from './shells.js';
import { esc } from './lib.js';
import { parse, hrefWith } from './route.js';
import * as account from './screens/account.js';
import * as stockScreen from './screens/stock.js';
import * as intake from './screens/intake.js';
import * as assetScreen from './screens/asset.js';
import * as certificate from './screens/certificate.js';
import * as share from './screens/share.js';
import * as reader from './screens/reader.js';
import * as requests from './screens/requests.js';
import * as activity from './screens/activity.js';
import * as partsSheet from './screens/parts-sheet.js';
import * as settings from './screens/settings.js';
import * as home from './screens/home.js';
import * as ownerAdd from './screens/owner-add.js';
import * as record from './screens/record.js';
import * as people from './screens/people.js';
import * as handover from './screens/handover.js';
import * as owner from './screens/owner.js';
import * as readings from './screens/readings.js';
import * as team from './screens/team.js';
import * as maker from './screens/maker.js';
import * as batteries from './screens/batteries.js';
import * as staff from './screens/staff.js';
import * as later from './screens/later.js';

/* Routes match in this order, first match wins. */
const MODULES = [account, settings, home, stockScreen, intake, ownerAdd, record, people, handover, assetScreen, owner, certificate, share, reader, requests,
  readings, team, maker, batteries, staff, activity, partsSheet, later];
const ROUTES = MODULES.flatMap((m) => m.routes || []);

const ui = { modal: null, lastPath: null, lastPanel: null, lastCount: -1 };

/* ---------- helpers handed to every screen ---------- */
function go(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}
function toast(msg) {
  const root = document.getElementById('toast-root');
  root.innerHTML = `<div class="toast">${esc(msg)}</div>`;
  clearTimeout(ui.toastTimer);
  ui.toastTimer = setTimeout(() => { root.innerHTML = ''; }, 3200);
}
function announce(msg) {
  const live = document.getElementById('live');
  live.textContent = '';
  setTimeout(() => { live.textContent = msg; }, 30);
}
function openModal(m) { ui.modal = { ...m, returnTo: document.activeElement }; render(); }
function closeModal() {
  const back = ui.modal && ui.modal.returnTo;
  ui.modal = null;
  render();
  if (back && document.body.contains(back)) back.focus();
}
const ctx = () => ({ S, save, go, rerender: render, toast, announce, modal: openModal, closeModal, hrefWith, parse, ui });

function modalHTML() {
  const m = ui.modal;
  if (!m) return '';
  return `<div class="scrim" data-action="modal-close"></div><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" data-trap>
  <h2 class="h2" id="modal-title">${esc(m.title)}</h2>${m.body || ''}
  <div class="row end wrap">${(m.buttons || []).map((b) => `<button type="button" class="btn ${b.cls || 's'}" data-action="${b.action}" ${b.v ? `data-v="${esc(b.v)}"` : ''}>${esc(b.label)}</button>`).join('')}</div></div>`;
}

/* ---------- render ---------- */
function focusKey(el) {
  if (!el || el === document.body) return null;
  if (el.id) return `#${CSS.escape(el.id)}`;
  const d = el.dataset || {};
  if (d.action) return `[data-action="${d.action}"]${d.v ? `[data-v="${CSS.escape(d.v)}"]` : ''}`;
  if (d.field) return `[data-field="${d.field}"]`;
  return null;
}

export function render() {
  const { path, q } = parse();
  if (path === '/') { location.replace('#/sign-in'); return; }
  let out = null;
  for (const [re, fn] of ROUTES) {
    const m = path.match(re);
    if (m) { out = fn({ m, q, path, ...ctx() }); break; }
  }
  if (!out) out = later.notFound(path);
  if (typeof out === 'string') out = { html: out };
  if (out.redirect) { location.replace(out.redirect); return; }
  if (q.get('panel') === 'activity' && out.html.includes('class="shell"')) out.html += activity.drawer(hrefWith({ panel: null }));

  const routeChanged = ui.lastPath !== path;
  const panel = q.get('panel');
  const panelChanged = ui.lastPanel !== panel;
  const active = document.activeElement;
  const key = focusKey(active);
  const caret = active && 'selectionStart' in active ? [active.selectionStart, active.selectionEnd] : null;
  const menuOpen = !!document.querySelector('details.demo-menu[open]');
  const scroll = window.scrollY;

  const app = document.getElementById('app');
  /* A modal's fields are plain DOM, so keep what was typed when the screen redraws underneath. */
  const kept = {};
  if (ui.modal) app.querySelectorAll('.modal input[id], .modal select[id], .modal textarea[id]').forEach((el) => { kept[el.id] = el.type === 'checkbox' ? el.checked : el.value; });
  app.innerHTML = out.html + modalHTML();
  Object.entries(kept).forEach(([id, v]) => { const el = app.querySelector(`.modal #${CSS.escape(id)}`); if (el) { if (el.type === 'checkbox') el.checked = v; else el.value = v; } });
  document.title = `${out.title ? `${out.title} · ` : ''}VINPassport demo`;
  document.body.classList.toggle('locked', !!app.querySelector('[data-trap]'));
  if (routeChanged) document.body.classList.remove('nav-open');
  if (menuOpen && !routeChanged) { const d = app.querySelector('details.demo-menu'); if (d) d.open = true; }

  if (routeChanged) {
    window.scrollTo(0, 0);
    const h = app.querySelector('main h1') || app.querySelector('h1');
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  } else {
    window.scrollTo(0, scroll);
    const trap = app.querySelector('[data-trap]');
    if (trap && (panelChanged || ui.modal && !trap.contains(document.activeElement))) {
      const first = trap.querySelector('[data-autofocus]') || trap.querySelector('button, a[href], input');
      if (first) first.focus();
    } else if (key) {
      const el = app.querySelector(key);
      if (el) {
        el.focus({ preventScroll: true });
        if (el.hasAttribute('data-digits') && ui.caretDigits != null) {
          let seen = 0, pos = 0;
          while (pos < el.value.length && seen < ui.caretDigits) { if (/[0-9]/.test(el.value[pos])) seen++; pos++; }
          el.setSelectionRange(pos, pos);
          ui.caretDigits = null;
        } else if (caret && 'setSelectionRange' in el) { try { el.setSelectionRange(caret[0], caret[1]); } catch { /* not a text field */ } }
      }
    }
    if (panelChanged && !panel) { const b = app.querySelector('[data-activity-btn]'); if (b) b.focus(); }
  }
  const steps = app.querySelector('.steps');
  const cur = steps && steps.querySelector('[aria-current="step"]');
  if (cur && steps.scrollWidth > steps.clientWidth) {
    const a = steps.getBoundingClientRect(), b = cur.getBoundingClientRect();
    steps.scrollLeft += b.left - a.left - (a.width - b.width) / 2;
  }
  ui.lastPath = path;
  ui.lastPanel = panel;
  if (out.after) out.after(ctx());
  refreshLive();
}

/* ---------- live parts: pills and the Activity count, twice a second ---------- */
function refreshLive() {
  const now = Date.now();
  document.querySelectorAll('[data-job]').forEach((el) => {
    const job = jobById(el.dataset.job);
    if (!job) return;
    const h = pillFor(job, now);
    if (el.innerHTML !== h) el.innerHTML = h;
  });
  const inner = activityButtonInner();
  document.querySelectorAll('[data-activity-btn]').forEach((el) => { if (el.innerHTML !== inner) el.innerHTML = inner; });
  MODULES.forEach((m) => { if (m.live) m.live(now); });
  const n = runningJobs(now).length;
  if (ui.lastCount !== -1 && n !== ui.lastCount) announce(n ? `${n} sealing` : 'Everything is on record');
  ui.lastCount = n;
}
setInterval(() => {
  const jobsDone = tick();
  const batchesDone = batchTick();
  if (batchesDone) save();
  if (jobsDone || batchesDone) render(); else refreshLive();
}, 500);

/* ---------- core actions ---------- */
const CORE = {
  'modal-close': () => closeModal(),
  'drawer-close': () => go(hrefWith({ panel: null })),
  skip: () => { const m = document.getElementById('main'); if (m) m.focus(); },
  'nav-toggle': (el) => {
    const open = !document.body.classList.contains('nav-open');
    document.body.classList.toggle('nav-open', open);
    el.setAttribute('aria-expanded', String(open));
    if (open) { const a = document.querySelector('.side .nav a'); if (a) a.focus(); }
  },
  'nav-close': () => {
    document.body.classList.remove('nav-open');
    const b = document.querySelector('.menu-btn');
    if (b) { b.setAttribute('aria-expanded', 'false'); b.focus(); }
  },
  workspace: (el, ev, c) => c.toast('There is one workspace in the demo.'),
  blocked: (el, ev, c) => { c.toast(el.dataset.msg || 'Not yet.'); c.announce(el.dataset.msg || ''); },
  'not-yet': (el, ev, c) => c.toast(el.dataset.msg || 'This part is not in the demo yet.'),
  'view-as': (el) => {
    const st = S();
    st.viewAs = el.dataset.v;
    save();
    if (el.dataset.v === 'reader') {
      const mine = st.certificates.filter((c) => !c.withdrawn).sort((a, b) => new Date(b.madeAt) - new Date(a.madeAt))[0];
      go(`#/c/${mine ? mine.code : 'H3ZD-9KQP'}`);
    } else go(account.START[el.dataset.v] || '#/home');
  },
  speed: (el, ev, c) => { S().speed = el.dataset.v; save(); render(); c.announce(`Demo speed: ${el.dataset.v}`); },
  'reset-demo': (el, ev, c) => c.modal({
    title: 'Start the demo again?',
    body: '<p>Everything you did in this browser is cleared and the demo data comes back as it was.</p>',
    buttons: [{ label: 'Keep going', action: 'modal-close' }, { label: 'Reset demo', cls: 'p', action: 'reset-confirm' }]
  }),
  'reset-confirm': () => { ui.modal = null; reset(); go('#/sign-in'); toast('The demo is reset.'); }
};
const ACTIONS = Object.assign({}, ...MODULES.map((m) => m.actions || {}), CORE);
const FIELDS = Object.assign({}, ...MODULES.map((m) => m.fields || {}), {
  search: (el) => { S().ui = S().ui || {}; S().ui.search = el.value; if (parse().path === '/stock') render(); }
});

/* ---------- events, all delegated (the page policy allows no inline handlers) ---------- */
document.addEventListener('click', (ev) => {
  const t = ev.target;
  const menu = document.querySelector('details.demo-menu[open]');
  if (menu && !menu.contains(t)) menu.open = false;
  if (document.body.classList.contains('nav-open') && !t.closest('.side') && !t.closest('.menu-btn')) {
    document.body.classList.remove('nav-open');
    const b = document.querySelector('.menu-btn'); if (b) b.setAttribute('aria-expanded', 'false');
  }
  const a = t.closest('[data-action]');
  if (a && !a.matches('input, select')) {
    const fn = ACTIONS[a.dataset.action];
    if (fn) {
      ev.preventDefault();
      if (a.getAttribute('aria-disabled') === 'true' && a.dataset.action !== 'blocked') return;
      fn(a, ev, ctx());
    }
    return;
  }
  const row = t.closest('[data-go]');
  if (row && !t.closest('a, button, input, label, select')) go(row.dataset.go);
});
document.addEventListener('input', (ev) => {
  const el = ev.target.closest('[data-field]');
  if (el && FIELDS[el.dataset.field]) FIELDS[el.dataset.field](el, ev, ctx());
});
document.addEventListener('change', (ev) => {
  const el = ev.target;
  if (el.matches('input[data-action], select[data-action]') && ACTIONS[el.dataset.action]) ACTIONS[el.dataset.action](el, ev, ctx());
});
document.addEventListener('keydown', (ev) => {
  const t = ev.target;
  const typing = t.matches && t.matches('input, textarea, select');
  if (ev.key === '/' && !typing) {
    const s = document.querySelector('.search input');
    if (s) { ev.preventDefault(); s.focus(); }
    return;
  }
  if (ev.key === 'Escape') {
    if (ui.modal) { closeModal(); return; }
    if (parse().q.get('panel')) { go(hrefWith({ panel: null })); return; }
    const menu = document.querySelector('details.demo-menu[open]');
    if (menu) { menu.open = false; menu.querySelector('summary').focus(); return; }
    if (document.body.classList.contains('nav-open')) { document.body.classList.remove('nav-open'); const b = document.querySelector('.menu-btn'); if (b) { b.setAttribute('aria-expanded', 'false'); b.focus(); } }
    return;
  }
  if (ev.key === 'Tab') {
    const trap = document.querySelector('[data-trap]');
    if (!trap) return;
    const f = [...trap.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select, [tabindex="0"]')];
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (!trap.contains(document.activeElement)) { ev.preventDefault(); first.focus(); }
    else if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
    else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
    return;
  }
  /* Arrow keys move along tabs and radio groups (ladders, purposes, type pills). */
  const group = t.closest && t.closest('[role="tablist"], [role="radiogroup"]');
  if (group && ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(ev.key)) {
    const items = [...group.querySelectorAll('[role="tab"], [role="radio"]')].filter((x) => x.getAttribute('aria-disabled') !== 'true');
    let i = items.indexOf(t.closest('[role="tab"], [role="radio"]'));
    if (i < 0) return;
    ev.preventDefault();
    if (ev.key === 'Home') i = 0;
    else if (ev.key === 'End') i = items.length - 1;
    else i = (i + (ev.key === 'ArrowRight' || ev.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items[i].focus();
    items[i].click();
  }
});
window.addEventListener('hashchange', () => { ui.modal = null; render(); });
onExternalChange(() => render());

load();
render();
