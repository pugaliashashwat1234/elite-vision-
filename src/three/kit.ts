// Shared materials, an instancing batcher and the furniture builders (1 unit = 1 ft).
import * as THREE from 'three';
import type { Item } from '../layout/engine';
import { fabricTexture, rugTexture, tileTexture, woodTexture } from './textures';

export type Mats = ReturnType<typeof makeMaterials>;

export function makeMaterials(clip: THREE.Plane[]) {
  const walnutT = woodTexture('walnut');
  const oakT = woodTexture('oak');
  const fabT = fabricTexture();
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
  const clipped = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ ...p, clippingPlanes: clip, clipShadows: true });
  const tile = tileTexture();
  return {
    floor: std({ map: tile, roughness: 0.24, metalness: 0.0, envMapIntensity: 0.9 }),
    slab: std({ color: 0x3a404b, roughness: 0.9 }),
    lobbyFloor: std({ color: 0x9ea2a8, roughness: 0.6 }),
    wall: clipped({ color: 0xe6ded1, roughness: 0.92, side: THREE.DoubleSide }),
    wallCap: std({ color: 0xf6f2ec, roughness: 0.9 }),
    column: clipped({ color: 0xe2ddd5, roughness: 0.9 }),
    glass: new THREE.MeshStandardMaterial({
      color: 0xbcd6e3, roughness: 0.04, metalness: 0.25, transparent: true, opacity: 0.16, envMapIntensity: 1.4,
      depthWrite: false, side: THREE.DoubleSide, clippingPlanes: clip,
    }),
    frame: clipped({ color: 0x17181b, roughness: 0.42, metalness: 0.55 }),
    capBlack: std({ color: 0x17181b, roughness: 0.5, metalness: 0.4 }),
    ceiling: std({ color: 0xf3f1ec, roughness: 0.95, side: THREE.DoubleSide, transparent: true, opacity: 1 }),
    lightPanel: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3dc, emissiveIntensity: 0.9, transparent: true, opacity: 1 }),
    door: clipped({ map: walnutT, color: 0xffffff, roughness: 0.42 }),
    walnut: std({ map: walnutT, color: 0xffffff, roughness: 0.42 }),
    walnutClip: clipped({ map: walnutT, color: 0xffffff, roughness: 0.45 }),
    oak: std({ map: oakT, color: 0xffffff, roughness: 0.5 }),
    oakClip: clipped({ map: oakT, color: 0xffffff, roughness: 0.5 }),
    metal: std({ color: 0x1a1b1e, roughness: 0.38, metalness: 0.7 }),
    brass: std({ color: 0xc9a24f, roughness: 0.28, metalness: 1.0 }),
    quartz: std({ color: 0xf2f0eb, roughness: 0.16, metalness: 0.0 }),
    fabricDark: std({ map: fabT, color: 0x2f333a, roughness: 0.95 }),
    mesh: std({ map: fabT, color: 0x26292e, roughness: 0.8 }),
    fabricWarm: std({ map: fabT, color: 0x9b8f80, roughness: 0.95 }),
    fabricLight: std({ map: fabT, color: 0xb8ad9f, roughness: 0.95 }),
    leather: std({ color: 0x2b211b, roughness: 0.48 }),
    felt: std({ map: fabT, color: 0x8b8e88, roughness: 1 }),
    screen: std({ color: 0x0d0f12, roughness: 0.25, metalness: 0.3, emissive: 0x18233a, emissiveIntensity: 0.6 }),
    keyboard: std({ color: 0xcfcfcf, roughness: 0.6 }),
    leaf: std({ color: 0x4d7a43, roughness: 0.75, flatShading: true }),
    leaf2: std({ color: 0x3f6a3a, roughness: 0.75, flatShading: true }),
    pot: std({ color: 0x2b2b2d, roughness: 0.7 }),
    potLight: std({ color: 0xd9d2c6, roughness: 0.85 }),
    ring: new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffe2b0, emissiveIntensity: 2.2 }),
    rug: std({ map: rugTexture(), roughness: 1 }),
    ceramic: std({ color: 0xf7f7f5, roughness: 0.2 }),
    wetFloor: std({ color: 0xd8d6d2, roughness: 0.3 }),
    logo: new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, clippingPlanes: clip, depthWrite: false }),
  };
}

/** Collects parts and emits one InstancedMesh per (geometry, material). */
export class Batch {
  private parts = new Map<string, { geo: THREE.BufferGeometry; mat: THREE.Material; m: THREE.Matrix4[]; cast: boolean }>();
  add(geo: THREE.BufferGeometry, mat: THREE.Material, m: THREE.Matrix4, cast = true) {
    const k = geo.uuid + mat.uuid;
    let p = this.parts.get(k);
    if (!p) { p = { geo, mat, m: [], cast }; this.parts.set(k, p); }
    p.m.push(m.clone());
  }
  build(): THREE.Group {
    const g = new THREE.Group();
    for (const p of this.parts.values()) {
      const mesh = new THREE.InstancedMesh(p.geo, p.mat, p.m.length);
      p.m.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.castShadow = p.cast;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      g.add(mesh);
    }
    return g;
  }
}

