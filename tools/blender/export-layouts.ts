// Exports everything Blender needs to build a furnished floor: plan geometry plus the
// furniture the layout engine places in each office, converted to plan feet.
// Run: npx --yes tsx tools/blender/export-layouts.ts
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { layoutOffice } from '../../src/layout/engine';
import type { Office } from '../../src/data';

const data = JSON.parse(readFileSync('public/data/offices.json', 'utf8'));
const plans = JSON.parse(readFileSync('public/data/floorplans.json', 'utf8'));
type PSide = 'n' | 's' | 'e' | 'w';
const OPP: Record<PSide, PSide> = { n: 's', s: 'n', e: 'w', w: 'e' };

// same window choice as the engine's canonical()
function windowSide(o: Office): PSide {
  const g = o.geo; const X = g.x, Y = g.y;
  const len = (s: PSide) => (s === 'n' || s === 's' ? X : Y);
  if (g.door && g.glass.includes(OPP[g.door as PSide])) return OPP[g.door as PSide];
  if (g.glass.length) return [...g.glass].sort((a, b) => len(b as PSide) - len(a as PSide))[0] as PSide;
  return g.door ? OPP[g.door as PSide] : 'n';
}

const REP: Record<string, number> = { third: 3, fourth: 4, typical: 9, twelfth: 12, seventeenth: 17 };
mkdirSync('work/blender', { recursive: true });
const out: any = { meta: plans.meta, plans: {} };
for (const [name, floor] of Object.entries(REP)) {
  const plan = plans.plans[name];
  const offices = (data.offices as Office[]).filter((o) => o.floor === floor);
  out.plans[name] = {
    floors: plan.floors, plan,
    offices: offices.map((o) => {
      const L = layoutOffice(o);
      const xs = o.polygon.map((p) => p[0]), ys = o.polygon.map((p) => p[1]);
      const bx = Math.min(...xs), by = Math.min(...ys);
      const X = o.geo.x, Y = o.geo.y, win = windowSide(o);
      // canonical (u, v) -> plan (x, y)
      const inv = (u: number, v: number): [number, number] => {
        let px = 0, py = 0;
        switch (win) {
          case 'n': px = u; py = v; break;
          case 's': px = X - u; py = Y - v; break;
          case 'w': px = v; py = Y - u; break;
          case 'e': px = X - v; py = u; break;
        }
        return [bx + px, by + py];
      };
      const dir = (rot: number): number => { // plan angle of the facing direction
        const [x0, y0] = inv(0, 0), [x1, y1] = inv(Math.sin(rot), Math.cos(rot));
        return Math.atan2(y1 - y0, x1 - x0);
      };
      const items = L.items.map((it) => {
        const across = Math.abs(Math.sin(it.rot)) > 0.7;
        let len = across ? it.d : it.w, dep = across ? it.w : it.d, rot = it.rot;
        if ((it.kind === 'confTable' || it.kind === 'meetTable' || it.kind === 'screen' || it.kind === 'pendant') && it.d > it.w) {
          rot = Math.PI / 2; len = it.d; dep = it.w;
        }
        const [x, y] = inv(it.x, it.z);
        return { kind: it.kind, x, y, len, dep, ang: dir(rot), zone: it.zone };
      });
      const zones = L.zones.map((z) => {
        const a = inv(z.rect.x0, z.rect.z0), b = inv(z.rect.x1, z.rect.z1);
        return { kind: z.kind, label: z.label, enclosed: z.enclosed,
          rect: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])] };
      });
      const [dx, dy] = L.door.side === 'front' || L.door.side === 'back'
        ? inv(L.door.at, L.door.side === 'front' ? 0 : L.D)
        : inv(L.door.side === 'left' ? 0 : L.W, L.door.at);
      const o0 = inv(0, 0), ou = inv(1, 0), ov = inv(0, 1);
      const frame = { o: o0, u: [ou[0] - o0[0], ou[1] - o0[1]], v: [ov[0] - o0[0], ov[1] - o0[1]] };
      const canon = { items: L.items, zones: L.zones, door: L.door };
      return { id: o.id, slot: o.slot, frame, canon, sqft: o.sqft, polygon: o.polygon, win, glass: o.geo.glass,
        door: { x: dx, y: dy, width: L.door.width }, items, zones, summary: L.summary, W: L.W, D: L.D };
    }),
  };
}
writeFileSync('work/blender/scene.json', JSON.stringify(out));
console.log(Object.entries(out.plans).map(([k, v]: any) => `${k}: ${v.offices.length} offices, ${v.offices.reduce((s: number, o: any) => s + o.items.length, 0)} items`).join('\n'));
