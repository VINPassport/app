/* Shells: desktop (trade, manufacturer, staff), phone (owner, intake photos) and public (reader). */
import { esc, ic } from './lib.js';
import { S, person, biz, view } from './store.js';
import { runningJobs } from './jobs.js';
import { runningBatches } from './batches.js';
import { hrefWith } from './route.js';
import { DECISIONS } from './decisions.js';

const LOGO = '/assets/brand/vinpassport-logo-horizontal-primary.svg';
const ICON = '/assets/brand/vinpassport-icon-primary.svg';
export const logo = (cls = 'logo') => `<img class="${cls}" src="${LOGO}" alt="VINPassport" width="160" height="30">`;
export const issuerMark = () => `<img class="issuer" src="${ICON}" alt="" width="52" height="52">`;

export const VIEWS = [
  { id: 'trade', label: 'Trade', sub: 'Brightmere Motors' },
  { id: 'owner', label: 'Owner', sub: 'Jordan Vale' },
  { id: 'manufacturer', label: 'Manufacturer', sub: 'Strendt Automotive AG' },
  { id: 'staff', label: 'Staff', sub: 'VINPassport' },
  { id: 'reader', label: 'Reader', sub: 'opens a certificate' }
];
const SPEEDS = [
  { id: 'real', label: 'Real', sub: 'as measured' },
  { id: 'fast', label: 'Fast', sub: 'five times quicker' },
  { id: 'instant', label: 'Instant', sub: 'no waiting' }
];

export function demoBanner() {
  const st = S();
  const view = VIEWS.find((v) => v.id === st.viewAs) || VIEWS[0];
  const opt = (action, item, on) => `<button type="button" data-action="${action}" data-v="${item.id}" aria-pressed="${on}"><span>${esc(item.label)} <span class="sub">${esc(item.sub)}</span></span>${on ? ic('check') : ''}</button>`;
  return `<div class="demo" role="note" aria-label="Demo notice"><span class="tag">DEMO</span><span class="msg-long">Demo data only · no real vehicle, person or business</span><span class="msg-short">Demo data only</span>
  <details class="demo-menu"><summary>View as · ${esc(view.label)}${ic('down')}</summary>
  <div class="pop"><div class="lbl">View as</div>${VIEWS.map((v) => opt('view-as', v, v.id === st.viewAs)).join('')}
  <div class="lbl">Demo speed</div>${SPEEDS.map((v) => opt('speed', v, v.id === st.speed)).join('')}
  <hr class="hr mt6"><button type="button" data-action="reset-demo"><span>Reset demo <span class="sub">start again from the beginning</span></span>${ic('refresh')}</button></div></details></div>`;
}

const NAV = {
  trade: () => {
    const st = S();
    const stockIds = new Set(st.assets.filter((a) => a.keeperId === 'biz-brightmere').map((a) => a.id));
    const waiting = st.requests.filter((r) => r.state === 'waiting' && stockIds.has(r.assetId)).length;
    const readings = st.readings.filter((r) => r.state === 'waiting').length;
    return [
      ['home', '#/home', 'home', 'Home'],
      ['stock', '#/stock', 'car', 'Stock'],
      ['certificates', '#/certificates', 'cert', 'Certificates'],
      ['requests', '#/requests', 'inbox', 'Requests', waiting],
      ['readings', '#/readings', 'gauge', 'Readings to confirm', readings],
      ['team', '#/team', 'users', 'Team and log'],
      ['settings', '#/settings', 'settings', 'Settings']
    ];
  },
  maker: () => [
    ['batches', '#/maker/batches', 'list', 'Batches'],
    ['new-batch', '#/maker/batches/new/1', 'upload', 'New batch'],
    ...(DECISIONS.batteries === 'on' ? [['batteries', '#/maker/batteries', 'battery', 'Battery passports']] : []),
    ['codes', '#/maker/codes', 'factory', 'Maker codes and limits'],
    ['api', '#/maker/api', 'api', 'Connector and API'],
    ['team', '#/team', 'users', 'Team and log'],
    ['settings', '#/settings', 'settings', 'Settings']
  ],
  staff: () => {
    const st = S();
    return [
      ['verification', '#/staff/verification', 'shield', 'Verification queue', st.cases.filter((k) => !['verified', 'rejected'].includes(k.state)).length],
      ['directory', '#/staff/directory', 'building', 'Directory'],
      ['corrections', '#/staff/corrections', 'alert', 'Corrections and disputes', st.corrections.filter((k) => k.state === 'voting').length]
    ];
  }
};
const WORKSPACE = {
  trade: { biz: 'biz-brightmere', user: 'p-sam', sub: 'Trade · Dealership', search: 'Search stock by VIN, name or plate' },
  maker: { biz: 'biz-strendt', user: 'p-lena', sub: 'Manufacturer', search: 'Search batches and VINs' },
  staff: { biz: 'biz-vinpassport', user: 'p-ana', sub: 'Staff console', search: 'Search businesses and cases' }
};

