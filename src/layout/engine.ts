// Auto-layout engine: furnishes any office from its real dimensions.
// Shared by the details panel (capacity + mini plan) and the 3D fit-out (stage 4).
//
// Canonical frame (feet): x runs across the main window wall (0..W), z runs from the
// window (z = 0) to the far wall (z = D). Everything is a plain rectangle.

import type { Office } from '../data';

export type Side = 'front' | 'back' | 'left' | 'right';
export interface Rect { x0: number; z0: number; x1: number; z1: number }
export type ItemKind =
  | 'desk' | 'chair' | 'execDesk' | 'execChair' | 'visitorChair' | 'credenza' | 'confTable' | 'meetTable'
  | 'roundTable' | 'sofa' | 'armchair' | 'coffeeTable' | 'receptionDesk' | 'featureWall' | 'plant' | 'rug'
  | 'storage' | 'pendant' | 'screen';
/**
 * x/z = centre, w/d = footprint along world x/z, rot = the direction the user of the item faces
 * (rotation about y; 0 faces +z, i.e. away from the window). Desks share the rot of their chair.
 */
export interface Item { kind: ItemKind; x: number; z: number; w: number; d: number; rot: number; zone?: string }
export type ZoneKind = 'cabin' | 'meeting' | 'conference' | 'discussion' | 'reception' | 'workspace' | 'lounge' | 'washroom' | 'pantry';
export interface Zone { kind: ZoneKind; label: string; rect: Rect; enclosed: 'glass' | 'solid' | null }
export interface Door { side: Side; at: number; width: number } // at = centre, along the wall (x for front/back, z for left/right)

export interface Layout {
  W: number; D: number; sqft: number;
  glass: Side[];            // glazed walls (front is always the main window)
  door: Door;
  zones: Zone[];
  items: Item[];
  capacity: { cabins: number; workstations: number; meeting: number; conference: number; discussion: number; reception: boolean; lounge: boolean };
  summary: string;          // "Fits 1 director cabin · 10 workstations · reception"
}

type PSide = 'n' | 's' | 'e' | 'w';
const OPP: Record<PSide, PSide> = { n: 's', s: 'n', e: 'w', w: 'e' };

const AISLE = 3.5;
const SEAT = 4; // seat spacing along a bench
const DESK_D = 2.5;
const CHAIR_D = 2.5;

const overlap = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
const grow = (r: Rect, m: number): Rect => ({ x0: r.x0 - m, z0: r.z0 - m, x1: r.x1 + m, z1: r.z1 + m });
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Map the plan geometry into the canonical window-at-front frame. */
function canonical(o: Office) {
  const g = o.geo;
  const X = g.x, Y = g.y;
  const len = (s: PSide) => (s === 'n' || s === 's' ? X : Y);
  let win: PSide;
  if (g.door && g.glass.includes(OPP[g.door as PSide])) win = OPP[g.door as PSide];
  else if (g.glass.length) win = [...g.glass].sort((a, b) => len(b as PSide) - len(a as PSide))[0] as PSide;
  else win = g.door ? OPP[g.door as PSide] : 'n';

  // rotation (no mirroring) that sends the window wall to z = 0
  const map = (px: number, py: number): [number, number] => {
    switch (win) {
      case 'n': return [px, py];
      case 's': return [X - px, Y - py];
      case 'w': return [Y - py, px];
      case 'e': return [py, X - px];
    }
  };
  const W = win === 'n' || win === 's' ? X : Y;
  const D = win === 'n' || win === 's' ? Y : X;
  const sideOf = (s: PSide): Side => {
    if (s === win) return 'front';
    if (s === OPP[win]) return 'back';
    // which canonical side does plan side s land on? test its midpoint
    const mid: Record<PSide, [number, number]> = { n: [X / 2, 0], s: [X / 2, Y], w: [0, Y / 2], e: [X, Y / 2] };
    const [u] = map(...mid[s]);
    return u < W / 2 ? 'left' : 'right';
  };
  const glass = (g.glass as PSide[]).map(sideOf);
  if (!glass.includes('front')) glass.unshift('front');

  const dside = sideOf((g.door ?? OPP[win]) as PSide);
  // door position along its wall
  const at0 = g.doorAt ?? 0.5;
  const ps = (g.door ?? OPP[win]) as PSide;
  const pt: [number, number] = ps === 'n' || ps === 's' ? [X * at0, ps === 'n' ? 0 : Y] : [ps === 'w' ? 0 : X, Y * at0];
  const [du, dv] = map(...pt);
  const door: Door = { side: dside, at: dside === 'front' || dside === 'back' ? du : dv, width: 3.5 };
  const wl = dside === 'front' || dside === 'back' ? W : D;
  door.at = clamp(door.at, 2.6, wl - 2.6);

  const wet: Rect[] = g.wet.map(([a, b, c, d]) => {
    const [u0, v0] = map(a, b);
    const [u1, v1] = map(c, d);
    return { x0: Math.min(u0, u1), z0: Math.min(v0, v1), x1: Math.max(u0, u1), z1: Math.max(v0, v1) };
  });
  return { W, D, glass: [...new Set(glass)], door, wet };
}

