/* The address bar is the app's state for "where am I": hash routes, because static hosting has no rewrites. */
export function parse() {
  const raw = decodeURIComponent(location.hash.replace(/^#/, '')) || '/';
  const i = raw.indexOf('?');
  const path = (i < 0 ? raw : raw.slice(0, i)) || '/';
  return { path, q: new URLSearchParams(i < 0 ? '' : raw.slice(i + 1)) };
}
export function hrefWith(params) {
  const { path, q } = parse();
  for (const [k, v] of Object.entries(params)) { if (v === null || v === undefined) q.delete(k); else q.set(k, v); }
  const s = q.toString();
  return `#${path}${s ? `?${s}` : ''}`;
}