// ---- shared unit geometries ----
export const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 20),
  cylLow: new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
  ico: new THREE.IcosahedronGeometry(0.5, 1),
  plane: new THREE.PlaneGeometry(1, 1),
  torus: new THREE.TorusGeometry(1, 0.045, 8, 48),
};

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const tmpV = new THREE.Vector3();
const tmpS = new THREE.Vector3();

/** Places parts in an item's local frame (x = length, z = front, y = up). */
export class Placer {
  base = new THREE.Matrix4();
  constructor(private b: Batch) {}
  at(x: number, z: number, rot: number) { this.base.makeRotationY(rot).setPosition(x, 0, z); return this; }
  part(geo: THREE.BufferGeometry, mat: THREE.Material, px: number, py: number, pz: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0, cast = true) {
    tmpQ.setFromEuler(tmpE.set(rx, ry, rz));
    tmpM.compose(tmpV.set(px, py, pz), tmpQ, tmpS.set(sx, sy, sz));
    this.b.add(geo, mat, new THREE.Matrix4().multiplyMatrices(this.base, tmpM), cast);
  }
  box(mat: THREE.Material, px: number, py: number, pz: number, sx: number, sy: number, sz: number, rx = 0) {
    this.part(G.box, mat, px, py, pz, sx, sy, sz, rx);
  }
  cyl(mat: THREE.Material, px: number, py: number, pz: number, r: number, h: number, low = false) {
    this.part(low ? G.cylLow : G.cyl, mat, px, py, pz, r * 2, h, r * 2);
  }
}

/** Builds every furnished item. Positions are in canonical layout feet, shifted by (ox, oz). */
export function furnish(items: Item[], M: Mats, ox: number, oz: number, extra: THREE.Group) {
  const b = new Batch();
  const P = new Placer(b);
  for (const it of items) {
    const across = Math.abs(Math.sin(it.rot)) > 0.7;
    let L = across ? it.d : it.w; // length along the item's local x
    let Dp = across ? it.w : it.d;
    let rot = it.rot;
    if ((it.kind === 'confTable' || it.kind === 'meetTable' || it.kind === 'screen' || it.kind === 'pendant') && it.d > it.w) {
      rot = Math.PI / 2; L = it.d; Dp = it.w;
    }
    P.at(it.x + ox, it.z + oz, rot);
    switch (it.kind) {
      case 'desk': desk(P, M, L, Dp); break;
      case 'chair': taskChair(P, M); break;
      case 'execChair': execChair(P, M); break;
      case 'visitorChair': visitorChair(P, M); break;
      case 'execDesk': execDesk(P, M, L, Dp); break;
      case 'credenza': P.box(M.walnut, 0, 1.25, 0, it.w, 2.3, it.d); P.box(M.metal, 0, 0.08, 0, it.w - 0.1, 0.16, it.d - 0.1); P.cyl(M.potLight, 0, 2.75, it.d * 0.25, 0.25, 0.9); break;
      case 'receptionDesk': receptionDesk(P, M, L, Dp); break;
      case 'featureWall': featureWall(P, M, L, extra, it.x + ox, it.z + oz, rot); break;
      case 'confTable': case 'meetTable': table(P, M, L, Dp, extra, it.x + ox, it.z + oz, rot); break;
      case 'roundTable':
        P.cyl(M.quartz, 0, 2.42, 0, it.w / 2, 0.1); P.cyl(M.metal, 0, 1.2, 0, 0.12, 2.35); P.cyl(M.metal, 0, 0.04, 0, 0.8, 0.08); break;
      case 'coffeeTable':
        P.part(G.cyl, M.walnut, 0, 1.25, 0, L, 0.12, Dp); P.cyl(M.metal, 0, 0.62, 0, 0.1, 1.2); P.cyl(M.metal, 0, 0.04, 0, 0.6, 0.06); break;
      case 'sofa': sofa(P, M, L, Dp); break;
      case 'armchair': sofa(P, M, 2.6, 2.6); break;
      case 'plant': plant(P, M, it.w); break;
      case 'rug': P.part(G.plane, M.rug, 0, 0.03, 0, L, 1, Dp, -Math.PI / 2, 0, 0, false); break;
      case 'pendant': {
        const n = Math.max(1, Math.round(L / 2.8));
        for (let i = 0; i < n; i++) {
          const x = -L / 2 + (L / n) * (i + 0.5);
          P.part(G.torus, M.ring, x, 7.6, 0, 0.95, 0.95, 0.95, Math.PI / 2, 0, 0, false);
          P.part(G.cylLow, M.metal, x, 9.3, 0, 0.02, 3.4, 0.02, 0, 0, 0, false);
        }
        break;
      }
      case 'screen': P.box(M.screen, 0, 4.6, 0, Math.min(L, 4.8), 2.7, 0.12); break;
      default: break;
    }
  }
  return b.build();
}

