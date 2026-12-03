// The office shell: floor, slab, walls, glazing, door, partitions, washrooms and ceiling.
import * as THREE from 'three';
import type { Layout, Rect, Side } from '../layout/engine';
import { Batch, G, Mats } from './kit';

export const H = 11;          // floor to ceiling (brochure: 11 ft tall offices)
const T = 0.5;                // outer wall thickness
const PT = 0.12;              // partition thickness

export interface Shell {
  shell: THREE.Group;         // always visible
  caps: THREE.Group;          // cut-wall tops, follow the cut height
  partitions: THREE.Group;    // glass rooms (furnished only)
  ceiling: THREE.Group;       // walk-in only
}

export function buildShell(L: Layout, M: Mats): Shell {
  const { W, D } = L;
  const ox = -W / 2, oz = -D / 2;
  const shell = new THREE.Group();
  const b = new Batch();          // shell parts
  const cb = new Batch();         // caps
  const pb = new Batch();         // partitions
  const pcb = new Batch();        // partition caps
  const m4 = (x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = 0) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x + ox, y, z + oz), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz));

  // floor + slab
  const tiles = M.floor.map!;
  tiles.repeat.set(W / 8, D / 8);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), M.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  shell.add(floor);
  b.add(G.box, M.slab, m4(W / 2, -0.47, D / 2, W + T * 2 + 0.6, 0.9, D + T * 2 + 0.6), false); // top sits just below the floor

  // ---- outer walls ----
  const sideSeg = (s: Side): [number, number, number, number] => {
    switch (s) {
      case 'front': return [-T, -T / 2, W + T, -T / 2];
      case 'back': return [-T, D + T / 2, W + T, D + T / 2];
      case 'left': return [-T / 2, 0, -T / 2, D];
      case 'right': return [W + T / 2, 0, W + T / 2, D];
    }
  };
  const solid = (x0: number, z0: number, x1: number, z1: number, th: number, h0 = 0, h1 = H, mat: THREE.Material = M.wall, capMat: THREE.Material = M.wallCap, batch = b, capBatch = cb) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 0.05) return;
    const horiz = Math.abs(z1 - z0) < 1e-6;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    batch.add(G.box, mat, m4(cx, (h0 + h1) / 2, cz, horiz ? len : th, h1 - h0, horiz ? th : len));
    if (h0 < 0.5) capBatch.add(G.box, capMat, m4(cx, 0.02, cz, horiz ? len + 0.02 : th + 0.04, 0.04, horiz ? th + 0.04 : len + 0.02), false);
  };

  for (const s of ['front', 'back', 'left', 'right'] as Side[]) {
    const [x0, z0, x1, z1] = sideSeg(s);
    const horiz = s === 'front' || s === 'back';
    if (L.glass.includes(s)) {
      glazing(b, cb, M, m4, x0, z0, x1, z1, horiz);
      continue;
    }
    if (L.door.side === s) {
      const a = L.door.at, h = L.door.width / 2 + 0.25;
      if (horiz) {
        solid(x0, z0, a - h, z1, T); solid(a + h, z0, x1, z1, T);
        solid(a - h, z0, a + h, z1, T, 7.6, H);
      } else {
        solid(x0, z0, x1, a - h, T); solid(x0, a + h, x1, z1, T);
        solid(x0, a - h, x1, a + h, T, 7.6, H);
      }
      entrance(shell, M, L, ox, oz);
    } else {
      solid(x0, z0, x1, z1, T);
    }
  }
  // RCC columns at the corners
  for (const [cx, cz] of [[0, 0], [W, 0], [0, D], [W, D]]) {
    b.add(G.box, M.column, m4(cx, H / 2, cz, 1.2, H, 1.2));
    cb.add(G.box, M.wallCap, m4(cx, 0.02, cz, 1.22, 0.04, 1.22), false);
  }

  // ---- washrooms / pantry: solid rooms from the plan ----
  for (const z of L.zones.filter((q) => q.kind === 'washroom' || q.kind === 'pantry')) {
    const r = z.rect;
    b.add(G.box, M.wetFloor, m4((r.x0 + r.x1) / 2, 0.02, (r.z0 + r.z1) / 2, r.x1 - r.x0, 0.04, r.z1 - r.z0), false);
    const doorSide = interiorSide(r, W, D);
    for (const [s, seg] of roomSides(r)) {
      if (onBoundary(s, r, W, D)) continue;
      const [x0, z0, x1, z1] = seg;
      if (s === doorSide) {
        // closed walnut door in the middle of this side
        const horiz = s === 'front' || s === 'back';
        const len = horiz ? x1 - x0 : z1 - z0;
        const dw = Math.min(2.6, len - 0.6);
        const a0 = (horiz ? x0 : z0) + (len - dw) / 2, a1 = a0 + dw;
        if (horiz) { solid(x0, z0, a0, z1, PT * 2); solid(a1, z0, x1, z1, PT * 2); solid(a0, z0, a1, z1, PT * 2, 7.2, H); b.add(G.box, M.door, m4((a0 + a1) / 2, 3.6, z0, dw, 7.2, 0.14)); }
        else { solid(x0, z0, x1, a0, PT * 2); solid(x0, a1, x1, z1, PT * 2); solid(x0, a0, x1, a1, PT * 2, 7.2, H); b.add(G.box, M.door, m4(x0, 3.6, (a0 + a1) / 2, 0.14, 7.2, dw)); }
      } else solid(x0, z0, x1, z1, PT * 2);
    }
  }

  // ---- glass rooms (cabins, meeting, conference): partitions with black frames ----
  for (const z of L.zones.filter((q) => q.enclosed === 'glass')) {
    const r = z.rect;
    const doorSide = interiorSide(r, W, D);
    for (const [s, seg] of roomSides(r)) {
      if (onBoundary(s, r, W, D)) continue;
      partition(pb, pcb, M, m4, seg, s === doorSide ? (s === 'back' || s === 'front' ? doorAtEnd(r, W) : (r.z0 + r.z1) / 2) : null, s);
    }
  }

  shell.add(b.build());
  const caps = cb.build();
  const partitions = pb.build();
  const pcaps = pcb.build();
  pcaps.userData.partitionCaps = true;
  caps.add(pcaps);
  return { shell, caps, partitions, ceiling: ceiling(M, W, D) };
}