/** Rectangle just inside the door that must stay clear. */
function doorClear(door: Door, W: number, D: number, depth = 4.5): Rect {
  const h = door.width / 2 + 0.6;
  switch (door.side) {
    case 'back': return { x0: door.at - h, z0: D - depth, x1: door.at + h, z1: D };
    case 'front': return { x0: door.at - h, z0: 0, x1: door.at + h, z1: depth };
    case 'left': return { x0: 0, z0: door.at - h, x1: depth, z1: door.at + h };
    case 'right': return { x0: W - depth, z0: door.at - h, x1: W, z1: door.at + h };
  }
}

export function layoutOffice(o: Office): Layout {
  const { W, D, glass, door, wet } = canonical(o);
  const sqft = o.sqft;
  const zones: Zone[] = [];
  const items: Item[] = [];
  const occupied: Rect[] = [];
  const inside = (r: Rect) => r.x0 >= -0.01 && r.z0 >= -0.01 && r.x1 <= W + 0.01 && r.z1 <= D + 0.01;
  const free = (r: Rect, extra: Rect[] = []) => inside(r) && ![...occupied, ...extra].some((q) => overlap(r, q));

  // washrooms / pantry are fixed rooms from the plan
  const hasPantry = o.features.includes('pantry');
  const wetSorted = [...wet].sort((a, b) => (a.x1 - a.x0) * (a.z1 - a.z0) - (b.x1 - b.x0) * (b.z1 - b.z0));
  wet.forEach((r) => {
    const isPantry = hasPantry && wet.length > 1 && r === wetSorted[0];
    zones.push({ kind: isPantry ? 'pantry' : 'washroom', label: isPantry ? 'Pantry' : 'Washroom', rect: r, enclosed: 'solid' });
    occupied.push(grow(r, 0.4));
  });
  const dc = doorClear(door, W, D);
  occupied.push(dc);

  // ---------- window band: cabin(s) + meeting / conference / discussion ----------
  const big = sqft > 900;
  const huge = sqft > 1500;
  const cabD = W < 14 ? 10 : 11;
  const roomsA: { kind: ZoneKind; w: number; d: number }[] = [];
  let cabins = 0, meeting = 0, conference = 0, discussion = 0;
  if (W < 16) {
    roomsA.push({ kind: 'cabin', w: W, d: cabD });
    cabins = 1;
  } else {
    const cw = clamp(W * 0.48, 11, 14);
    roomsA.push({ kind: 'cabin', w: cw, d: 12 });
    cabins = 1;
    if (huge) { roomsA.push({ kind: 'cabin', w: cw, d: 12 }); cabins = 2; }
    let rem = W - roomsA.reduce((a, r) => a + r.w, 0);
    if (big && rem >= 12) {
      const along = rem >= 17;
      roomsA.push({ kind: 'conference', w: along ? Math.min(rem, 19) : Math.min(rem, 14), d: along ? 12.5 : 17 });
      conference = 8;
      rem -= roomsA[roomsA.length - 1].w;
    }
    if (rem >= 10 && (huge || (!big && sqft >= 750))) {
      roomsA.push({ kind: 'meeting', w: Math.min(rem, 13), d: 11 });
      meeting = Math.min(rem, 13) >= 12 ? 6 : 4;
      rem -= roomsA[roomsA.length - 1].w;
    } else if (rem >= 6.5 && !conference) {
      roomsA.push({ kind: 'discussion', w: Math.min(rem, 10), d: 10 });
      discussion = 4;
      rem -= roomsA[roomsA.length - 1].w;
    }
    // leftover width stays open (workstations may use it)
  }
  if (D < 20 && W > D) {
    // in a shallow office keep just the cabin (plus conference room if large) along the window
    for (let k = roomsA.length - 1; k >= 0; k--) if (roomsA[k].kind === 'meeting' || roomsA[k].kind === 'discussion' || (roomsA[k].kind === 'cabin' && k > 0)) roomsA.splice(k, 1);
    meeting = 0; discussion = 0; cabins = Math.min(cabins, 1);
    if (W < 16) roomsA[0].w = 11;
  }
  // lay the window rooms out from the side furthest from the door, so the door side keeps space
  const fromLeft = door.side === 'right' || (door.side === 'back' && door.at > W / 2) || door.side === 'front';
  let cursor = fromLeft ? 0 : W;
  // shallow offices (under 20 ft deep): rooms take the full depth at the far end, with an aisle beside them
  const shallow = D < 20 && W > D;
  roomsA.forEach((r, i) => {
    const rw = shallow ? Math.min(r.w, r.kind === 'cabin' ? 12 : r.w) : r.w;
    const x0 = fromLeft ? cursor : cursor - rw;
    const x1 = x0 + rw;
    cursor = fromLeft ? x1 : x0;
    if (shallow) {
      const rect: Rect = { x0, z0: 0, x1, z1: D };
      const label = r.kind === 'cabin' ? (i === 0 ? "Director's cabin" : 'Cabin 2') : r.kind === 'conference' ? 'Conference room' : r.kind === 'meeting' ? 'Meeting room' : 'Discussion';
      zones.push({ kind: r.kind, label, rect, enclosed: r.kind === 'discussion' ? null : 'glass' });
      occupied.push(fromLeft ? { ...rect, x1: rect.x1 + AISLE } : { ...rect, x0: rect.x0 - AISLE });
      furnishRoom(r.kind, { ...rect, z1: Math.min(D, 12) }, items, i === 0);
      return;
    }
    let rect: Rect = { x0, z0: 0, x1, z1: Math.min(r.d, D * 0.45) };
    // keep clear of wet rooms in the window band
    for (const w of wet) if (overlap(rect, w)) rect = { ...rect, z1: Math.max(rect.z0 + 7, w.z0 - 0.5) };
    const label = r.kind === 'cabin' ? (cabins > 1 ? (i === 0 ? "Director's cabin" : 'Cabin 2') : "Director's cabin")
      : r.kind === 'conference' ? 'Conference room' : r.kind === 'meeting' ? 'Meeting room' : 'Discussion';
    zones.push({ kind: r.kind, label, rect, enclosed: r.kind === 'discussion' ? null : 'glass' });
    occupied.push({ ...rect, z1: rect.z1 + (r.kind === 'discussion' ? 1 : AISLE) });
    furnishRoom(r.kind, rect, items, i === 0);
  });

  // ---------- reception by the door ----------
  const rec = placeReception(door, W, D, free, items, zones, occupied, sqft);

  // ---------- lounge for the largest offices ----------
  let lounge = false;
  if (huge) {
    const lw = 11, ld = 9;
    const cands: Rect[] = [];
    for (let z = D - ld - 0.5; z > D * 0.45; z -= 1) for (let x = 0.5; x + lw < W - 0.5; x += 1) cands.push({ x0: x, z0: z, x1: x + lw, z1: z + ld });
    const spot = cands.find((r) => free(r));
    if (spot) {
      lounge = true;
      zones.push({ kind: 'lounge', label: 'Lounge', rect: spot, enclosed: null });
      occupied.push(grow(spot, 1));
      const cx = (spot.x0 + spot.x1) / 2, cz = (spot.z0 + spot.z1) / 2;
      items.push({ kind: 'rug', x: cx, z: cz, w: 9, d: 7, rot: 0, zone: 'lounge' });
      items.push({ kind: 'sofa', x: cx, z: spot.z1 - 1.6, w: 7, d: 3, rot: Math.PI, zone: 'lounge' });
      items.push({ kind: 'armchair', x: spot.x0 + 1.6, z: cz - 0.8, w: 2.6, d: 2.6, rot: Math.PI / 2, zone: 'lounge' });
      items.push({ kind: 'armchair', x: spot.x1 - 1.6, z: cz - 0.8, w: 2.6, d: 2.6, rot: -Math.PI / 2, zone: 'lounge' });
      items.push({ kind: 'coffeeTable', x: cx, z: cz - 0.6, w: 3.6, d: 2, rot: 0, zone: 'lounge' });
      items.push({ kind: 'plant', x: spot.x1 - 0.8, z: spot.z1 - 0.8, w: 1.4, d: 1.4, rot: 0, zone: 'lounge' });
    }
  }

  // ---------- workstations fill the rest ----------
  const ws = placeWorkstations(W, D, free, items);
  if (ws.count > 0) {
    zones.push({ kind: 'workspace', label: 'Workspace', rect: ws.rect, enclosed: null });
  }

  const capacity = { cabins, workstations: ws.count, meeting, conference, discussion, reception: rec, lounge };
  return { W, D, sqft, glass, door, zones, items, capacity, summary: summarise(capacity) };
}