function desk(P: Placer, M: Mats, L: number, Dp: number) {
  const top = 2.45;
  P.box(M.oak, 0, top, 0, L - 0.12, 0.1, Dp - 0.1);
  for (const sx of [-1, 1]) {
    P.box(M.metal, sx * (L / 2 - 0.25), top / 2, 0, 0.1, top - 0.05, 0.1);
    P.box(M.metal, sx * (L / 2 - 0.25), 0.05, 0, 0.12, 0.1, Dp - 0.4);
  }
  P.box(M.felt, 0, top + 0.65, Dp / 2 - 0.06, L - 0.2, 1.2, 0.08);
  P.box(M.screen, 0.2, top + 1.0, Dp / 2 - 0.55, 1.75, 1.0, 0.07);
  P.box(M.metal, 0.2, top + 0.3, Dp / 2 - 0.5, 0.12, 0.5, 0.12);
  P.box(M.keyboard, 0.2, top + 0.07, -0.25, 1.25, 0.04, 0.42);
}

function taskChair(P: Placer, M: Mats) {
  // five-star base, gas lift, upholstered seat, mesh back with a gap above the seat
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    P.part(G.box, M.metal, Math.sin(a) * 0.42, 0.14, Math.cos(a) * 0.42, 0.12, 0.08, 0.85, 0, a, 0);
  }
  P.cyl(M.metal, 0, 0.78, 0, 0.06, 1.2, true);
  P.box(M.fabricDark, 0, 1.5, 0.05, 1.45, 0.24, 1.4);
  P.box(M.metal, 0, 1.95, -0.66, 0.12, 0.7, 0.08);
  P.box(M.mesh, 0, 2.7, -0.7, 1.4, 1.2, 0.1, -0.1);
  P.box(M.metal, -0.78, 1.95, 0.0, 0.09, 0.08, 0.95);
  P.box(M.metal, 0.78, 1.95, 0.0, 0.09, 0.08, 0.95);
  P.box(M.metal, -0.78, 1.75, 0.0, 0.07, 0.4, 0.07);
  P.box(M.metal, 0.78, 1.75, 0.0, 0.07, 0.4, 0.07);
}

function execChair(P: Placer, M: Mats) {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    P.part(G.box, M.metal, Math.sin(a) * 0.45, 0.14, Math.cos(a) * 0.45, 0.13, 0.08, 0.9, 0, a, 0);
  }
  P.cyl(M.metal, 0, 0.8, 0, 0.08, 1.3, true);
  P.box(M.leather, 0, 1.6, 0.05, 1.75, 0.38, 1.65);
  P.box(M.leather, 0, 2.95, -0.8, 1.7, 2.2, 0.3, -0.1);
  P.box(M.leather, -0.95, 2.15, 0.05, 0.22, 0.45, 1.3);
  P.box(M.leather, 0.95, 2.15, 0.05, 0.22, 0.45, 1.3);
}

function visitorChair(P: Placer, M: Mats) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.box(M.walnut, sx * 0.65, 0.75, sz * 0.62, 0.11, 1.5, 0.11);
  P.box(M.fabricWarm, 0, 1.58, 0, 1.6, 0.26, 1.55);
  P.box(M.walnut, 0, 2.45, -0.72, 1.55, 1.25, 0.12, -0.08);
}

function execDesk(P: Placer, M: Mats, L: number, Dp: number) {
  P.box(M.walnut, 0, 2.48, 0, L, 0.14, Dp);
  for (const sx of [-1, 1]) P.box(M.metal, sx * (L / 2 - 0.35), 1.22, 0, 0.14, 2.4, Dp - 0.3);
  P.box(M.walnut, 0, 1.55, Dp / 2 - 0.25, L - 0.9, 1.6, 0.07);
  P.box(M.screen, -0.5, 2.58, -0.2, 1.15, 0.05, 0.8);           // laptop
  P.box(M.brass, L / 2 - 0.9, 2.95, 0.3, 0.06, 0.85, 0.06);       // desk lamp stem
  P.cyl(M.brass, L / 2 - 0.9, 3.4, 0.3, 0.32, 0.22);
  P.box(M.fabricLight, L / 2 - 1.7, 2.62, -0.2, 0.8, 0.14, 0.6); // notebooks
}

