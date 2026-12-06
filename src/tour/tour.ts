// Office walk-through: photo-style interior renders, with the outlook from the chosen floor behind the glass.
// The interiors are rendered with see-through windows; a 360° panorama for the chosen floor height is drawn
// behind them with the same camera, so changing the floor changes the view outside.
import * as THREE from 'three';
import { Office, floorName, fmt, officeEnquiry, ordinal, waLink } from '../data';
import { icon, reducedMotion } from '../ui';
import { Interiors, Shot, eyeHeight, sameLayout, shotsFor } from './data';

// orientation of the Blender panoramas relative to three.js (see tools/blender/render_views.py)
const PANO_YAW = 0;

let open: { close(fromRoute?: boolean): void } | null = null;
export const closeTour = () => open?.close(true);

export function openTour(I: Interiors, start: Office, all: Office[], shotIndex = 0, onClose?: (o: Office) => void, onFloor?: (o: Office) => void) {
  open?.close(true);
  document.querySelectorAll('.tour').forEach((n) => n.remove()); // switching offices: replace the overlay at once
  const shots = shotsFor(I, start);
  if (!shots.length) return;
  const siblings = sameLayout(I, start, all);
  let office = start;
  let si = Math.min(shotIndex, shots.length - 1);

  const el = document.createElement('div');
  el.className = 'tour';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.innerHTML = `
    <div class="tour-stage"><div class="tour-frame"><div class="tour-kb">
      <canvas class="tour-sky" aria-hidden="true"></canvas>
      <img class="tour-img" alt="" decoding="async" />
    </div></div></div>
    <header class="tour-top">
      <button class="tour-back" aria-label="Close the walk-through">${icon.back}<span>Back</span></button>
      <div class="tour-titles"><p class="eyebrow tour-eyebrow"></p><h2 class="display tour-title"></h2></div>
      <a class="btn-gold tour-cta" target="_blank" rel="noopener">${icon.whatsapp}<span>Enquire</span></a>
    </header>
    <div class="tour-label">
      <p class="tour-room"></p>
      <div class="tour-arrows">
        <button data-d="-1" aria-label="Previous room">${icon.back}</button>
        <span class="tour-count"></span>
        <button data-d="1" aria-label="Next room">${icon.arrow}</button>
      </div>
    </div>
    <nav class="tour-shots" aria-label="Rooms"></nav>
    <aside class="tour-floors glass" aria-label="View from floor">
      <p class="tour-fh">View from floor</p>
      <div class="tour-fl"></div>
      <p class="tour-fm"></p>
    </aside>
    <p class="tour-note">Furniture is an indicative fit-out. The outside view is an artist's impression of the outlook at this height, not a photograph.</p>`;
  document.body.appendChild(el);
  document.body.classList.add('tour-open');

  const $ = <T extends Element>(s: string) => el.querySelector<T>(s)!;
  const img = $<HTMLImageElement>('.tour-img');
  const canvas = $<HTMLCanvasElement>('.tour-sky');
  const frame = $<HTMLDivElement>('.tour-frame');

  $('.tour-shots').innerHTML = shots.map((s, i) =>
    `<button class="tour-th" data-i="${i}"><img src="/img/interiors/${s.img}-t.webp" alt="" loading="lazy" /><span>${s.label}</span></button>`).join('');
  $('.tour-fl').innerHTML = siblings.map((x) =>
    `<button class="tour-fb" data-id="${x.id}" aria-label="${floorName(x.floor)}, office ${x.id}"><b>${x.floor}</b><small>${eyeHeight(x.floor)} m</small></button>`).join('');
  if (siblings.length < 2) $('.tour-floors').classList.add('single');

  // ---------- three.js sky ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'low-power' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xa8bacd);
  scene.backgroundRotation.set(0, PANO_YAW, 0);
  const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 100);
  const loader = new THREE.TextureLoader();
  const texCache = new Map<number, Promise<THREE.Texture>>();
  const pano = (floor: number) => {
    let p = texCache.get(floor);
    if (!p) {
      p = loader.loadAsync(`/img/views/floor-${floor}.jpg`).then((t) => {
        t.mapping = THREE.EquirectangularReflectionMapping;
        t.colorSpace = THREE.SRGBColorSpace;
        return t;
      });
      texCache.set(floor, p);
    }
    return p;
  };

  function aim(s: Shot) {
    const r = frame.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(w, h, false);
    cam.fov = (s.vfov * 180) / Math.PI;
    cam.aspect = w / h;
    cam.position.set(0, 0, 0);
    // Blender (x, y, z) -> three (x, z, -y)
    cam.lookAt(Math.cos(s.yaw), 0, -Math.sin(s.yaw));
    // Blender lens shift is in units of the image width
    cam.setViewOffset(w, h, 0, -s.shiftY * w, w, h);
    cam.updateProjectionMatrix();
    renderer.render(scene, cam);
  }

  async function setFloor(o: Office, fade = true) {
    office = o;
    $('.tour-eyebrow').textContent = `${floorName(o.floor)} · ${fmt(o.sqft)} sq ft`;
    $('.tour-title').textContent = `Office ${o.id}`;
    $<HTMLAnchorElement>('.tour-cta').href = waLink(officeEnquiry(o));
    $('.tour-fm').textContent = `Eye level about ${eyeHeight(o.floor)} m above the road on the ${ordinal(o.floor)} floor.`;
    el.querySelectorAll<HTMLElement>('.tour-fb').forEach((b) => b.classList.toggle('on', b.dataset.id === o.id));
    try {
      const t = await pano(o.floor);
      if (office !== o) return;
      if (fade && !reducedMotion()) await canvas.animate([{ opacity: 1 }, { opacity: 0.25 }], { duration: 180, fill: 'forwards' }).finished;
      scene.background = t;
      aim(shots[si]);
      if (fade && !reducedMotion()) canvas.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 420, fill: 'forwards' });
    } catch { /* keep the plain sky */ }
    onFloor?.(o);
  }

  function setShot(i: number, animate = true) {
    si = (i + shots.length) % shots.length;
    const s = shots[si];
    $('.tour-room').textContent = s.label;
    $('.tour-count').textContent = `${si + 1} / ${shots.length}`;
    el.querySelectorAll<HTMLElement>('.tour-th').forEach((b) => b.classList.toggle('on', Number(b.dataset.i) === si));
    const src = `/img/interiors/${s.img}.webp`;
    const swap = () => { img.src = src; aim(s); };
    if (animate && !reducedMotion() && img.src) {
      frame.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' }).finished.then(() => {
        const pre = new Image();
        pre.onload = pre.onerror = () => { swap(); frame.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 480, fill: 'forwards' }); };
        pre.src = src;
      });
    } else swap();
  }

  function onResize() { aim(shots[si]); }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowRight') setShot(si + 1);
    else if (e.key === 'ArrowLeft') setShot(si - 1);
  }
  // swipe between rooms
  let sx = 0, sy = 0;
  el.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  el.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5 && (e.target as Element).closest('.tour-stage')) setShot(si + (dx < 0 ? 1 : -1));
  });

  el.addEventListener('click', (e) => {
    const t = e.target as Element;
    if (t.closest('.tour-back')) return close();
    const th = t.closest<HTMLElement>('.tour-th');
    if (th) return setShot(Number(th.dataset.i));
    const a = t.closest<HTMLElement>('.tour-arrows button');
    if (a) return setShot(si + Number(a.dataset.d));
    const fb = t.closest<HTMLElement>('.tour-fb');
    if (fb) { const o = siblings.find((x) => x.id === fb.dataset.id); if (o && o !== office) void setFloor(o); }
  });
  window.addEventListener('resize', onResize);
  window.addEventListener('keydown', onKey);
  new ResizeObserver(onResize).observe(frame);

  function close(fromRoute = false) {
    window.removeEventListener('resize', onResize);
    window.removeEventListener('keydown', onKey);
    el.classList.add('closing');
    if (!document.querySelector('.tour:not(.closing)')) document.body.classList.remove('tour-open');
    const done = () => { el.remove(); renderer.dispose(); texCache.forEach((p) => p.then((t) => t.dispose()).catch(() => 0)); };
    if (reducedMotion() || fromRoute) done();
    else { el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' }); setTimeout(done, 280); }
    open = null;
    if (!fromRoute) onClose?.(office);
  }
  open = { close };

  if (!reducedMotion()) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 360 });
  setShot(si, false);
  void setFloor(office, false);
  $<HTMLButtonElement>('.tour-back').focus();
  // warm the other rooms
  shots.forEach((s) => { const p = new Image(); p.src = `/img/interiors/${s.img}.webp`; });
  return { close };
}