function furnishRoom(kind: ZoneKind, r: Rect, items: Item[], primary: boolean) {
  const w = r.x1 - r.x0, d = r.z1 - r.z0;
  const cx = (r.x0 + r.x1) / 2;
  const zone = kind;
  if (kind === 'cabin') {
    // desk faces the room (away from the window); director sits with the view behind
    const deskW = Math.min(6, w - 3), dz = r.z0 + 3.2;
    items.push({ kind: 'execDesk', x: cx, z: dz, w: deskW, d: 2.8, rot: 0, zone });
    items.push({ kind: 'execChair', x: cx, z: dz - 2.2, w: 2.3, d: 2.3, rot: 0, zone });
    items.push({ kind: 'visitorChair', x: cx - 1.3, z: dz + 2.6, w: 1.9, d: 1.9, rot: Math.PI, zone });
    items.push({ kind: 'visitorChair', x: cx + 1.3, z: dz + 2.6, w: 1.9, d: 1.9, rot: Math.PI, zone });
    items.push({ kind: 'credenza', x: r.x0 + 0.9, z: r.z0 + Math.min(d - 2, 6), w: 1.5, d: 4.5, rot: 0, zone });
    items.push({ kind: 'plant', x: r.x1 - 1, z: r.z0 + 1, w: 1.5, d: 1.5, rot: 0, zone });
    if (w >= 13 && d >= 11) items.push({ kind: 'armchair', x: r.x1 - 1.7, z: r.z1 - 1.9, w: 2.5, d: 2.5, rot: Math.PI * 0.75, zone });
    items.push({ kind: 'rug', x: cx, z: dz + 0.6, w: Math.min(8, w - 2), d: Math.min(6, d - 3), rot: 0, zone });
    void primary;
  } else if (kind === 'conference' || kind === 'meeting') {
    const along = w >= d; // table runs along the longer side
    const seats = kind === 'conference' ? 8 : w >= 12 ? 6 : 4;
    const tl = kind === 'conference' ? 9 : seats === 6 ? 7 : 5.2;
    const tw = kind === 'conference' ? 3.8 : 3.2;
    const cz = (r.z0 + r.z1) / 2;
    items.push({ kind: kind === 'conference' ? 'confTable' : 'meetTable', x: cx, z: cz, w: along ? tl : tw, d: along ? tw : tl, rot: 0, zone });
    const per = seats / 2;
    for (let i = 0; i < per; i++) {
      const t = -tl / 2 + (tl / per) * (i + 0.5);
      if (along) {
        items.push({ kind: 'chair', x: cx + t, z: cz - tw / 2 - 1.1, w: 2, d: 2, rot: 0, zone });
        items.push({ kind: 'chair', x: cx + t, z: cz + tw / 2 + 1.1, w: 2, d: 2, rot: Math.PI, zone });
      } else {
        items.push({ kind: 'chair', x: cx - tw / 2 - 1.1, z: cz + t, w: 2, d: 2, rot: Math.PI / 2, zone });
        items.push({ kind: 'chair', x: cx + tw / 2 + 1.1, z: cz + t, w: 2, d: 2, rot: -Math.PI / 2, zone });
      }
    }
    items.push({ kind: 'pendant', x: cx, z: cz, w: along ? tl * 0.8 : 2, d: along ? 2 : tl * 0.8, rot: 0, zone });
    items.push({ kind: 'screen', x: along ? r.x1 - 0.25 : cx, z: along ? cz : r.z1 - 0.25, w: along ? 0.2 : 4.5, d: along ? 4.5 : 0.2, rot: 0, zone });
    items.push({ kind: 'plant', x: r.x0 + 0.9, z: r.z0 + 0.9, w: 1.4, d: 1.4, rot: 0, zone });
  } else if (kind === 'discussion') {
    const cz = (r.z0 + r.z1) / 2;
    items.push({ kind: 'roundTable', x: cx, z: cz, w: 3.4, d: 3.4, rot: 0, zone });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      items.push({ kind: 'chair', x: cx + Math.cos(a) * 2.6, z: cz + Math.sin(a) * 2.6, w: 2, d: 2, rot: -a - Math.PI / 2, zone });
    }
    items.push({ kind: 'pendant', x: cx, z: cz, w: 2, d: 2, rot: 0, zone });
  }
}