type Seg = [number, number, number, number];
function roomSides(r: Rect): [Side, Seg][] {
  return [
    ['front', [r.x0, r.z0, r.x1, r.z0]],
    ['back', [r.x0, r.z1, r.x1, r.z1]],
    ['left', [r.x0, r.z0, r.x0, r.z1]],
    ['right', [r.x1, r.z0, r.x1, r.z1]],
  ];
}
function onBoundary(s: Side, r: Rect, W: number, D: number) {
  const e = 0.6;
  return (s === 'front' && r.z0 < e) || (s === 'back' && r.z1 > D - e) || (s === 'left' && r.x0 < e) || (s === 'right' && r.x1 > W - e);
}
/** The side of a room that faces the open office (for its door). */
function interiorSide(r: Rect, W: number, D: number): Side {
  const cands: [Side, number][] = [
    ['back', D - r.z1], ['front', r.z0], ['left', r.x0], ['right', W - r.x1],
  ];
  return cands.sort((a, b) => b[1] - a[1])[0][0];
}
function doorAtEnd(r: Rect, W: number) {
  // put the door at the end of the partition nearer the middle of the office
  return r.x0 + (r.x1 - r.x0) / 2 < W / 2 ? r.x1 - 2.2 : r.x0 + 2.2;
}

type M4 = (x: number, y: number, z: number, sx: number, sy: number, sz: number, ry?: number) => THREE.Matrix4;

function glazing(b: Batch, cb: Batch, M: Mats, m4: M4, x0: number, z0: number, x1: number, z1: number, horiz: boolean) {
  const len = horiz ? x1 - x0 : z1 - z0;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const sx = horiz ? len : 0.08, sz = horiz ? 0.08 : len;
  b.add(G.box, M.glass, m4(cx, H / 2, cz, sx, H, sz), false);
  // sill and head
  b.add(G.box, M.frame, m4(cx, 0.15, cz, horiz ? len : 0.35, 0.3, horiz ? 0.35 : len));
  b.add(G.box, M.frame, m4(cx, H - 0.15, cz, horiz ? len : 0.3, 0.3, horiz ? 0.3 : len));
  b.add(G.box, M.frame, m4(cx, 8.4, cz, horiz ? len : 0.16, 0.12, horiz ? 0.16 : len), false);
  // mullions about every 4.5 ft
  const n = Math.max(1, Math.round(len / 4.5));
  for (let i = 0; i <= n; i++) {
    const t = (horiz ? x0 : z0) + (len * i) / n;
    b.add(G.box, M.frame, m4(horiz ? t : cx, H / 2, horiz ? cz : t, horiz ? 0.16 : 0.32, H, horiz ? 0.32 : 0.16), i % 2 === 0);
  }
  cb.add(G.box, M.capBlack, m4(cx, 0.02, cz, horiz ? len : 0.36, 0.04, horiz ? 0.36 : len), false);
}