function receptionDesk(P: Placer, M: Mats, L: number, Dp: number) {
  // the receptionist sits at -z; visitors approach from +z (the ribbed front)
  P.box(M.quartz, 0, 1.75, 0, L, 3.5, Dp);
  P.box(M.quartz, 0, 3.6, Dp * 0.15, L + 0.25, 0.12, Dp * 0.75);
  const n = Math.floor((L - 0.3) / 0.32);
  for (let i = 0; i < n; i++) P.box(M.oak, -L / 2 + 0.3 + i * 0.32, 1.75, Dp / 2 + 0.06, 0.18, 3.3, 0.12);
  P.box(M.brass, 0, 0.22, Dp / 2 + 0.13, L, 0.05, 0.03);
  P.box(M.screen, -L * 0.2, 3.2, -0.45, 1.6, 0.9, 0.06);
}

function featureWall(P: Placer, M: Mats, L: number, extra: THREE.Group, x: number, z: number, rot: number) {
  const H = 10.8;
  P.box(M.walnutClip, 0, H / 2, -0.12, L, H, 0.12);
  const n = Math.floor((L - 0.2) / 0.34);
  for (let i = 0; i < n; i++) P.part(G.box, M.oakClip, -L / 2 + 0.25 + i * 0.34, H / 2, 0.02, 0.16, H, 0.16);
  // the Elite logo, lit, in front of the slats
  const logo = new THREE.Mesh(G.plane, M.logo);
  const w = Math.min(4.2, L * 0.55);
  logo.scale.set(w, w * (581 / 1059), 1);
  logo.position.set(0, 6.2, 0.14);
  const holder = new THREE.Group();
  holder.position.set(x, 0, z);
  holder.rotation.y = rot;
  holder.add(logo);
  holder.userData.logo = true;
  extra.add(holder);
}

function table(P: Placer, M: Mats, L: number, Dp: number, extra: THREE.Group, x: number, z: number, rot: number) {
  // rounded (racetrack) walnut top
  const r = Math.min(Dp / 2, 1.6);
  const s = new THREE.Shape();
  const hw = L / 2, hd = Dp / 2;
  s.moveTo(-hw + r, -hd); s.lineTo(hw - r, -hd); s.quadraticCurveTo(hw, -hd, hw, -hd + r);
  s.lineTo(hw, hd - r); s.quadraticCurveTo(hw, hd, hw - r, hd); s.lineTo(-hw + r, hd);
  s.quadraticCurveTo(-hw, hd, -hw, hd - r); s.lineTo(-hw, -hd + r); s.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.15, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 10 });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 2.35, 0);
  // planar UVs for the grain
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 8, pos.getZ(i) / 4);
  const top = new THREE.Mesh(geo, M.walnut);
  top.castShadow = top.receiveShadow = true;
  top.position.set(x, 0, z);
  top.rotation.y = rot;
  extra.add(top);
  for (const sx of [-1, 1]) {
    P.box(M.metal, sx * L * 0.28, 1.18, 0, 0.18, 2.3, Dp * 0.45);
    P.box(M.metal, sx * L * 0.28, 0.04, 0, 0.5, 0.08, Dp * 0.6);
  }
}

function sofa(P: Placer, M: Mats, L: number, Dp: number) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.box(M.metal, sx * (L / 2 - 0.3), 0.18, sz * (Dp / 2 - 0.3), 0.12, 0.36, 0.12);
  P.box(M.fabricWarm, 0, 0.85, 0, L, 1.0, Dp);
  P.box(M.fabricLight, 0, 1.5, 0.15, L - 0.9, 0.35, Dp - 0.6);
  P.box(M.fabricWarm, 0, 2.0, -Dp / 2 + 0.3, L, 1.4, 0.6);
  for (const sx of [-1, 1]) P.box(M.fabricWarm, sx * (L / 2 - 0.22), 1.45, 0, 0.45, 1.2, Dp);
}

function plant(P: Placer, M: Mats, w: number) {
  const s = w / 1.4;
  P.cyl(s > 0.95 ? M.pot : M.potLight, 0, 0.75 * s, 0, 0.45 * s, 1.5 * s);
  const blobs: [number, number, number, number][] = [[0, 2.4, 0, 1.1], [0.35, 3.1, 0.1, 0.9], [-0.3, 2.9, -0.2, 0.85], [0.1, 3.7, -0.1, 0.7], [-0.15, 2.2, 0.35, 0.75]];
  blobs.forEach(([x, y, z, r], i) => P.part(G.ico, i % 2 ? M.leaf : M.leaf2, x * s, y * s, z * s, r * s, r * s * 1.1, r * s, i, i * 0.7, 0));
}

export { tileTexture };