export function activityButtonInner() {
  const n = runningJobs().length + (view() === 'manufacturer' ? runningBatches().length : 0);
  return `${n ? '<span class="dot" aria-hidden="true"></span>' : ''}${ic('activity')}<span class="lbl-t">Activity</span>${n ? ` <span class="n">${n} sealing</span>` : ''}`;
}

/* Desktop shell. `panelHref` opens the Activity drawer over the current screen. */
export function desktopShell({ kind = 'trade', nav = '', overlay = '', search = '' }, body) {
  const panelHref = hrefWith({ panel: 'activity' });
  const ws = WORKSPACE[kind];
  const b = biz(ws.biz), u = person(ws.user);
  const links = NAV[kind]().map(([id, href, icon, label, count]) =>
    `<a href="${href}" ${nav === id ? 'aria-current="page"' : ''} title="${esc(label)}">${ic(icon)}<span class="lbl-t">${esc(label)}</span>${count ? `<span class="cnt">${count}<span class="sr"> waiting</span></span>` : ''}</a>`).join('');
  return `${demoBanner()}<div class="shell"><aside class="side" id="side" aria-label="Main menu">
  ${logo('logo logo-full')}<img class="logo logo-icon" src="${ICON}" alt="VINPassport" width="30" height="30">
  <button type="button" class="ws" data-action="workspace" aria-label="Workspace: ${esc(b.name)}"><span class="av" aria-hidden="true">${esc(b.short)}</span><span class="grow ta-l"><span class="nm">${esc(b.name)}</span><span class="xs muted d-block">${esc(ws.sub)}</span></span>${ic('down')}</button>
  <nav class="nav" aria-label="Main">${links}</nav>
  <div class="foot"><a href="#/sign-in" data-action="sign-out">${ic('logout')}<span class="lbl-t">Sign out</span></a></div></aside>
  <div class="main"><header class="topbar"><button type="button" class="btn s menu-btn" data-action="nav-toggle" aria-controls="side" aria-expanded="false">${ic('menu')}<span class="sr">Menu</span></button>
  <label class="search">${ic('search')}<span class="sr">Search</span><input type="search" data-field="search" value="${esc(search)}" placeholder="${esc(ws.search)}" autocomplete="off"><span class="kbd" aria-hidden="true">/</span></label>
  <span class="spacer"></span>
  <a class="actbtn" href="${panelHref}" data-activity-btn aria-haspopup="dialog">${activityButtonInner()}</a>
  <div class="me"><span class="av" aria-hidden="true">${esc(u.name.split(' ').map((w) => w[0]).join(''))}</span><div class="who"><div class="nm">${esc(u.name)}</div><div class="xs muted">${esc(u.role)}</div></div></div></header>
  <main id="main" class="content" tabindex="-1">${body}</main></div></div><div class="nav-scrim" data-action="nav-close" aria-hidden="true"></div>${overlay}`;
}

/* Phone shell: a centred column, at most 480 wide, so it reads right on a desktop browser too. */
export function phoneShell({ back = '', backLabel = 'Back', right = '', tabs = true, tab = '', overlay = '' }, body) {
  const top = `<header class="mtop">${back ? `<a href="${back}" class="btn g">${ic('left')}${esc(backLabel)}</a>` : logo('')}${right}</header>`;
  const bar = tabs ? `<nav class="mtabs" aria-label="Main">${[['assets', '#/assets', 'car', 'Assets'], ['certificates', '#/certificates', 'cert', 'Certificates'], ['activity', '#/activity', 'activity', 'Activity'], ['account', '#/settings', 'settings', 'Account']]
    .map(([id, href, i, l]) => `<a href="${href}" ${tab === id ? 'aria-current="page"' : ''}>${ic(i)}${l}</a>`).join('')}</nav>` : '';
  return `<div class="phone">${demoBanner()}${top}<main id="main" class="mbody ${tabs ? 'with-tabs' : ''}" tabindex="-1">${body}</main>${bar}${overlay}</div>`;
}

/* Public shell for readers: no account, no menu. */
export function publicShell(body, overlay = '') {
  return `<div class="phone">${demoBanner()}<main id="main" class="reader" tabindex="-1">${body}</main>${overlay}</div>`;
}
