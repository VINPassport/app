/* The page for an address the demo doesn't have. Every screen in the mockups is built now. */
import { view } from '../store.js';
import { desktopShell, phoneShell } from '../shells.js';
import { START } from './account.js';

export const routes = [];

export function notFound() {
  const v = view();
  const home = START[v] || '#/home';
  const body = `<h1 class="h1">Page not found</h1><div class="card col gap12 placeholder"><p>The page you opened doesn't exist in the demo.</p><a class="btn s as-start" href="${home}">Go to the start</a></div>`;
  if (v === 'owner') return { title: 'Not found', html: phoneShell({ tab: '' }, body) };
  return { title: 'Not found', html: desktopShell({ kind: v === 'manufacturer' ? 'maker' : v === 'staff' ? 'staff' : 'trade' }, body) };
}