function placeReception(door: Door, W: number, D: number, free: (r: Rect, e?: Rect[]) => boolean, items: Item[], zones: Zone[], occupied: Rect[], sqft: number) {
  const shallowRoom = D < 20;
  const zw = shallowRoom ? 6 : sqft < 500 ? 6.5 : 8.5; // along the wall
  const zd = shallowRoom ? 5 : 6.5;                  // into the room
  const h = door.width / 2 + 0.4;
  // candidate zones on both sides of the door, along the door wall, kept inside the room
  const wallLen = door.side === 'back' || door.side === 'front' ? W : D;
  const cands: { r: Rect; wallAxis: 'x' | 'z'; sign: number }[] = [];
  const mk = (a0: number, len: number) => {
    const a = clamp(a0, 0, wallLen - len);
    if (door.side === 'back' || door.side === 'front') {
      const z0 = door.side === 'back' ? D - zd : 0;
      return { r: { x0: a, z0, x1: a + len, z1: z0 + zd }, wallAxis: 'x' as const, sign: door.side === 'back' ? -1 : 1 };
    }
    const x0 = door.side === 'left' ? 0 : W - zd;
    return { r: { x0, z0: a, x1: x0 + zd, z1: a + len }, wallAxis: 'z' as const, sign: door.side === 'left' ? 1 : -1 };
  };
  // tuck reception into the nearer corner when it fits, keeping the middle open
  const order = door.at > wallLen / 2 ? [1, -1] : [-1, 1];
  for (const len of [zw, 6.5, 5.5]) {
    for (const dir of order) {
      const c = mk(dir > 0 ? door.at + h : door.at - h - len, len);
      // must not cover the doorway itself
      const span = c.wallAxis === 'x' ? [c.r.x0, c.r.x1] : [c.r.z0, c.r.z1];
      if (span[0] < door.at + h - 0.01 && span[1] > door.at - h + 0.01) continue;
      cands.push(c);
    }
  }
  let pick = cands.find((c) => free(c.r));
  // last resort: the first candidate inside the room (may sit next to a washroom)
  if (!pick) pick = cands[0] ?? mk(door.at + h, 5.5);
  const r = pick.r;
  zones.push({ kind: 'reception', label: 'Reception', rect: r, enclosed: null });
  occupied.push(grow(r, 1.2)); // keep an approach space in front of the desk
  const along = r.x1 - r.x0 > r.z1 - r.z0 ? 'x' : 'z';
  const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
  const deskL = Math.min(6, (along === 'x' ? r.x1 - r.x0 : r.z1 - r.z0) - 1);
  if (pick.wallAxis === 'x') {
    const wallZ = pick.sign < 0 ? r.z1 : r.z0; // wall the zone sits against
    const s = pick.sign;                        // +1 = room is towards +z
    items.push({ kind: 'featureWall', x: cx, z: wallZ + s * 0.25, w: r.x1 - r.x0, d: 0.5, rot: s < 0 ? Math.PI : 0, zone: 'reception' });
    items.push({ kind: 'receptionDesk', x: cx, z: wallZ + s * 4.0, w: deskL, d: 2.2, rot: s < 0 ? Math.PI : 0, zone: 'reception' });
    items.push({ kind: 'execChair', x: cx, z: wallZ + s * 2.1, w: 2.1, d: 2.1, rot: s < 0 ? Math.PI : 0, zone: 'reception' });
    items.push({ kind: 'plant', x: r.x0 + 0.8, z: wallZ + s * 0.9, w: 1.3, d: 1.3, rot: 0, zone: 'reception' });
  } else {
    const wallX = pick.sign > 0 ? r.x0 : r.x1;
    const s = pick.sign;
    items.push({ kind: 'featureWall', x: wallX + s * 0.25, z: cz, w: 0.5, d: r.z1 - r.z0, rot: s > 0 ? Math.PI / 2 : -Math.PI / 2, zone: 'reception' });
    items.push({ kind: 'receptionDesk', x: wallX + s * 4.0, z: cz, w: 2.2, d: deskL, rot: s > 0 ? Math.PI / 2 : -Math.PI / 2, zone: 'reception' });
    items.push({ kind: 'execChair', x: wallX + s * 2.1, z: cz, w: 2.1, d: 2.1, rot: s > 0 ? Math.PI / 2 : -Math.PI / 2, zone: 'reception' });
    items.push({ kind: 'plant', x: wallX + s * 0.9, z: r.z0 + 0.8, w: 1.3, d: 1.3, rot: 0, zone: 'reception' });
  }
  return true;
}

