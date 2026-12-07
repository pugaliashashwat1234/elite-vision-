// The furnished floor: a Blender render of the whole floor with tappable office outlines on top.
import { fmt, Office, STATUS_LABEL } from '../data';

type Ring = [number, number][];
export interface OutdoorLabel { kind: string; size: string; x: number; y: number }
export interface RenderView { w: number; h: number; slots: Record<string, Ring>; outdoor?: OutdoorLabel[] }
export interface FloorRenders { plans: Record<string, { wide: RenderView; tall: RenderView }> }

let cache: Promise<FloorRenders | null> | null = null;
export function loadRenders() {
  cache ??= fetch('/data/floor-renders.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  return cache;
}

export type Orient = 'wide' | 'tall';

function centre(r: Ring): [number, number] {
  // area centroid of the screen polygon
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < r.length; i++) {
    const [x0, y0] = r[i], [x1, y1] = r[(i + 1) % r.length];
    const k = x0 * y1 - x1 * y0;
    a += k; cx += (x0 + x1) * k; cy += (y0 + y1) * k;
  }
  if (Math.abs(a) < 1e-6) return r[0];
  return [cx / (3 * a), cy / (3 * a)];
}

/** Markup for one floor: picture + SVG overlay. `offs` are the offices of the shown floor. */
export function furnishedLayer(plan: string, orient: Orient, view: RenderView, offs: Office[], floorLabel: string) {
  const bySlot = new Map(offs.map((o) => [String(o.slot), o]));
  const polys: string[] = [];
  const pins: string[] = [];
  for (const [slot, ring] of Object.entries(view.slots)) {
    const o = bySlot.get(slot);
    if (!o) continue;
    const d = 'M' + ring.map(([x, y]) => `${x} ${y}`).join('L') + 'Z';
    polys.push(`<g class="pl-office fr-office s-${o.status}" data-office="${o.id}" tabindex="0" role="button"
      aria-label="Office ${o.id}, ${fmt(o.sqft)} square feet, ${STATUS_LABEL[o.status]}"><path class="fr-hit" d="${d}"/></g>`);
    const [cx, cy] = centre(ring);
    pins.push(`<div class="fr-pin s-${o.status}" data-pin="${o.id}" style="left:${(cx / view.w) * 100}%;top:${(cy / view.h) * 100}%"><i></i>${o.id}</div>`);
  }
  const base = `/img/floors/${plan}-${orient}`;
  return `
    <img class="fr-img" src="${base}.webp" width="${view.w}" height="${view.h}" alt="Furnished 3D view of the ${floorLabel}" decoding="async" draggable="false" />
    <svg class="fr-svg" viewBox="0 0 ${view.w} ${view.h}" preserveAspectRatio="none" role="group" aria-label="Offices on the ${floorLabel}">${polys.join('')}</svg>
    <div class="fr-pins" aria-hidden="true">${pins.join('')}</div>`;
}

/** Terrace / balcony tags as printed in the brochure. x, y are percentages of the layer. */
export function outdoorTags(list: { kind: string; size: string; px: number; py: number }[]) {
  if (!list.length) return '';
  return `<div class="od-layer">${list.map((l) =>
    `<div class="od-label${l.px > 62 ? ' od-flip' : ''}" style="left:${l.px}%;top:${l.py}%" role="note" aria-label="${l.kind} ${l.size}"><i></i><span><b>${l.kind}</b>${l.size}</span></div>`).join('')}</div>`;
}

/** Collapse tags that would overlap office pins or each other to a dot (tap a dot to read it). */
export function declutter(layer: HTMLElement | null) {
  if (!layer) return;
  const tags = [...layer.querySelectorAll<HTMLElement>('.od-label')];
  if (!tags.length) return;
  tags.forEach((t) => t.classList.remove('od-mini', 'od-hide'));
  const pad = 3;
  const hit = (a: DOMRect, b: DOMRect) => a.left < b.right + pad && b.left < a.right + pad && a.top < b.bottom + pad && b.top < a.bottom + pad;
  const kept: DOMRect[] = [...layer.querySelectorAll<Element>('.fr-pin, .pl-o-num')].map((p) => p.getBoundingClientRect());
  const minis: HTMLElement[] = [];
  for (const t of tags) {
    const r = t.querySelector('span')!.getBoundingClientRect();
    if (kept.some((k) => hit(r, k))) { t.classList.add('od-mini'); minis.push(t); }
    else kept.push(r);
  }
  // a dot that would sit on top of a readable tag is left out until the visitor zooms in
  for (const t of minis) {
    const r = t.querySelector('i')!.getBoundingClientRect();
    if (kept.some((k) => hit(r, k))) t.classList.add('od-hide');
  }
}
