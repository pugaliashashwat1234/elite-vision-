// Level 4: the 3D fit-out screen. Three.js is loaded only when this opens.
import { Office, PROJECT, STATUS_LABEL, floorName, fmt, officeEnquiry, waLink } from '../data';
import { layoutFor } from '../floor/details';
import { icon, reducedMotion } from '../ui';

export interface View3D { open(o: Office): Promise<void>; close(): void; isOpen(): boolean }

export function createView3D(onClose: (o: Office) => void): View3D {
  const el = document.createElement('section');
  el.className = 'view-3d';
  el.hidden = true;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', '3D office fit-out');
  document.querySelector('.views')!.appendChild(el);

  let api: import('../three/office3d').Office3D | null = null;
  let office: Office | null = null;
  let token = 0;

  function close() {
    token++;
    api?.dispose();
    api = null;
    if (el.hidden) return;
    if (reducedMotion()) { el.hidden = true; return; }
    el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, easing: 'ease-out' }).finished.then(() => { el.hidden = true; });
  }

  async function open(o: Office) {
    const my = ++token;
    office = o;
    const L = layoutFor(o);
    el.innerHTML = `
      <div class="v3-bg" aria-hidden="true"></div>
      <div class="v3-canvas"></div>
      <div class="v3-labels" aria-hidden="true"></div>
      <div class="v3-scrim" aria-hidden="true"></div>
      <div class="v3-loading"><i></i><span>Building Office ${o.id}<small>${o.dims} · ${fmt(o.sqft)} sq ft</small></span></div>
      <button class="v3-back">${icon.back}<span>Office ${o.id}</span></button>
      <div class="v3-toggle glass" role="group" aria-label="Show">
        <button data-f="1" class="on" aria-pressed="true">Furnished</button>
        <button data-f="0" aria-pressed="false">As delivered</button>
      </div>
      <aside class="v3-panel glass">
        <p class="eyebrow">${floorName(o.floor)} · <span class="v3-st v3-st-${o.status}">${STATUS_LABEL[o.status]}</span></p>
        <h2 class="display v3-title">Office ${o.id}</h2>
        <p class="v3-pos">${o.position}</p>
        <dl class="v3-facts">
          <div><dt>Approx. area</dt><dd>${fmt(o.sqft)} sq ft</dd></div>
          <div><dt>Size</dt><dd>${o.dims}</dd></div>
          <div><dt>Ceiling</dt><dd>11 ft</dd></div>
        </dl>
        <p class="v3-cap">${L.summary}</p>
        <ol class="v3-views" aria-label="Views"></ol>
        <div class="v3-delivered" hidden>
          <p class="v3-dh">Handed over with</p>
          <ul><li>Vitrified tile flooring</li><li>Putty finish on all walls</li><li>Fully glazed anodized aluminium windows</li><li>Concealed wiring &amp; modular switches</li>${o.features.includes('washroom') ? '<li>Washroom with vitrified tiles &amp; concealed plumbing</li>' : ''}</ul>
        </div>
        <a class="btn-gold v3-wa" target="_blank" rel="noopener" href="${waLink(officeEnquiry(o))}">${icon.whatsapp}<span>Enquire on WhatsApp</span></a>
        <a class="v3-call" href="${PROJECT.phoneHref}">or call ${PROJECT.phone}</a>
      </aside>
      <div class="v3-room">
        <p class="v3-room-sub">Office ${o.id} · ${floorName(o.floor)}</p>
        <div class="v3-room-row">
          <button class="v3-arrow" data-dir="-1" aria-label="Previous view">${icon.back}</button>
          <h3 class="v3-room-name display">Overview</h3>
          <button class="v3-arrow" data-dir="1" aria-label="Next view">${icon.arrow}</button>
        </div>
      </div>
      <a class="v3-wa-m btn-gold" target="_blank" rel="noopener" href="${waLink(officeEnquiry(o))}" aria-label="Enquire on WhatsApp">${icon.whatsapp}<span>Enquire</span></a>
      <p class="v3-hint"></p>
      <p class="v3-disclaimer">Indicative interior for visualisation. Offices are handed over as per specifications.</p>`;
    el.hidden = false;
    el.getAnimations().forEach((a) => a.cancel());
    if (!reducedMotion()) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: 'ease-out' });

    const canvasHost = el.querySelector<HTMLElement>('.v3-canvas')!;
    const labels = el.querySelector<HTMLElement>('.v3-labels')!;
    const viewsEl = el.querySelector<HTMLOListElement>('.v3-views')!;
    const roomName = el.querySelector<HTMLElement>('.v3-room-name')!;
    const hint = el.querySelector<HTMLElement>('.v3-hint')!;
    const touch = matchMedia('(pointer: coarse)').matches;

    el.querySelector('.v3-back')!.addEventListener('click', () => onClose(o));

    const mod = await import('../three/office3d');
    if (my !== token) return; // closed or replaced while loading
    let a: import('../three/office3d').Office3D;
    try {
      a = mod.createOffice3D(canvasHost, labels, L, {
        logoUrl: '/img/logo-480.png',
        onView: (i, v) => {
          roomName.textContent = v.label;
          roomName.animate?.([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 500, easing: 'cubic-bezier(.2,.7,.2,1)' });
          viewsEl.querySelectorAll('button').forEach((b, k) => b.classList.toggle('on', k === i));
          hint.textContent = v.id === 'overview' ? (touch ? 'Drag to orbit · pinch to zoom' : 'Drag to orbit · scroll to zoom') : 'Drag to look around';
        },
      });
    } catch (err) {
      el.querySelector('.v3-loading')!.innerHTML = '<span>3D is not available on this device.<small>Please use the floor plan and details instead.</small></span>';
      console.error(err);
      return;
    }
    api = a;
    viewsEl.innerHTML = a.views.map((v, i) => `<li><button data-i="${i}" class="${i === 0 ? 'on' : ''}"><b>${String(i + 1).padStart(2, '0')}</b>${v.label}</button></li>`).join('');
    viewsEl.addEventListener('click', (e) => {
      const b = (e.target as Element).closest<HTMLElement>('[data-i]');
      if (b) a.go(Number(b.dataset.i));
    });
    let cur = 0;
    el.querySelectorAll<HTMLButtonElement>('.v3-arrow').forEach((b) => b.addEventListener('click', () => {
      cur = (Array.from(viewsEl.querySelectorAll('button')).findIndex((x) => x.classList.contains('on')) + Number(b.dataset.dir) + a.views.length) % a.views.length;
      a.go(cur);
    }));
    el.querySelectorAll<HTMLButtonElement>('.v3-toggle button').forEach((b) => b.addEventListener('click', () => {
      const on = b.dataset.f === '1';
      el.querySelectorAll<HTMLButtonElement>('.v3-toggle button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
      a.setFurnished(on);
      el.querySelector<HTMLElement>('.v3-delivered')!.hidden = on;
      el.querySelector<HTMLElement>('.v3-cap')!.hidden = !on;
      el.classList.toggle('delivered', !on);
    }));
    el.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') a.go((viewIndex() + 1) % a.views.length);
      if (e.key === 'ArrowLeft') a.go((viewIndex() - 1 + a.views.length) % a.views.length);
      if (e.key === 'Escape') onClose(o);
    });
    const viewIndex = () => Array.from(viewsEl.querySelectorAll('button')).findIndex((x) => x.classList.contains('on'));
    el.querySelector('.v3-loading')!.classList.add('done');
    el.tabIndex = -1;
    el.focus({ preventScroll: true });
  }

  return { open, close, isOpen: () => !el.hidden && !!office };
}