function partition(b: Batch, cb: Batch, M: Mats, m4: M4, seg: Seg, doorAt: number | null, s: Side) {
  const [x0, z0, x1, z1] = seg;
  const horiz = s === 'front' || s === 'back';
  const a0 = horiz ? x0 : z0, a1 = horiz ? x1 : z1;
  const pieces: [number, number][] = doorAt == null ? [[a0, a1]] : [[a0, doorAt - 1.6], [doorAt + 1.6, a1]];
  const at = (a: number, y: number, len: number, h: number, th: number) =>
    horiz ? m4(a, y, z0, len, h, th) : m4(x0, y, a, th, h, len);
  for (const [p0, p1] of pieces) {
    const len = p1 - p0;
    if (len < 0.3) continue;
    const c = (p0 + p1) / 2;
    b.add(G.box, M.glass, at(c, H / 2, len, H, 0.05), false);
    b.add(G.box, M.frame, at(c, 0.06, len, 0.12, 0.14), false);
    b.add(G.box, M.frame, at(c, H - 0.06, len, 0.12, 0.14), false);
    const n = Math.max(1, Math.round(len / 3.6));
    for (let i = 0; i <= n; i++) b.add(G.box, M.frame, at(p0 + (len * i) / n, H / 2, 0.08, H, 0.14), false);
    cb.add(G.box, M.capBlack, at(c, 0.02, len, 0.04, 0.16), false);
  }
  if (doorAt != null) {
    // glass door head
    b.add(G.box, M.frame, at(doorAt, 7.35, 3.2, 0.1, 0.14), false);
    b.add(G.box, M.glass, at(doorAt, (7.4 + H) / 2, 3.2, H - 7.4, 0.05), false);
  }
}

function entrance(g: THREE.Group, M: Mats, L: Layout, ox: number, oz: number) {
  const { W, D, door } = L;
  const horiz = door.side === 'front' || door.side === 'back';
  const out = door.side === 'back' || door.side === 'right' ? 1 : -1;
  // lobby floor strip outside the door
  const strip = new THREE.Mesh(G.plane, M.lobbyFloor);
  strip.rotation.x = -Math.PI / 2;
  const len = horiz ? W + 1 : D + 1;
  if (horiz) { strip.scale.set(len, 7, 1); strip.position.set(W / 2 + ox, 0.005, (door.side === 'back' ? D + T + 3.5 : -T - 3.5) + oz); }
  else { strip.scale.set(7, len, 1); strip.position.set((door.side === 'right' ? W + T + 3.5 : -T - 3.5) + ox, 0.005, D / 2 + oz); }
  strip.receiveShadow = true;
  g.add(strip);
  // walnut door leaf, swung open into the lobby
  const leaf = new THREE.Mesh(G.box, M.door);
  leaf.scale.set(3.2, 7.4, 0.16);
  leaf.position.set(1.6, 3.7, 0);
  leaf.castShadow = true;
  const handle = new THREE.Mesh(G.box, M.brass);
  handle.scale.set(0.08, 1.4, 0.08);
  handle.position.set(2.9, 3.6, 0.15 * out);
  const hinge = new THREE.Group();
  hinge.add(leaf, handle);
  const a = door.at;
  const wallLine = door.side === 'back' ? D + T : door.side === 'front' ? -T : door.side === 'right' ? W + T : -T;
  if (horiz) { hinge.position.set(a - door.width / 2 + ox, 0, wallLine + oz); hinge.rotation.y = out > 0 ? -1.2 : 1.2; }
  else { hinge.position.set(wallLine + ox, 0, a - door.width / 2 + oz); hinge.rotation.y = Math.PI / 2 + (out > 0 ? 1.2 : -1.2); }
  g.add(hinge);
}

function ceiling(M: Mats, W: number, D: number) {
  const g = new THREE.Group();
  const c = new THREE.Mesh(new THREE.PlaneGeometry(W + 1, D + 1), M.ceiling);
  c.rotation.x = Math.PI / 2;
  c.position.y = H;
  g.add(c);
  const b = new Batch();
  const nx = Math.max(1, Math.round(W / 8)), nz = Math.max(1, Math.round(D / 8));
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = -W / 2 + (W / nx) * (i + 0.5), z = -D / 2 + (D / nz) * (j + 0.5);
    b.add(G.box, M.lightPanel, new THREE.Matrix4().compose(new THREE.Vector3(x, H - 0.03, z), new THREE.Quaternion(), new THREE.Vector3(3.6, 0.06, 0.4)), false);
  }
  g.add(b.build());
  g.traverse((o) => { o.castShadow = false; });
  return g;
}
