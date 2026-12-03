// Deep links: #floor-9, #office-905, #office-905-3d. Anything else is the tower.

export type Route =
  | { view: 'tower' }
  | { view: 'floor'; floor: number }
  | { view: 'office'; id: string; mode: 'details' | '3d' };

export function parse(hash: string): Route {
  const h = hash.replace(/^#\/?/, '').toLowerCase();
  let m = h.match(/^floor-(g|\d{1,2})$/);
  if (m) {
    const floor = m[1] === 'g' ? 0 : parseInt(m[1], 10);
    if (floor >= 0 && floor <= 17) return { view: 'floor', floor };
  }
  m = h.match(/^office-(\d{3,4})(-3d)?$/);
  if (m) return { view: 'office', id: m[1], mode: m[2] ? '3d' : 'details' };
  return { view: 'tower' };
}

export function href(r: Route): string {
  if (r.view === 'floor') return `#floor-${r.floor === 0 ? 'g' : r.floor}`;
  if (r.view === 'office') return `#office-${r.id}${r.mode === '3d' ? '-3d' : ''}`;
  return '#';
}

export function go(r: Route) {
  const h = href(r);
  if (h === '#') history.pushState(null, '', location.pathname + location.search);
  else history.pushState(null, '', h);
  window.dispatchEvent(new Event('routechange'));
}

export function onRoute(cb: (r: Route) => void) {
  const fire = () => cb(parse(location.hash));
  window.addEventListener('popstate', fire);
  window.addEventListener('hashchange', fire);
  window.addEventListener('routechange', fire);
}
