import '@fontsource/jost/300.css';
import '@fontsource/jost/400.css';
import '@fontsource/manrope/400.css';
import '@fontsource/manrope/500.css';
import '@fontsource/manrope/600.css';
import './styles.css';

import { loadData, floorName, startLiveSync } from './data';
import { createTower, TowerView } from './tower/tower';
import { createFloorView } from './floor/floorview';
import { createView3D } from './office3d/view3d';
import { Route, go, href, onRoute, parse } from './router';
import { reducedMotion, toast, topBar } from './ui';

const app = document.getElementById('app')!;
const TITLE = 'Elite The Vision · Offices & Showrooms, Jagatpur';

async function boot() {
  const data = await loadData();
  app.appendChild(topBar());

  const views = document.createElement('main');
  views.className = 'views';
  app.appendChild(views);

  const tower: TowerView = createTower(data.floors, (floor) => openFloor(floor));
  views.appendChild(tower.el);
  tower.layout();
  document.fonts?.ready.then(() => tower.layout());

  const floorView = createFloorView({
    ...data,
    onTower: () => go({ view: 'tower' }),
    onExplore: (o) => { pushedFrom = o.id; go({ view: 'office', id: o.id, mode: '3d' }); },
    onTour: (o, i) => { tourShot = i; pushedFrom = o.id; go({ view: 'office', id: o.id, mode: 'tour' }); },
    onState: (floor, id) => {
      if (current.view === 'office' && current.mode !== 'details') return; // the 3D view / walk-through owns the URL
      const h = id ? href({ view: 'office', id, mode: 'details' }) : href({ view: 'floor', floor });
      if (location.hash !== h) history.replaceState(null, '', h);
      document.title = `${id ? `Office ${id}` : floorName(floor)} · Elite The Vision`;
      current = id ? { view: 'office', id, mode: 'details' } : { view: 'floor', floor };
    },
  });
  views.appendChild(floorView.el);
  const view3d = createView3D((o) => backToDetails(o.id));

  let current: Route = { view: 'tower' };
  let tourShot = 0;
  let tourOpen = false;
  let pushedFrom: string | null = null; // office whose details page sits right behind the 3D view / walk-through

  /** Leaving the 3D view or walk-through: step back in history when we came from the details page,
   *  so the phone's back button never bounces between the two. */
  function backToDetails(id: string) {
    if (pushedFrom === id && current.view === 'office' && current.id === id) { pushedFrom = null; history.back(); return; }
    pushedFrom = null;
    const r: Route = { view: 'office', id, mode: 'details' };
    history.replaceState(null, '', href(r));
    show(r);
  }

  async function openTourFor(id: string) {
    const off = data.offices.find((x) => x.id === id)!;
    const [{ openTour }, { loadInteriors, shotsFor }] = await Promise.all([import('./tour/tour'), import('./tour/data')]);
    const I = await loadInteriors();
    if (!(current.view === 'office' && current.mode === 'tour' && current.id === id)) return;
    if (!I || !shotsFor(I, off).length) { toast('Interior views for this office are coming soon.'); return go({ view: 'office', id, mode: 'details' }); }
    tourOpen = true;
    document.title = `Inside office ${off.id} · Elite The Vision`;
    openTour(I, off, data.offices, tourShot,
      (o) => { tourOpen = false; backToDetails(o.id); },
      (o) => { history.replaceState(null, '', href({ view: 'office', id: o.id, mode: 'tour' })); current = { view: 'office', id: o.id, mode: 'tour' }; });
    tourShot = 0;
  }

  async function openFloor(floor: number) {
    try { await tower.zoomInto(floor); } catch { /* interrupted: open the floor anyway */ }
    go({ view: 'floor', floor });
  }

  function showTower(animate: boolean) {
    if (!floorView.el.hidden) {
      const fe = floorView.el;
      if (reducedMotion()) fe.hidden = true;
      else fe.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 350, easing: 'ease-out' }).finished.then(() => { fe.hidden = true; });
    }
    tower.el.hidden = false;
    tower.reset();            // always the whole building, however we got back here
    tower.layout();
    if (animate) tower.reveal();
    document.title = TITLE;
  }

  function show(r: Route) {
    const prev = current;
    current = r;
    if (!(r.view === 'office' && r.mode === '3d')) view3d.close();
    if (tourOpen && !(r.view === 'office' && r.mode === 'tour')) { tourOpen = false; import('./tour/tour').then((m) => m.closeTour()); }
    if (r.view === 'tower') return showTower(prev.view !== 'tower');

    let floor: number;
    let officeId: string | null = null;
    if (r.view === 'floor') floor = r.floor;
    else {
      const off = data.offices.find((x) => x.id === r.id);
      if (!off) { toast(`Office ${r.id} was not found.`); return go({ view: 'tower' }); }
      floor = off.floor;
      officeId = off.id;
    }
    const fromTower = !tower.el.hidden;
    tower.el.hidden = true;
    tower.reset();              // never leave the tower zoomed behind the floor view
    floorView.el.getAnimations().forEach((a) => a.cancel());
    // coming back from the 3D view or walk-through: keep the details compact so the floor stays usable
    const returning = prev.view === 'office' && prev.mode !== 'details';
    floorView.show(floor, officeId, fromTower ? 'tower' : 'floor', !returning);
    if (!(r.view === 'office' && r.mode !== 'details') && pushedFrom && !(r.view === 'office' && r.id === pushedFrom)) pushedFrom = null;
    if (r.view === 'office' && r.mode === '3d') {
      const off = data.offices.find((x) => x.id === r.id)!;
      document.title = `Office ${off.id} in 3D · Elite The Vision`;
      view3d.open(off);
    }
    if (r.view === 'office' && r.mode === 'tour' && !(tourOpen && prev.view === 'office' && prev.mode === 'tour' && prev.id === r.id)) void openTourFor(r.id);
  }

  // live availability from the Google Sheet: refresh what's on screen when it changes
  startLiveSync(() => { tower.refresh(); floorView.refresh(); toast('Availability updated'); });

  onRoute(show);
  // restored from the browser's back-forward cache: make sure the tower isn't left zoomed
  window.addEventListener('pageshow', (e) => { if ((e as PageTransitionEvent).persisted && !tower.el.hidden) { tower.reset(); tower.layout(); } });
  show(parse(location.hash));
  document.documentElement.classList.add('ready');
}

boot();
