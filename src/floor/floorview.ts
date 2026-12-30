// Level 2: the floor plan. Offices are coloured by status; tap one to select it.

import {
  FloorSummary, Office, PlanSet, Showroom, STATUS_LABEL, floorName, fmt, live, officeEnquiry, showroomEnquiry, sqm, waLink,
} from '../data';
import { icon, reducedMotion, toast } from '../ui';
import { frame, planSvgInner } from './plan-svg';
import { detailsHtml, fillTour, shareOffice } from './details';
import { panZoom, PanZoom } from './panzoom';
import { declutter, furnishedLayer, FloorRenders, loadRenders, Orient, OutdoorLabel, outdoorTags } from './furnished';

export interface FloorView {
  el: HTMLElement;
  show(floor: number, officeId?: string | null, from?: 'tower' | 'floor', expand?: boolean): void;
  current(): number;
  refresh(): void;
}

interface Opts {
  floors: FloorSummary[];
  offices: Office[];
  showrooms: Showroom[];
  plans: PlanSet;
  onTower(): void;
  onExplore(o: Office): void;
  onTour(o: Office, shot: number): void;
  onState(floor: number, officeId: string | null): void; // keeps the URL in sync
}

const PODIUM_IMG: Record<number, string> = { 0: 'ground', 1: 'first', 2: 'second' };
const PODIUM_TEXT: Record<number, string> = {
  0: 'Six road-facing showrooms (01–06) beside the double-height entrance foyer, with parking behind and drive-in access from the 30 m road.',
  1: 'Six showrooms (101–106) along the road front, with a 7 ft passage, stairs and a stretcher lift. Two-wheeler parking fills the rear of the floor.',
  2: 'Six showrooms (201–206) along the road front, with parking at the rear of the floor.',
};

let prefetched = false;
/** Warm the 3D chunk while the visitor reads the details, so "Explore in 3D" opens quickly. */
function prefetch3d() {
  if (prefetched) return;
  prefetched = true;
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 1500));
  idle(() => { void import('../three/office3d'); });
}

