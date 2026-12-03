// A small top-down drawing of the suggested layout (canonical frame, window at the top).

import type { Layout, Item } from './engine';

const C = {
  wall: '#0a0d12', glass: '#9ccbe8', floor: '#2c333f', zone: 'rgba(255,255,255,.04)',
  furn: '#cdbca8', wood: '#a7805a', dark: '#1a1f27', gold: '#d8b04a', wet: '#5d7280', green: '#7fa877',
};

function item(i: Item) {
  const t = `translate(${i.x.toFixed(2)} ${i.z.toFixed(2)}) rotate(${((i.rot * 180) / Math.PI).toFixed(1)})`;
  // drawn in local space with width along x and depth along z, before rotation;
  // rotations in the engine are applied around the item centre, sizes are pre-rotation footprints
  const w = i.w, d = i.d;
  switch (i.kind) {
    case 'desk': return `<rect x="${-w / 2}" y="${-d / 2}" width="${w}" height="${d}" fill="${C.furn}" rx=".15" transform="translate(${i.x} ${i.z})"/>`;
    case 'chair': case 'visitorChair': return `<circle r=".85" fill="${C.dark}" stroke="#8b94a3" stroke-width=".18" transform="${t}"/>`;
    case 'execChair': return `<circle r="1" fill="${C.dark}" stroke="${C.gold}" stroke-width=".2" transform="${t}"/>`;
    case 'execDesk': case 'receptionDesk': case 'credenza': case 'storage':
      return `<rect x="${-w / 2}" y="${-d / 2}" width="${w}" height="${d}" rx=".2" fill="${C.wood}" transform="translate(${i.x} ${i.z})"/>`;
    case 'confTable': case 'meetTable':
      return `<rect x="${-w / 2}" y="${-d / 2}" width="${w}" height="${d}" rx="${Math.min(w, d) / 2}" fill="${C.wood}" transform="translate(${i.x} ${i.z})"/>`;
    case 'roundTable': case 'coffeeTable':
      return `<ellipse rx="${w / 2}" ry="${d / 2}" fill="${C.wood}" transform="translate(${i.x} ${i.z})"/>`;
    case 'sofa': return `<rect x="${-w / 2}" y="${-d / 2}" width="${w}" height="${d}" rx=".6" fill="#7d7468" transform="translate(${i.x} ${i.z})"/>`;
    case 'armchair': return `<rect x="-1.2" y="-1.2" width="2.4" height="2.4" rx=".5" fill="#7d7468" transform="${t}"/>`;
    case 'plant': return `<circle r="${w / 2}" fill="${C.green}" transform="translate(${i.x} ${i.z})"/>`;
    case 'rug': return `<rect x="${-w / 2}" y="${-d / 2}" width="${w}" height="${d}" rx=".3" fill="rgba(205,188,168,.12)" transform="translate(${i.x} ${i.z})"/>`;
    case 'featureWall': return `<rect x="${-w / 2}" y="${-d / 2}" width="${w}" height="${d}" fill="${C.gold}" transform="translate(${i.x} ${i.z})"/>`;
    default: return '';
  }
}

export function miniPlanSvg(L: Layout, opts: { labels?: boolean } = {}) {
  const pad = 1.5;
  const out: string[] = [];
  out.push(`<rect x="0" y="0" width="${L.W}" height="${L.D}" fill="${C.floor}"/>`);
  for (const z of L.zones) {
    const r = z.rect;
    const fill = z.kind === 'washroom' || z.kind === 'pantry' ? C.wet : z.enclosed ? 'rgba(156,203,232,.06)' : 'none';
    const stroke = z.enclosed === 'glass' ? C.glass : z.enclosed === 'solid' ? C.wall : 'none';
    out.push(`<rect x="${r.x0}" y="${r.z0}" width="${r.x1 - r.x0}" height="${r.z1 - r.z0}" fill="${fill}" stroke="${stroke}" stroke-width="${z.enclosed === 'glass' ? 0.25 : 0.4}"/>`);
  }
  for (const i of L.items.filter((x) => x.kind === 'rug')) out.push(item(i));
  for (const i of L.items.filter((x) => x.kind !== 'rug' && x.kind !== 'pendant' && x.kind !== 'screen')) out.push(item(i));
  // outer walls, glazing, door
  const wallW = 0.7;
  const sides: Record<string, [number, number, number, number]> = {
    front: [0, 0, L.W, 0], back: [0, L.D, L.W, L.D], left: [0, 0, 0, L.D], right: [L.W, 0, L.W, L.D],
  };
  for (const [k, [x1, y1, x2, y2]] of Object.entries(sides)) {
    const g = L.glass.includes(k as never);
    out.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${g ? C.glass : C.wall}" stroke-width="${g ? 0.45 : wallW}" stroke-linecap="square"/>`);
  }
  const d = L.door;
  const h = d.width / 2;
  const seg = d.side === 'back' ? [d.at - h, L.D, d.at + h, L.D] : d.side === 'front' ? [d.at - h, 0, d.at + h, 0]
    : d.side === 'left' ? [0, d.at - h, 0, d.at + h] : [L.W, d.at - h, L.W, d.at + h];
  out.push(`<line x1="${seg[0]}" y1="${seg[1]}" x2="${seg[2]}" y2="${seg[3]}" stroke="${C.gold}" stroke-width=".9"/>`);
  if (opts.labels) {
    for (const z of L.zones) {
      if (z.kind === 'workspace' || z.kind === 'washroom' || z.kind === 'pantry') continue;
      const r = z.rect;
      out.push(`<text x="${(r.x0 + r.x1) / 2}" y="${r.z1 - 0.8}" font-size="1.3" fill="rgba(255,255,255,.7)" text-anchor="middle" font-family="Manrope">${z.label}</text>`);
    }
  }
  return `<svg viewBox="${-pad} ${-pad} ${L.W + pad * 2} ${L.D + pad * 2}" preserveAspectRatio="xMidYMid meet">${out.join('')}</svg>`;
}
