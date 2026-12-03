// The 3D fit-out: a procedurally built office with a dollhouse overview and walk-in views.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Layout, Rect, Zone } from '../layout/engine';
import { furnish, makeMaterials } from './kit';
import { buildShell, H } from './room';
import { skyTexture } from './textures';

export interface View { id: string; label: string; pos: THREE.Vector3; target: THREE.Vector3 }
export interface Office3D {
  views: View[];
  go(index: number): void;
  setFurnished(on: boolean): void;
  resize(): void;
  dispose(): void;
}

const CUT = 3; // dollhouse wall height (ft)

const fmtFt = (f: number) => {
  let inch = Math.round(f * 24) / 2; // nearest half inch
  const ft = Math.floor(inch / 12);
  inch -= ft * 12;
  const whole = Math.floor(inch);
  return `${ft}′${whole}${inch - whole ? '½' : ''}″`;
};

export function lowEndDevice() {
  const n = navigator as Navigator & { deviceMemory?: number };
  const coarse = matchMedia('(pointer: coarse)').matches;
  return coarse && ((n.hardwareConcurrency ?? 8) <= 6 || (n.deviceMemory ?? 8) <= 4);
}

export function createOffice3D(host: HTMLElement, labelsHost: HTMLElement, L: Layout, opts: { onView?(i: number, v: View): void; logoUrl: string }): Office3D {
  const low = lowEndDevice();
  const renderer = new THREE.WebGLRenderer({ antialias: !low, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, low ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.localClippingEnabled = true;
  renderer.shadowMap.enabled = !low;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  host.appendChild(renderer.domElement);
  if (import.meta.env.DEV) (window as unknown as { __r3: unknown }).__r3 = renderer;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.5;

  const clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), CUT);
  const M = makeMaterials([clip]);
  new THREE.TextureLoader().load(opts.logoUrl, (t) => { t.colorSpace = THREE.SRGBColorSpace; M.logo.map = t; M.logo.needsUpdate = true; dirty = true; });

  // ---- lights: a warm sun through the window, soft sky fill ----
  const R = Math.max(L.W, L.D);
  scene.add(new THREE.HemisphereLight(0xe4ecff, 0xb7a58e, 0.45));
  const sun = new THREE.DirectionalLight(0xffd6a6, 3.1);
  sun.position.set(-L.W * 0.35, 22, -L.D / 2 - 26);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = !low;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera as THREE.OrthographicCamera;
  sc.left = -R * 0.8; sc.right = R * 0.8; sc.top = R * 0.8; sc.bottom = -R * 0.8; sc.near = 1; sc.far = 120;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 4;
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(0xdfe7ff, 0.35);
  fill.position.set(L.W, 18, L.D);
  scene.add(fill);

  // ---- sky dome (visible from inside) ----
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), skyMat);
  sky.position.y = 30;
  scene.add(sky);

  // ---- build the office ----
  const { shell, caps, partitions, ceiling } = buildShell(L, M);
  const furniture = new THREE.Group();
  const extra = new THREE.Group();
  furniture.add(furnish(L.items, M, -L.W / 2, -L.D / 2, extra), extra);
  furniture.add(partitions);
  scene.add(shell, caps, furniture, ceiling);
  caps.position.y = CUT;
  ceiling.visible = false;
  const partitionCaps = caps.children.find((c) => c.userData.partitionCaps);

  // ---- camera & controls ----
  const camera = new THREE.PerspectiveCamera(38, 1, 0.3, 1200);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.maxPolarAngle = Math.PI * 0.44;
  controls.minPolarAngle = Math.PI * 0.12;
  controls.minDistance = R * 0.6;
  controls.maxDistance = R * 3.2;
  controls.addEventListener('change', () => { dirty = true; });

  const toWorld = (x: number, y: number, z: number) => new THREE.Vector3(x - L.W / 2, y, z - L.D / 2);
  const zone = (k: Zone['kind']) => L.zones.find((z) => z.kind === k);
  const cen = (r: Rect) => [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2] as const;
  const clampIn = (x: number, z: number) => [Math.min(L.W - 0.9, Math.max(0.9, x)), Math.min(L.D - 0.9, Math.max(0.9, z))] as const;

  // a standing spot must be inside the office, outside closed rooms and clear of furniture
  const blockers = L.zones.filter((z) => z.enclosed).map((z) => z.rect);
  const okSpot = (x: number, z: number, own?: Rect) => {
    if (x < 0.8 || z < 0.8 || x > L.W - 0.8 || z > L.D - 0.8) return false;
    if (blockers.some((r) => r !== own && x > r.x0 - 0.6 && x < r.x1 + 0.6 && z > r.z0 - 0.6 && z < r.z1 + 0.6)) return false;
    return !L.items.some((i) => i.kind !== 'rug' && i.kind !== 'pendant' && Math.abs(i.x - x) < i.w / 2 + 0.7 && Math.abs(i.z - z) < i.d / 2 + 0.7);
  };
  const pickSpot = (cands: [number, number][], tx: number, tz: number, own?: Rect) => {
    const ok = cands.filter(([x, z]) => okSpot(x, z, own));
    if (!ok.length) return null;
    return ok.sort((a, b) => Math.hypot(b[0] - tx, b[1] - tz) - Math.hypot(a[0] - tx, a[1] - tz))[0];
  };

  // ---- views ----
  const views: View[] = [];
  // free screen area for the dollhouse (UI panels excluded), set by the host page
  const freeArea = () => {
    const w = host.clientWidth, h = host.clientHeight;
    const desktop = w >= 900 && w > h;
    return desktop ? { x0: 0, x1: w - 360, y0: 140, y1: h - 120, w, h } : { x0: 0, x1: w, y0: 150, y1: h - 170, w, h };
  };
  const overviewPos = () => {
    const a = freeArea();
    const vf = THREE.MathUtils.degToRad(camera.aspect < 0.8 ? 50 : 38);
    const effV = 2 * Math.atan(Math.tan(vf / 2) * ((a.y1 - a.y0) / a.h));
    const effH = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect * ((a.x1 - a.x0) / a.w));
    const r = 0.5 * Math.hypot(L.W, L.D) + 3;
    // on portrait screens look along the office's long side so it runs up the screen
    const portrait = camera.aspect < 0.8;
    const dir = !portrait ? new THREE.Vector3(0.5, 0.74, 0.66) : L.D >= L.W ? new THREE.Vector3(0.2, 0.85, 0.62) : new THREE.Vector3(0.62, 0.85, 0.2);
    const span = portrait ? 0.5 * Math.max(L.W, L.D) + 0.25 * Math.min(L.W, L.D) + 3 : r;
    const d = (Math.max(span, r * (portrait ? 0.62 : 1)) / Math.tan(Math.min(effV, effH * (portrait ? 1.6 : 1)) / 2)) * (portrait ? 0.95 : 0.92);
    return dir.normalize().multiplyScalar(d);
  };
  const offsetFor = (walkIn: boolean) => {
    if (walkIn) return [0, 0];
    const a = freeArea();
    return [a.w / 2 - (a.x0 + a.x1) / 2, a.h / 2 - (a.y0 + a.y1) / 2];
  };
  let off2 = [0, 0];
  const applyOffset = (o: number[]) => {
    off2 = o;
    const w = host.clientWidth, h = host.clientHeight;
    if (Math.abs(o[0]) + Math.abs(o[1]) < 0.5) camera.clearViewOffset();
    else camera.setViewOffset(w, h, o[0], o[1], w, h);
  };
  views.push({ id: 'overview', label: 'Overview', pos: overviewPos(), target: new THREE.Vector3(0, 0, 0) });

  const rec = zone('reception');
  if (rec) {
    const fw = L.items.find((i) => i.kind === 'featureWall');
    const [cx, cz] = cen(rec.rect);
    const tx = fw ? fw.x : cx, tz = fw ? fw.z : cz;
    const vertical = Math.abs(Math.sin(fw?.rot ?? 0)) > 0.7; // the feature wall runs along z
    const nx = Math.sign(L.W / 2 - tx) || 1, nz = Math.sign(L.D / 2 - tz) || 1;
    const cands: [number, number][] = [];
    for (const dist of [13, 11, 9, 7.5, 6]) for (const lat of [0, 2.5, -2.5, 4.5, -4.5]) {
      cands.push(vertical ? [tx + nx * dist, tz + lat] : [tx + lat, tz + nz * dist]);
    }
    const spot = cands.find(([x, z]) => okSpot(x, z)) ?? clampIn(vertical ? tx + nx * 7 : tx, vertical ? tz : tz + nz * 7);
    views.push({ id: 'reception', label: 'Reception', pos: toWorld(spot[0], 5.3, spot[1]), target: toWorld(tx, 4.6, tz) });
  }
  const ws = zone('workspace');
  if (ws && L.capacity.workstations > 0) {
    const r = ws.rect;
    const tx = (r.x0 + r.x1) / 2, tz = r.z0 + (r.z1 - r.z0) * 0.3;
    const cands: [number, number][] = [];
    for (const z of [r.z1 + 2.5, r.z1 + 1.2, L.D - 1.2, r.z1 - 1]) for (const f of [0.85, 0.15, 0.5, 0.7, 0.3]) cands.push([L.W * f, z]);
    const spot = pickSpot(cands.filter(([, z]) => z > tz + 6), tx, tz) ?? clampIn(L.W * 0.5, L.D - 1.2);
    views.push({ id: 'workspace', label: 'Workspace', pos: toWorld(spot[0], 5.6, spot[1]), target: toWorld(tx, 2.6, tz) });
  }
  const cab = L.zones.find((z) => z.kind === 'cabin');
  if (cab) {
    const r = cab.rect;
    const [cx] = cen(r);
    const deep = r.z1 - r.z0;
    views.push({ id: 'cabin', label: "Director's cabin", pos: toWorld(cx + (r.x1 - r.x0) * 0.22, 5.3, r.z0 + deep - 0.7), target: toWorld(cx - 0.4, 3.1, r.z0 + 0.6) });
  }
  const meet = zone('conference') ?? zone('meeting') ?? zone('discussion');
  if (meet) {
    const r = meet.rect;
    const [cx, cz] = cen(r);
    const [px, pz] = clampIn(r.x0 + 0.9, r.z1 - 0.9);
    views.push({ id: 'meeting', label: meet.kind === 'discussion' ? 'Discussion' : meet.label, pos: toWorld(px, 5.8, pz), target: toWorld(cx, 2.4, cz) });
  }
  const lounge = zone('lounge');
  if (lounge) {
    const r = lounge.rect;
    const [cx, cz] = cen(r);
    views.push({ id: 'lounge', label: 'Lounge', pos: toWorld(cx + 4, 5, Math.max(1, r.z0 - 5)), target: toWorld(cx, 2, cz) });
  }

  // ---- labels (overview only): zones + dimension callouts ----
  const labels: { el: HTMLElement; p: THREE.Vector3; kind: 'zone' | 'dim' }[] = [];
  const addLabel = (text: string, p: THREE.Vector3, kind: 'zone' | 'dim', cls = '') => {
    const el = document.createElement('div');
    el.className = `l3-label l3-${kind} ${cls}`;
    el.textContent = text;
    labelsHost.appendChild(el);
    labels.push({ el, p, kind });
  };
  for (const z of L.zones) {
    if (z.kind === 'workspace' && L.capacity.workstations === 0) continue;
    const [cx, cz] = cen(z.rect);
    const text = z.kind === 'workspace' ? `Workspace · ${L.capacity.workstations} seats` : z.label;
    addLabel(text, toWorld(cx, z.kind === 'washroom' || z.kind === 'pantry' ? 3.4 : 4.2, cz), 'zone', z.kind === 'washroom' || z.kind === 'pantry' ? 'l3-minor' : '');
  }
  // dimension lines along the window wall and the left wall
  const dimMat = new THREE.LineBasicMaterial({ color: 0xf1df8a, transparent: true, opacity: 0.85 });
  const dims = new THREE.Group();
  const line = (a: THREE.Vector3, b: THREE.Vector3) => dims.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), dimMat));
  const off = 3.2;
  const y = 0.05;
  line(toWorld(0, y, -off), toWorld(L.W, y, -off));
  line(toWorld(0, y, -off - 0.7), toWorld(0, y, -off + 0.7));
  line(toWorld(L.W, y, -off - 0.7), toWorld(L.W, y, -off + 0.7));
  line(toWorld(-off, y, 0), toWorld(-off, y, L.D));
  line(toWorld(-off - 0.7, y, 0), toWorld(-off + 0.7, y, 0));
  line(toWorld(-off - 0.7, y, L.D), toWorld(-off + 0.7, y, L.D));
  scene.add(dims);
  addLabel(fmtFt(L.W), toWorld(L.W / 2, y, -off - 1.6), 'dim');
  addLabel(fmtFt(L.D), toWorld(-off - 1.8, y, L.D / 2), 'dim');

  // ---- state & animation ----
  let current = 0;
  let dirty = true;
  let tween: { t0: number; dur: number; fromPos: THREE.Vector3; toPos: THREE.Vector3; fromT: THREE.Vector3; toT: THREE.Vector3; fromCut: number; toCut: number; fromFov: number; toFov: number; fromOff: number[]; toOff: number[] } | null = null;
  const fovFor = (w: boolean) => (camera.aspect < 0.8 ? (w ? 74 : 50) : (w ? 60 : 38));
  let cut = CUT;
  let walk = false;
  let yaw = 0, pitch = 0; // look-around offsets in walk-in views
  const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  function setCut(c: number) {
    cut = c;
    clip.constant = c;
    caps.position.y = c;
    caps.visible = c < H - 0.2;
    ceiling.visible = c > H - 1.5;
    const a = Math.max(0, Math.min(1, (c - (H - 1.5)) / 1.5));
    M.ceiling.opacity = a; M.lightPanel.opacity = a;
    skyMat.opacity = Math.max(0, Math.min(1, (c - CUT) / (H - CUT)));
    dims.visible = c < CUT + 0.5;
  }

  function go(i: number, dur = 1200) {
    current = (i + views.length) % views.length;
    const v = views[current];
    if (v.id === 'overview') v.pos = overviewPos();
    walk = v.id !== 'overview';
    yaw = 0; pitch = 0;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    tween = { t0: performance.now(), dur: reduce ? 1 : dur, fromPos: camera.position.clone(), toPos: v.pos.clone(), fromT: controls.target.clone(), toT: v.target.clone(), fromCut: cut, toCut: walk ? H + 0.5 : CUT, fromFov: camera.fov, toFov: fovFor(walk), fromOff: off2.slice(), toOff: offsetFor(walk) };
    controls.enabled = false;
    labelsHost.classList.toggle('hide', walk);
    opts.onView?.(current, v);
  }

  function setFurnished(on: boolean) {
    furniture.visible = on;
    if (partitionCaps) partitionCaps.visible = on;
    for (const l of labels) if (l.kind === 'zone') l.el.classList.toggle('off', !on && !/Washroom|Pantry/.test(l.el.textContent ?? ''));
    dirty = true;
  }

  // look around in walk-in views (drag), without moving the camera
  let drag: { x: number; y: number; yaw: number; pitch: number } | null = null;
  const dom = renderer.domElement;
  dom.addEventListener('pointerdown', (e) => { if (walk && !tween) { drag = { x: e.clientX, y: e.clientY, yaw, pitch }; dom.setPointerCapture(e.pointerId); } });
  dom.addEventListener('pointermove', (e) => {
    if (!drag) return;
    yaw = Math.max(-0.9, Math.min(0.9, drag.yaw - (e.clientX - drag.x) * 0.004));
    pitch = Math.max(-0.35, Math.min(0.35, drag.pitch - (e.clientY - drag.y) * 0.003));
    dirty = true;
  });
  const endDrag = () => { drag = null; };
  dom.addEventListener('pointerup', endDrag);
  dom.addEventListener('pointercancel', endDrag);

  const look = new THREE.Vector3();
  function applyWalkLook() {
    const v = views[current];
    const dir = v.target.clone().sub(v.pos);
    const len = dir.length();
    const sph = new THREE.Spherical().setFromVector3(dir);
    sph.theta += yaw;
    sph.phi = Math.max(0.3, Math.min(Math.PI - 0.3, sph.phi - pitch));
    look.setFromSpherical(sph).setLength(len).add(v.pos);
    camera.position.copy(v.pos);
    camera.lookAt(look);
  }

  const v3 = new THREE.Vector3();
  function renderLabels() {
    if (walk) return;
    const w = host.clientWidth, h = host.clientHeight;
    for (const l of labels) {
      v3.copy(l.p).project(camera);
      const vis = v3.z < 1;
      l.el.style.transform = `translate(-50%, -50%) translate(${((v3.x + 1) / 2) * w}px, ${((1 - v3.y) / 2) * h}px)`;
      l.el.style.opacity = vis ? '' : '0';
    }
  }

  let raf = 0;
  let disposed = false;
  function frame(now: number) {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    if (tween) {
      const t = Math.min(1, (now - tween.t0) / tween.dur);
      const k = ease(t);
      camera.position.lerpVectors(tween.fromPos, tween.toPos, k);
      controls.target.lerpVectors(tween.fromT, tween.toT, k);
      // walls rise in the second half when walking in, drop first when leaving
      const kc = walk ? ease(Math.max(0, (t - 0.15) / 0.85)) : ease(Math.min(1, t / 0.7));
      setCut(tween.fromCut + (tween.toCut - tween.fromCut) * kc);
      camera.fov = tween.fromFov + (tween.toFov - tween.fromFov) * k;
      applyOffset([tween.fromOff[0] + (tween.toOff[0] - tween.fromOff[0]) * k, tween.fromOff[1] + (tween.toOff[1] - tween.fromOff[1]) * k]);
      camera.updateProjectionMatrix();
      renderer.toneMappingExposure = 1.0 - 0.24 * Math.max(0, Math.min(1, (cut - CUT) / (H - CUT)));
      camera.lookAt(controls.target);
      if (t >= 1) {
        tween = null;
        controls.enabled = !walk;
        if (walk) applyWalkLook();
      }
      dirty = true;
    } else if (!walk) {
      if (controls.update()) dirty = true;
    } else if (drag || dirty) {
      applyWalkLook();
    }
    if (dirty) {
      renderer.render(scene, camera);
      renderLabels();
      dirty = false;
    }
  }

  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    camera.aspect = w / Math.max(1, h);
    camera.fov = fovFor(walk);
    applyOffset(offsetFor(walk));
    camera.updateProjectionMatrix();
    if (views[current].id === 'overview' && !tween) {
      views[0].pos = overviewPos();
      camera.position.copy(views[0].pos);
      controls.update();
    }
    dirty = true;
  }
  const ro = new ResizeObserver(resize);
  ro.observe(host);

  // start: a slow drop-in from above into the overview, like the reel
  camera.aspect = host.clientWidth / Math.max(1, host.clientHeight);
  resize();
  const start = overviewPos();
  camera.position.copy(start.clone().multiplyScalar(1.35).add(new THREE.Vector3(R * 0.5, R * 0.4, 0)));
  controls.target.set(0, 0, 0);
  camera.lookAt(0, 0, 0);
  setCut(CUT);
  go(0, 1700);
  raf = requestAnimationFrame(frame);

  return {
    views,
    go,
    setFurnished,
    resize,
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
      });
      for (const mat of Object.values(M)) {
        const mm = mat as THREE.MeshStandardMaterial;
        mm.map?.dispose();
        mm.dispose();
      }
      skyMat.map?.dispose(); skyMat.dispose();
      envTex.dispose(); pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      labelsHost.innerHTML = '';
    },
  };
}