export function createFloorView(o: Opts): FloorView {
  const byFloor = new Map(o.floors.map((f) => [f.floor, f]));
  const el = document.createElement('section');
  el.className = 'view view-floor';
  el.hidden = true;
  const fr = frame(o.plans);

  el.innerHTML = `
    <div class="fl-bg" aria-hidden="true"></div>
    <a class="fl-back" href="#" aria-label="Back to the tower">${icon.back}<span>Tower</span></a>

    <aside class="fl-panel glass">
      <div class="fl-head">
        <button class="fl-step" data-step="1" aria-label="Floor above">${icon.up}</button>
        <div class="fl-titles">
          <p class="eyebrow fl-eyebrow">Elite The Vision</p>
          <h2 class="display fl-title"></h2>
          <p class="fl-sub"></p>
        </div>
        <button class="fl-step" data-step="-1" aria-label="Floor below">${icon.down}</button>
      </div>
      <ul class="fl-legend" aria-label="Legend"></ul>
      <p class="fl-live" hidden></p>
      <div class="fl-floors" role="listbox" aria-label="Floors"></div>
      <div class="fl-extra"></div>
    </aside>

    <div class="fl-canvas" aria-label="Floor plan">
      <div class="fl-pz"><div class="fl-layers"></div></div>
    </div>
    <div class="fl-mode glass" role="group" aria-label="View">
      <button data-mode="3d" class="on">Furnished 3D</button><button data-mode="plan">Plan</button>
    </div>
    <div class="fl-zoom glass" aria-label="Zoom">
      <button data-z="in" aria-label="Zoom in">+</button>
      <button data-z="out" aria-label="Zoom out">−</button>
      <button data-z="fit" aria-label="Fit plan">⤢</button>
    </div>
    <p class="fl-note">Furniture layouts are indicative · tap an office for details</p>
    <div class="fl-tip" role="tooltip"></div>
    <div class="fl-select glass" aria-live="polite"></div>`;

  const canvas = el.querySelector<HTMLDivElement>('.fl-canvas')!;
  const pzEl = el.querySelector<HTMLDivElement>('.fl-pz')!;
  const layers = el.querySelector<HTMLDivElement>('.fl-layers')!;
  const title = el.querySelector<HTMLElement>('.fl-title')!;
  const sub = el.querySelector<HTMLElement>('.fl-sub')!;
  const legend = el.querySelector<HTMLUListElement>('.fl-legend')!;
  const floorsEl = el.querySelector<HTMLDivElement>('.fl-floors')!;
  const extra = el.querySelector<HTMLDivElement>('.fl-extra')!;
  const tip = el.querySelector<HTMLDivElement>('.fl-tip')!;
  const sel = el.querySelector<HTMLDivElement>('.fl-select')!;
  let dcTimer = 0;
  const scheduleDeclutter = () => { clearTimeout(dcTimer); dcTimer = window.setTimeout(() => declutter(layer), 90); };
  const pz: PanZoom = panZoom(canvas, pzEl, scheduleDeclutter);
  // terraces and balconies as printed in the brochure (plan feet), per plan type
  let outdoor: Record<string, OutdoorLabel[]> = {};
  fetch('/data/outdoor.json').then((r) => (r.ok ? r.json() : {})).then((d) => {
    outdoor = d;
    if (floor >= 0 && byFloor.get(floor)) renderPanel(byFloor.get(floor)!);
    if (floor >= 0 && !el.hidden && !(floor in PODIUM_IMG) && (outdoor[planName(floor) ?? ''] ?? []).length) swapLayer(false);
  }).catch(() => 0);

  floorsEl.innerHTML = o.floors
    .map((f) => `<button class="fl-fbtn" role="option" data-floor="${f.floor}" aria-label="${f.name}">${f.label}</button>`)
    .join('');

  let floor = -1;
  let selected: Office | null = null;
  let layer: HTMLDivElement | null = null;
  let mode: '3d' | 'plan' = '3d';
  let renders: FloorRenders | null = null;
  let layerOrient: Orient | null = null;   // set when the current layer is a furnished render

  const planName = (f: number) => Object.entries(o.plans.plans).find(([, p]) => p === o.plans.byFloor.get(f))?.[0];
  const orient = (): Orient => (canvas.clientWidth >= canvas.clientHeight * 0.95 ? 'wide' : 'tall');
  const furnishedFor = (f: number) => {
    if (mode !== '3d' || !renders || f in PODIUM_IMG) return null;
    const name = planName(f);
    return name && renders.plans[name] ? { name, set: renders.plans[name] } : null;
  };
  loadRenders().then((r) => {
    renders = r;
    el.classList.toggle('has-3d', !!r);
    if (r && floor >= 0 && !el.hidden && furnishedFor(floor)) swapLayer(false);
  });

  // ---------- sizing: fit the plan (or podium image) into the canvas ----------
  function fit() {
    el.style.setProperty('--sheet-h', `${el.querySelector<HTMLElement>('.fl-panel')!.offsetHeight}px`);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const isPodium = floor in PODIUM_IMG;
    const fset = layerOrient ? furnishedFor(floor) : null;
    const fv = fset ? fset.set[layerOrient!] : null;
    const ratio = fv ? fv.w / fv.h : isPodium ? 1960 / 3600 : fr.w / fr.h; // podium images are rotated 3600 x 1960
    let cw = w, ch = w / ratio;
    if (ch > h) { ch = h; cw = h * ratio; }
    pzEl.style.width = `${cw}px`;
    pzEl.style.height = `${ch}px`;
    pzEl.style.left = `${(w - cw) / 2}px`;
    pzEl.style.top = `${(h - ch) / 2}px`;
    pz.reset(false);
    scheduleDeclutter();
  }

  function renderLayer(f: number) {
    const div = document.createElement('div');
    div.className = 'fl-layer';
    const fs = furnishedFor(f);
    layerOrient = null;
    if (fs) {
      const or = orient();
      layerOrient = or;
      div.classList.add('fl-furnished');
      const v = fs.set[or];
      div.innerHTML = furnishedLayer(fs.name, or, v, o.offices.filter((x) => x.floor === f), floorName(f))
        + outdoorTags((v.outdoor ?? []).map((l) => ({ ...l, px: (l.x / v.w) * 100, py: (l.y / v.h) * 100 })));
    } else if (f in PODIUM_IMG) {
      const n = PODIUM_IMG[f];
      div.innerHTML = `
        <picture class="fl-podium-img">
          <source type="image/webp" srcset="/img/plans/${n}.webp" />
          <img src="/img/plans/${n}.jpg" alt="${floorName(f)} plan from the brochure" decoding="async" />
        </picture>`;
    } else {
      const plan = o.plans.byFloor.get(f)!;
      const offs = o.offices.filter((x) => x.floor === f);
      div.innerHTML = `<svg class="fl-svg" viewBox="${fr.x} ${fr.y} ${fr.w} ${fr.h}" preserveAspectRatio="xMidYMid meet"
        role="group" aria-label="${floorName(f)} plan">${planSvgInner(o.plans, plan, offs)}</svg>`
        + outdoorTags((outdoor[planName(f) ?? ''] ?? []).map((l) => ({ ...l, px: ((l.x - fr.x) / fr.w) * 100, py: ((l.y - fr.y) / fr.h) * 100 })));
    }
    return div;
  }

  function counts(f: FloorSummary) {
    const list: { status: string }[] = f.offices.length ? f.offices : f.showrooms;
    const c = { available: 0, hold: 0, booked: 0 } as Record<string, number>;
    for (const x of list) c[x.status]++;
    return c;
  }

  function renderPanel(f: FloorSummary) {
    title.textContent = floorName(f.floor);
    const parts: string[] = [];
    if (f.showrooms.length) parts.push(`${f.showrooms.length} showrooms`);
    if (f.offices.length) parts.push(`${f.offices.length} offices · ${fmt(f.minSqft)}–${fmt(f.maxSqft)} sq ft`);
    sub.textContent = parts.join(' · ');
    const c = counts(f);
    legend.innerHTML = (['available', 'hold', 'booked'] as const)
      .map((s) => `<li class="lg-${s}"><i></i>${STATUS_LABEL[s]}<b>${c[s]}</b></li>`)
      .join('');
    const lv = el.querySelector<HTMLElement>('.fl-live')!;
    lv.hidden = live.source !== 'sheet';
    if (live.updatedAt) lv.innerHTML = `<i></i>Live availability · updated ${live.updatedAt.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`;
    floorsEl.querySelectorAll<HTMLElement>('.fl-fbtn').forEach((b) => {
      const on = Number(b.dataset.floor) === f.floor;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
    });
    const onBtn = floorsEl.querySelector<HTMLElement>('.fl-fbtn.on');
    if (onBtn && floorsEl.scrollWidth > floorsEl.clientWidth) {
      floorsEl.scrollTo({ left: onBtn.offsetLeft - (floorsEl.clientWidth - onBtn.offsetWidth) / 2, behavior: reducedMotion() ? 'auto' : 'smooth' });
    }
    el.querySelector<HTMLButtonElement>('[data-step="1"]')!.disabled = f.floor >= 17;
    el.querySelector<HTMLButtonElement>('[data-step="-1"]')!.disabled = f.floor <= 0;

    if (f.floor in PODIUM_IMG || f.floor === 3) {
      const rows = f.showrooms
        .map((s) => `<li class="st-${s.status}"><b>${s.id}</b><span>${s.dims}</span><span>${fmt(s.sqft)} sq ft</span><i title="${STATUS_LABEL[s.status]}"></i></li>`)
        .join('');
      extra.innerHTML = `
        ${f.floor in PODIUM_IMG ? `<p class="fl-desc">${PODIUM_TEXT[f.floor]}</p>` : ''}
        <p class="fl-mini-h">Showrooms · approx. sizes from the plan</p>
        <ul class="fl-shops">${rows}</ul>
        <a class="btn-gold fl-shop-cta" target="_blank" rel="noopener" href="${waLink(showroomEnquiry(f.floor))}">${icon.whatsapp}<span>Showroom enquiry</span></a>${outdoorList(f.floor)}`;
    } else {
      const rows = [...f.offices].sort((a, b) => Number(a.id) - Number(b.id))
        .map((x) => `<li><button class="fl-orow st-${x.status}" data-id="${x.id}"><b>${x.id}</b><span>${fmt(x.sqft)} sq ft</span><span class="d">${x.dims}</span><i title="${STATUS_LABEL[x.status]}"></i></button></li>`)
        .join('');
      extra.innerHTML = `<p class="fl-hint">${matchMedia('(hover: hover)').matches ? 'Hover an office to see its size. Click to select it.' : 'Tap an office to select it. Pinch or double-tap to zoom.'}</p>
        <p class="fl-mini-h">Offices on this floor · approx. sizes</p><ul class="fl-olist">${rows}</ul>${outdoorList(f.floor)}`;
    }
    el.classList.toggle('is-podium', f.floor in PODIUM_IMG);
    el.querySelectorAll<HTMLElement>('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
  }

  function outdoorList(f: number) {
    const list = outdoor[planName(f) ?? ''] ?? [];
    if (!list.length) return '';
    return `<p class="fl-mini-h">Terraces &amp; balconies · sizes from the brochure</p>
      <ul class="fl-outdoor">${list.map((l) => `<li><i></i><span>${l.kind}</span><b>${l.size}</b></li>`).join('')}</ul>`;
  }

  /** Re-draw the current floor (view mode or orientation changed). */
  function swapLayer(animate = true) {
    const next = renderLayer(floor);
    const old = layer;
    layers.appendChild(next);
    layer = next;
    fit();
    if (selected) layer.querySelector(`[data-office="${selected.id}"]`)?.classList.add('sel');
    if (selected) layer.querySelector(`[data-pin="${selected.id}"]`)?.classList.add('sel');
    if (old) {
      if (!animate || reducedMotion()) old.remove();
      else {
        old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }).finished.then(() => old.remove());
        next.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420 });
      }
    }
  }

  // ---------- selection ----------
  function select(off: Office | null, opts: { focus?: boolean; expand?: boolean } = {}) {
    selected = off;
    layer?.querySelectorAll('.pl-office.sel, .fr-pin.sel').forEach((n) => n.classList.remove('sel'));
    if (!off) {
      extra.querySelectorAll('.fl-orow.on').forEach((r) => r.classList.remove('on'));
      sel.classList.remove('show', 'expanded');
      o.onState(floor, null);
      return;
    }
    layer?.querySelector(`[data-office="${off.id}"]`)?.classList.add('sel');
    layer?.querySelector(`[data-pin="${off.id}"]`)?.classList.add('sel');
    sel.classList.add('dt');
    sel.innerHTML = detailsHtml(off);
    sel.classList.remove('has-tour');
    void fillTour(sel, off);
    prefetch3d();
    sel.classList.toggle('expanded', !!opts.expand);
    sel.scrollTop = 0;
    requestAnimationFrame(() => sel.classList.add('show'));
    o.onState(floor, off.id);
    layer?.querySelectorAll('.fl-orow').forEach(() => 0);
    extra.querySelectorAll<HTMLElement>('.fl-orow').forEach((r) => r.classList.toggle('on', r.dataset.id === off.id));
    if (opts.focus && mobile()) requestAnimationFrame(() => focusOn(off));
  }

  const mobile = () => window.innerWidth < 900 || window.innerHeight > window.innerWidth * 1.05;

  function focusOn(off: Office) {
    const g = layer?.querySelector<SVGGElement>(`[data-office="${off.id}"]`);
    if (!g) return;
    const s0 = pz.scale;
    const r = g.getBoundingClientRect(), p = pzEl.getBoundingClientRect(), c = canvas.getBoundingClientRect();
    const cx = (r.left - p.left + r.width / 2) / s0, cy = (r.top - p.top + r.height / 2) / s0;
    const cardTop = sel.getBoundingClientRect().top;
    const visibleH = Math.max(120, Math.min(c.bottom, cardTop) - c.top);
    pz.focus(cx, cy, Math.max(s0, 1.7), c.width / 2, visibleH / 2);
  }

  function showroomCard(id: string) {
    const s = o.showrooms.find((x) => x.floor === floor && x.id === id);
    if (!s) return;
    selected = null;
    sel.classList.remove('dt', 'expanded');
    sel.innerHTML = `
      <button class="sel-x" aria-label="Close">×</button>
      <div class="sel-top"><div><p class="eyebrow">${floorName(floor)}</p><h3 class="display sel-num">Showroom ${s.id}</h3></div>
      <span class="pill pill-${s.status}">${STATUS_LABEL[s.status]}</span></div>
      <p class="sel-pos">Road-facing retail podium</p>
      <dl class="sel-facts"><div><dt>Approx. area</dt><dd>${fmt(s.sqft)} sq ft <small>${fmt(sqm(s.sqft))} sq m</small></dd></div><div><dt>Size</dt><dd>${s.dims}</dd></div></dl>
      <div class="sel-actions"><a class="btn-gold" target="_blank" rel="noopener" href="${waLink(showroomEnquiry(floor, s.id))}">${icon.whatsapp}<span>Showroom enquiry</span></a></div>`;
    sel.querySelector('.sel-x')!.addEventListener('click', () => sel.classList.remove('show'));
    requestAnimationFrame(() => sel.classList.add('show'));
  }

  function slotMatch(prev: Office | null, f: number): Office | null {
    if (!prev || prev.slot == null) return null;
    const list = o.offices.filter((x) => x.floor === f);
    let m = list.find((x) => x.slot === prev.slot);
    if (!m && f === 12 && prev.slot === 6) m = list.find((x) => x.id === '1205'); // 05+06 merged
    return m ?? null;
  }

  // ---------- show a floor ----------
  function show(f: number, officeId: string | null = null, from: 'tower' | 'floor' = 'floor', expand = true) {
    const summary = byFloor.get(f);
    if (!summary) return;
    const dir = f > floor ? 1 : -1;
    const prevSel = selected;
    const changed = f !== floor;
    floor = f;
    el.hidden = false;
    renderPanel(summary);
    if (changed) {
      const next = renderLayer(f);
      const old = layer;
      layers.appendChild(next);
      layer = next;
      fit();
      if (old) {
        if (reducedMotion()) old.remove();
        else {
          old.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateY(${dir * 4}%) scale(.98)` }],
            { duration: 380, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }).finished.then(() => old.remove());
          next.animate([{ opacity: 0, transform: `translateY(${-dir * 4}%) scale(.98)` }, { opacity: 1, transform: 'none' }],
            { duration: 520, delay: 80, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' });
        }
      } else if (from === 'tower' && !reducedMotion()) {
        setTimeout(() => declutter(layer), 1900); // re-check once the opening animation has settled
        if (layerOrient) {
          // the floor slab slides out of the tower and tilts open into the furnished view
          next.animate([
            { opacity: 0, transform: 'perspective(1400px) translateY(-26%) rotateX(82deg) scale(.5)', filter: 'brightness(2.4) blur(2px)' },
            { opacity: 1, offset: 0.14, transform: 'perspective(1400px) translateY(-22%) rotateX(78deg) scale(.56)', filter: 'brightness(2) blur(1px)' },
            { opacity: 1, offset: 0.55, transform: 'perspective(1400px) translateY(-7%) rotateX(38deg) scale(.84)', filter: 'brightness(1.25) blur(0)' },
            { opacity: 1, transform: 'none', filter: 'none' }],
          { duration: 1800, easing: 'cubic-bezier(.35,.55,.25,1)' });
        } else {
          next.animate([{ opacity: 0, transform: 'scale(1.12)', filter: 'blur(6px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }],
            { duration: 700, easing: 'cubic-bezier(.2,.7,.2,1)' });
        }
      }
    }
    const target = officeId ? o.offices.find((x) => x.id === officeId && x.floor === f) ?? null
      : from === 'tower' ? null          // a floor opened from the tower starts with nothing selected
      : changed ? slotMatch(prevSel, f) : selected;
    if (f in PODIUM_IMG) { sel.classList.remove('show'); selected = null; o.onState(f, null); }
    else select(target, { focus: !!officeId, expand: expand && !!officeId && mobile() });
  }

  // ---------- events ----------
  el.querySelector('.fl-back')!.addEventListener('click', (e) => { e.preventDefault(); o.onTower(); });
  el.querySelectorAll<HTMLButtonElement>('.fl-step').forEach((b) =>
    b.addEventListener('click', () => show(Math.max(0, Math.min(17, floor + Number(b.dataset.step))))));
  floorsEl.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('.fl-fbtn');
    if (b) show(Number(b.dataset.floor));
  });
  sel.addEventListener('click', (e) => {
    if (!sel.classList.contains('dt') || !selected) return;
    const t = e.target as Element;
    const act = t.closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'close') { if (sel.classList.contains('expanded') && mobile()) sel.classList.remove('expanded'); else select(null); }
    else if (act === '3d') o.onExplore(selected);
    else if (act === 'tour') o.onTour(selected, Number(t.closest<HTMLElement>('[data-act]')!.dataset.i ?? 0));
    else if (act === 'share') shareOffice(selected, toast);
    else if (act === 'expand') { sel.classList.toggle('expanded'); sel.scrollTop = 0; }
    else if (!act && t.closest('.dt-head') && mobile()) sel.classList.toggle('expanded');
  });
  extra.addEventListener('click', (e) => {
    const r = (e.target as Element).closest<HTMLElement>('.fl-orow');
    if (r) select(o.offices.find((x) => x.id === r.dataset.id)!, { focus: true });
  });
  extra.addEventListener('pointerover', (e) => {
    const r = (e.target as Element).closest<HTMLElement>('.fl-orow');
    layer?.querySelectorAll('.pl-office.hl').forEach((n) => n.classList.remove('hl'));
    if (r) layer?.querySelector(`[data-office="${r.dataset.id}"]`)?.classList.add('hl');
  });
  extra.addEventListener('pointerleave', () => layer?.querySelectorAll('.pl-office.hl').forEach((n) => n.classList.remove('hl')));
  el.querySelectorAll<HTMLButtonElement>('[data-z]').forEach((b) =>
    b.addEventListener('click', () => {
      if (b.dataset.z === 'in') pz.zoomBy(1.5);
      else if (b.dataset.z === 'out') pz.zoomBy(1 / 1.5);
      else pz.reset();
    }));

  canvas.addEventListener('click', (e) => {
    const t = e.target as Element;
    const tag = t.closest<HTMLElement>('.od-label');
    if (tag) { tag.classList.toggle('od-open'); return; }
    const g = t.closest<SVGGElement>('.pl-office');
    if (g) {
      const off = o.offices.find((x) => x.id === g.dataset.office)!;
      select(selected?.id === off.id ? null : off, { focus: true });
      return;
    }
    const s = t.closest<SVGGElement>('.pl-shop');
    if (s) return showroomCard(s.dataset.showroom!);
    // tapping empty floor closes the card on phones (brings the floor controls back)
    if (mobile() && sel.classList.contains('show')) { sel.classList.remove('show', 'expanded'); if (selected) select(null); }
  });
  canvas.addEventListener('keydown', (e) => {
    const g = (e.target as Element).closest?.('.pl-office') as SVGGElement | null;
    if (g && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      select(o.offices.find((x) => x.id === g.dataset.office)!);
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const g = (e.target as Element).closest<SVGGElement>('.pl-office');
    if (!g) { tip.classList.remove('show'); return; }
    const off = o.offices.find((x) => x.id === g.dataset.office)!;
    tip.innerHTML = `<b>${off.id}</b> · ${fmt(off.sqft)} sq ft <span class="tip-${off.status}">${STATUS_LABEL[off.status]}</span><br><small>${off.dims}</small>`;
    tip.style.left = `${e.clientX + 16}px`;
    tip.style.top = `${e.clientY + 16}px`;
    tip.classList.add('show');
  });
  canvas.addEventListener('pointerleave', () => tip.classList.remove('show'));
  el.addEventListener('keydown', (e) => {
    if (el.hidden) return;
    if (e.key === 'ArrowUp' && floor < 17) { e.preventDefault(); show(floor + 1); }
    if (e.key === 'ArrowDown' && floor > 0) { e.preventDefault(); show(floor - 1); }
    if (e.key === 'Escape') select(null);
  });
  window.addEventListener('resize', () => {
    if (el.hidden) return;
    if (layerOrient && orient() !== layerOrient) swapLayer(false);
    else fit();
  });
  el.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) =>
    b.addEventListener('click', () => {
      const m = b.dataset.mode as '3d' | 'plan';
      if (m === mode) return;
      mode = m;
      el.querySelectorAll<HTMLElement>('[data-mode]').forEach((x) => x.classList.toggle('on', x.dataset.mode === mode));
      swapLayer();
    }));

  /** Availability changed (live sheet): redraw the panel, the floor and the open office card. */
  function refresh() {
    if (floor < 0) return;
    const f = byFloor.get(floor);
    if (!f) return;
    renderPanel(f);
    if (!el.hidden && !(floor in PODIUM_IMG)) swapLayer(false);
    else if (!el.hidden) { const next = renderLayer(floor); layer?.replaceWith(next); layer = next; }
    if (selected && sel.classList.contains('dt')) {
      const keep = sel.classList.contains('expanded');
      sel.innerHTML = detailsHtml(selected);
      sel.classList.toggle('expanded', keep);
      void fillTour(sel, selected);
    }
  }

  return { el, show, current: () => floor, refresh };
}