function placeWorkstations(W: number, D: number, free: (r: Rect) => boolean, items: Item[]) {
  type Col = { deskX0: number; chairX0: number; rot: number };
  const columns = (shift: number, wallRowSide: 0 | 1 | -1): Col[] => {
    const cols: Col[] = [];
    if (W < 16) {
      // narrow: wall-facing desks on both walls, central aisle
      cols.push({ deskX0: 0, chairX0: DESK_D, rot: -Math.PI / 2 });
      cols.push({ deskX0: W - DESK_D, chairX0: W - DESK_D - CHAIR_D, rot: Math.PI / 2 });
      return cols;
    }
    // back-to-back benches: [chair][desk][desk][chair] modules with 3.5 ft aisles
    const mod = CHAIR_D * 2 + DESK_D * 2;
    const n = Math.max(1, Math.floor((W + AISLE) / (mod + AISLE)));
    let used = n * mod + (n - 1) * AISLE;
    const wallRow = wallRowSide !== 0 && W - used >= DESK_D + CHAIR_D + AISLE + 0.5;
    if (wallRow) used += DESK_D + CHAIR_D + AISLE;
    let x = (W - used) / 2 + shift;
    if (wallRow && wallRowSide < 0) { cols.push({ deskX0: x, chairX0: x + DESK_D, rot: -Math.PI / 2 }); x += DESK_D + CHAIR_D + AISLE; }
    for (let i = 0; i < n; i++) {
      cols.push({ deskX0: x + CHAIR_D, chairX0: x, rot: Math.PI / 2 });
      cols.push({ deskX0: x + CHAIR_D + DESK_D, chairX0: x + CHAIR_D + DESK_D * 2, rot: -Math.PI / 2 });
      x += mod + AISLE;
    }
    if (wallRow && wallRowSide > 0) cols.push({ deskX0: W - (W - used) / 2 + shift - DESK_D, chairX0: W - (W - used) / 2 + shift - DESK_D - CHAIR_D, rot: Math.PI / 2 });
    return cols;
  };
  const run = (cols: Col[], commit: boolean) => {
    const placed: Rect[] = [];
    const seats: { desk: Rect; chair: Rect; rot: number }[] = [];
    for (const c of cols) {
      for (let z = 0.5; z + SEAT <= D - 0.3; z += 0.5) {
        const desk: Rect = { x0: c.deskX0, z0: z, x1: c.deskX0 + DESK_D, z1: z + SEAT };
        const chair: Rect = { x0: c.chairX0, z0: z + 0.6, x1: c.chairX0 + CHAIR_D, z1: z + SEAT - 0.6 };
        if (!free(desk) || !free(chair) || placed.some((p) => overlap(p, desk) || overlap(p, chair))) continue;
        placed.push(desk, chair);
        seats.push({ desk, chair, rot: c.rot });
        z += SEAT - 0.5;
      }
    }
    if (commit) {
      for (const s of seats) {
        items.push({ kind: 'desk', x: (s.desk.x0 + s.desk.x1) / 2, z: (s.desk.z0 + s.desk.z1) / 2, w: DESK_D, d: SEAT, rot: s.rot, zone: 'workspace' });
        items.push({ kind: 'chair', x: (s.chair.x0 + s.chair.x1) / 2, z: (s.chair.z0 + s.chair.z1) / 2, w: 2, d: 2, rot: s.rot, zone: 'workspace' });
      }
    }
    return { seats, placed };
  };
  // try a few grid offsets and keep the arrangement that seats the most people
  let best: Col[] = columns(0, 0), bestN = -1;
  const shifts = W < 16 ? [0] : [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5, -6, 6];
  for (const side of (W < 16 ? [0] : [0, -1, 1]) as (0 | 1 | -1)[]) {
    for (const sh of shifts) {
      const cols = columns(sh, side);
      if (cols.some((c) => Math.min(c.deskX0, c.chairX0) < -0.01 || Math.max(c.deskX0 + DESK_D, c.chairX0 + CHAIR_D) > W + 0.01)) continue;
      const n = run(cols, false).seats.length;
      if (n > bestN) { bestN = n; best = cols; }
    }
  }
  const { seats, placed } = run(best, true);
  const rect: Rect = { x0: W, z0: D, x1: 0, z1: 0 };
  for (const r of placed) {
    rect.x0 = Math.min(rect.x0, r.x0); rect.z0 = Math.min(rect.z0, r.z0);
    rect.x1 = Math.max(rect.x1, r.x1); rect.z1 = Math.max(rect.z1, r.z1);
  }
  return { count: seats.length, rect };
}

export function summarise(c: Layout['capacity']) {
  const p: string[] = [];
  if (c.cabins) p.push(c.cabins === 1 ? '1 director cabin' : `${c.cabins} cabins`);
  if (c.workstations) p.push(`${c.workstations} workstations`);
  if (c.conference) p.push(`conference room for ${c.conference}`);
  if (c.meeting) p.push(`meeting room for ${c.meeting}`);
  if (c.discussion) p.push(`${c.discussion}-seat discussion table`);
  if (c.reception) p.push('reception');
  if (c.lounge) p.push('lounge');
  return 'Fits ' + p.join(' · ');
}
