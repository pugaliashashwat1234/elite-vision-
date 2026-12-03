// Draws one floor as a clean SVG plan from the traced data (1 SVG unit = 1 ft, road at the bottom).

import { Office, Plan, PlanSet, Poly, fmt } from '../data';

const path = (p: Poly) => 'M' + p.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L') + 'Z';

/** A good label point inside a polygon (approximate pole of inaccessibility). */
export function labelPoint(p: Poly): [number, number] {
  const xs = p.map((q) => q[0]);
  const ys = p.map((q) => q[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  let best: [number, number] = [(x0 + x1) / 2, (y0 + y1) / 2];
  let bestD = -1;
  const step = Math.max(0.5, Math.min(x1 - x0, y1 - y0) / 24);
  for (let x = x0 + step / 2; x < x1; x += step) {
    for (let y = y0 + step / 2; y < y1; y += step) {
      if (!inside(p, x, y)) continue;
      const d = edgeDist(p, x, y);
      if (d > bestD) { bestD = d; best = [x, y]; }
    }
  }
  return best;
}

export function inside(p: Poly, x: number, y: number) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

function edgeDist(p: Poly, x: number, y: number) {
  let m = Infinity;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, ay] = p[j], [bx, by] = p[i];
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    m = Math.min(m, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  }
  return m;
}

export function bbox(p: Poly) {
  const xs = p.map((q) => q[0]);
  const ys = p.map((q) => q[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

/** The shared frame for every floor, so stepping floors keeps the building in place. */
export function frame(ps: PlanSet) {
  const b = ps.bounds;
  const pad = 3;
  return { x: b.x0 - pad, y: b.y0 - pad, w: b.x1 - b.x0 + pad * 2, h: ps.meta.roadY + 16 - (b.y0 - pad) };
}

export function planSvgInner(ps: PlanSet, plan: Plan, offices: Office[]) {
  const f = frame(ps);
  const roadY = ps.meta.roadY;
  const out: string[] = [];

  // site: setback + road
  out.push(`<rect class="pl-site" x="${f.x - 400}" y="${f.y - 400}" width="${f.w + 800}" height="${roadY - f.y + 400}"/>`);
  out.push(`<rect class="pl-road" x="${f.x - 400}" y="${roadY}" width="${f.w + 800}" height="200"/>`);
  out.push(`<line class="pl-road-edge" x1="${f.x - 400}" x2="${f.x + f.w + 400}" y1="${roadY}" y2="${roadY}"/>`);
  out.push(`<line class="pl-road-mark" x1="${f.x - 400}" x2="${f.x + f.w + 400}" y1="${roadY + 12}" y2="${roadY + 12}"/>`);
  out.push(`<text class="pl-road-text" x="${f.x + f.w / 2}" y="${roadY + 7.4}">30.00 M WIDE ROAD</text>`);

  // outdoor
  for (const t of plan.terraces) out.push(`<path class="pl-terrace" d="${path(t)}"/>`);
  for (const t of plan.balconies) out.push(`<path class="pl-balcony" d="${path(t)}"/>`);

  // slab & core
  out.push(`<path class="pl-slab" d="${path(plan.slab)}"/>`);
  for (const l of plan.lobby) out.push(`<path class="pl-lobby" d="${path(l)}"/>`);
  for (const s of plan.stairs) {
    const b = bbox(s);
    const vertical = b.y1 - b.y0 > b.x1 - b.x0;
    let treads = '';
    const n = 14;
    for (let i = 1; i < n; i++) {
      if (vertical) {
        const y = b.y0 + ((b.y1 - b.y0) * i) / n;
        treads += `M${b.x0} ${y.toFixed(2)}H${b.x1}`;
      } else {
        const x = b.x0 + ((b.x1 - b.x0) * i) / n;
        treads += `M${x.toFixed(2)} ${b.y0}V${b.y1}`;
      }
    }
    out.push(`<g class="pl-stair"><path d="${path(s)}"/><path class="pl-tread" d="${treads}"/></g>`);
  }
  for (const l of plan.lifts) {
    const b = bbox(l);
    out.push(`<g class="pl-lift"><path d="${path(l)}"/><path class="pl-lift-x" d="M${b.x0 + 0.8} ${b.y0 + 0.8}L${b.x1 - 0.8} ${b.y1 - 0.8}M${b.x1 - 0.8} ${b.y0 + 0.8}L${b.x0 + 0.8} ${b.y1 - 0.8}"/></g>`);
  }

  // showrooms on the 3rd floor podium
  for (const s of plan.showrooms) {
    const [lx, ly] = labelPoint(s.poly);
    const b = bbox(s.poly);
    const rot = b.y1 - b.y0 > b.x1 - b.x0 ? ` transform="rotate(-90 ${lx.toFixed(2)} ${ly.toFixed(2)})"` : '';
    out.push(`<g class="pl-shop" data-showroom="${s.id}" tabindex="0" role="button" aria-label="Showroom ${s.id}"><path d="${path(s.poly)}"/><text x="${lx.toFixed(2)}" y="${ly.toFixed(2)}" class="pl-shop-t"${rot}>SHOWROOM ${s.id}</text></g>`);
  }

  // washrooms / pantries
  for (const w of plan.wet) out.push(`<path class="pl-wet" d="${path(w.poly)}"/>`);

  // offices (interactive)
  for (const o of offices) {
    if (!o.polygon) continue;
    const d = path(o.polygon);
    const [lx, ly] = labelPoint(o.polygon);
    const b = bbox(o.polygon);
    const narrow = b.x1 - b.x0 < 12 || b.y1 - b.y0 < 12;
    const fs = narrow ? 2.9 : 3.5;
    out.push(`<g class="pl-office s-${o.status}" data-office="${o.id}" tabindex="0" role="button"
      aria-label="Office ${o.id}, ${fmt(o.sqft)} square feet, ${o.status}">
      <clipPath id="clip-${o.id}"><path d="${d}"/></clipPath>
      <path class="pl-o-fill" d="${d}"/>
      <path class="pl-o-ring" d="${d}" clip-path="url(#clip-${o.id})"/>
      <text class="pl-o-num" x="${lx.toFixed(2)}" y="${(ly - 0.4).toFixed(2)}" font-size="${fs}">${o.id}</text>
      <text class="pl-o-size" x="${lx.toFixed(2)}" y="${(ly + fs * 0.78).toFixed(2)}" font-size="${fs * 0.64}">${fmt(o.sqft)} sq ft</text>
    </g>`);
  }
  return out.join('');
}
