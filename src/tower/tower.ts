// Level 1: the tower. Floor bands light up on hover/tap; a click opens that floor.

import { BANDS, BUILDING, IMG_H, IMG_W } from './calibration';
import { FloorSummary, PROJECT, fmt } from '../data';
import { icon, reducedMotion } from '../ui';

const SVG_NS = 'http://www.w3.org/2000/svg';

export interface TowerView {
  el: HTMLElement;
  layout(): void;
  zoomInto(floor: number): Promise<void>;
  reveal(): void;
  reset(): void;
  refresh(): void;
}

function rangeText(f: FloorSummary) {
  if (!f.offices.length) return '';
  return f.minSqft === f.maxSqft ? `${fmt(f.minSqft)} sq ft` : `${fmt(f.minSqft)}–${fmt(f.maxSqft)} sq ft`;
}

function headline(f: FloorSummary) {
  const parts: string[] = [];
  if (f.showrooms.length) parts.push(`${f.showrooms.length} Showrooms`);
  if (f.offices.length) parts.push(`${f.offices.length} Offices`);
  return parts.join(' · ');
}

function availText(f: FloorSummary) {
  if (f.offices.length) return `${f.available} of ${f.offices.length} available`;
  return `${f.showroomsAvailable} of ${f.showrooms.length} available`;
}

export function createTower(floors: FloorSummary[], onOpen: (floor: number) => void): TowerView {
  const byFloor = new Map(floors.map((f) => [f.floor, f]));
  const el = document.createElement('section');
  el.className = 'view view-tower';
  el.setAttribute('aria-label', 'Tower. Choose a floor.');

  el.innerHTML = `
    <div class="tw-backdrop" aria-hidden="true"></div>
    <div class="tw-stage" aria-hidden="false">
      <div class="tw-kb">
        <picture>
          <source type="image/avif" srcset="/img/hero-1200.avif 1200w, /img/hero-1800.avif 1800w, /img/hero-2400.avif 2400w" sizes="115vh" />
          <source type="image/webp" srcset="/img/hero-1200.webp 1200w, /img/hero-1800.webp 1800w, /img/hero-2400.webp 2400w" sizes="115vh" />
          <img class="tw-img" src="/img/hero-1800.jpg"
               srcset="/img/hero-1200.jpg 1200w, /img/hero-1800.jpg 1800w, /img/hero-2400.jpg 2400w" sizes="115vh"
               width="2400" height="2400" alt="Elite The Vision front elevation, a G+17 tower on a glass retail podium" fetchpriority="high" decoding="async" />
        </picture>
        <div class="tw-grade" aria-hidden="true"></div>
        <div class="tw-shimmer" aria-hidden="true"></div>
        <svg class="tw-bands" viewBox="0 0 ${IMG_W} ${IMG_H}" preserveAspectRatio="xMidYMid slice" role="group" aria-label="Floors"></svg>
      </div>
    </div>
    <div class="tw-vignette" aria-hidden="true"></div>

    <aside class="tw-panel glass" aria-label="Floors">
      <div class="tw-panel-head">
        <p class="eyebrow">Jagatpur · Ahmedabad</p>
        <h1 class="display">Choose your floor</h1>
        <p class="muted small">194 offices across 15 floors, showrooms below.</p>
      </div>
      <ol class="tw-list" role="list"></ol>
    </aside>

    <div class="tw-leader" aria-hidden="true"><i></i></div>
    <div class="tw-card glass" role="dialog" aria-live="polite" hidden></div>

    <div class="tw-sheet glass">
      <ul class="tw-stats" aria-label="Project at a glance">
        ${PROJECT.stats.map((s) => `<li><b>${s.value}</b><span class="l">${s.label}</span><span class="s">${s.short}</span></li>`).join('')}
      </ul>
      <p class="tw-hint">Tap a floor on the tower, or pick one below</p>
      <div class="tw-chips" role="list"></div>
    </div>`;

  const stage = el.querySelector<HTMLDivElement>('.tw-stage')!;
  const kb = el.querySelector<HTMLDivElement>('.tw-kb')!;
  const svg = el.querySelector<SVGSVGElement>('.tw-bands')!;
  const list = el.querySelector<HTMLOListElement>('.tw-list')!;
  const chips = el.querySelector<HTMLDivElement>('.tw-chips')!;
  const card = el.querySelector<HTMLDivElement>('.tw-card')!;
  const leader = el.querySelector<HTMLDivElement>('.tw-leader')!;
  const sheet = el.querySelector<HTMLDivElement>('.tw-sheet')!;
  const panel = el.querySelector<HTMLElement>('.tw-panel')!;

  // Gold gradient + glow filter for the bands.
  svg.innerHTML = `
    <defs>
      <linearGradient id="bandGold" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stop-color="#D8B04A" stop-opacity=".10"/>
        <stop offset=".5" stop-color="#F1DF8A" stop-opacity=".42"/>
        <stop offset="1" stop-color="#D8B04A" stop-opacity=".10"/>
      </linearGradient>
      <filter id="bandGlow" x="-10%" y="-60%" width="120%" height="220%">
        <feGaussianBlur stdDeviation="14"/>
      </filter>
    </defs>`;

  const bandEls = new Map<number, SVGGElement>();
  for (const b of BANDS) {
    const f = byFloor.get(b.floor)!;
    const g = document.createElementNS(SVG_NS, 'g');
    g.classList.add('band');
    g.dataset.floor = String(b.floor);
    g.setAttribute('tabindex', '-1');
    const w = b.x1 - b.x0;
    const h = b.y1 - b.y0;
    g.innerHTML = `
      <title>${f.name}: ${headline(f)}</title>
      <rect class="band-glow" x="${b.x0 - 6}" y="${b.y0 + 4}" width="${w + 12}" height="${h - 8}" filter="url(#bandGlow)"/>
      <rect class="band-fill" x="${b.x0}" y="${b.y0}" width="${w}" height="${h}"/>
      <line class="band-edge" x1="${b.x0}" x2="${b.x1}" y1="${b.y0}" y2="${b.y0}"/>
      <line class="band-edge" x1="${b.x0}" x2="${b.x1}" y1="${b.y1}" y2="${b.y1}"/>
      <rect class="band-hit" x="${b.x0 - 30}" y="${b.y0}" width="${w + 60}" height="${h}"/>`;
    svg.appendChild(g);
    bandEls.set(b.floor, g);
  }

  for (const f of floors) {
    const li = document.createElement('li');
    li.innerHTML = `
      <button class="tw-row" data-floor="${f.floor}" aria-label="${f.name}, ${headline(f)}">
        <span class="tw-num">${f.label}</span>
        <span class="tw-row-main">${headline(f)}${f.offices.length ? `<small>${rangeText(f)}</small>` : `<small>${f.shortNote}</small>`}</span>
        <span class="tw-avail" title="${availText(f)}"><i></i>${f.offices.length ? f.available : f.showroomsAvailable}</span>
      </button>`;
    list.appendChild(li);

    const chip = document.createElement('button');
    chip.className = 'tw-chip';
    chip.dataset.floor = String(f.floor);
    chip.setAttribute('role', 'listitem');
    chip.innerHTML = `<b>${f.label}</b><span>${f.offices.length ? `${f.offices.length} off.` : `${f.showrooms.length} shw.`}</span>`;
    chips.appendChild(chip);
  }

  // ---- layout: frame the whole building in the free space on any screen ----
  let mobile = false;
  function layout() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    mobile = vw < 900 || vh > vw * 1.05;
    el.classList.toggle('is-mobile', mobile);
    const topH = mobile ? 62 : 84;
    let left = 0;
    let right = vw;
    let bottom = vh;
    if (mobile) {
      el.style.setProperty('--sheet-h', `${sheet.offsetHeight}px`);
      bottom = vh - sheet.offsetHeight - 12;
    } else {
      left = panel.getBoundingClientRect().right + 8;
      right = vw - 250; // room for the floating floor card
      bottom = vh - 86; // stats strip
    }
    const avail = Math.max(240, bottom - topH - 8);
    const scale = avail / (BUILDING.bottom - BUILDING.top);
    const size = IMG_W * scale;
    const cx = mobile ? vw / 2 : left + (right - left) * 0.55;
    stage.style.width = `${size}px`;
    stage.style.height = `${size}px`;
    stage.style.left = `${cx - BUILDING.centerX * scale}px`;
    stage.style.top = `${topH + 4 - BUILDING.top * scale}px`;
    if (active !== null) placeCard(active);
  }

  // ---- selection / hover ----
  let active: number | null = null;
  let hideTimer = 0;

  function setActive(floor: number | null) {
    clearTimeout(hideTimer);
    if (active === floor) return;
    if (active !== null) {
      bandEls.get(active)?.classList.remove('on');
      el.querySelectorAll(`[data-floor="${active}"]`).forEach((n) => n.classList.remove('on'));
    }
    active = floor;
    if (floor === null) {
      card.classList.remove('show');
      leader.classList.remove('show');
      return;
    }
    bandEls.get(floor)?.classList.add('on');
    el.querySelectorAll(`[data-floor="${floor}"]`).forEach((n) => n.classList.add('on'));
    renderCard(byFloor.get(floor)!);
    placeCard(floor);
    card.hidden = false;
    requestAnimationFrame(() => {
      card.classList.add('show');
      if (!mobile) leader.classList.add('show');
    });
    if (mobile) {
      // Scroll only the chip row (scrollIntoView would also shift the whole view).
      const chip = chips.querySelector<HTMLElement>(`[data-floor="${floor}"]`);
      if (chip) chips.scrollTo({ left: chip.offsetLeft - (chips.clientWidth - chip.offsetWidth) / 2, behavior: reducedMotion() ? 'auto' : 'smooth' });
    }
  }

  function scheduleHide() {
    clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => setActive(null), 260);
  }

  function renderCard(f: FloorSummary) {
    const num = f.floor === 0 ? 'G' : String(f.floor).padStart(2, '0');
    const sizes = f.offices.length ? `<p class="tw-card-range">${rangeText(f)}</p>` : `<p class="tw-card-range">${f.note}</p>`;
    card.innerHTML = `
      <div class="tw-card-num"><small>Floor</small><b>${num}</b></div>
      <div class="tw-card-body">
        <p class="tw-card-title">${headline(f)}</p>
        ${sizes}
        <p class="tw-card-avail"><i></i>${availText(f)}</p>
        <button class="tw-card-go" data-open="${f.floor}">Explore floor ${icon.arrow}</button>
      </div>`;
  }

  function placeCard(floor: number) {
    const g = bandEls.get(floor);
    if (!g) return;
    const r = g.querySelector('.band-fill')!.getBoundingClientRect();
    if (mobile) {
      card.style.left = '';
      card.style.top = '';
      // Keep the card off the selected floor: dock it to the top when the band is low.
      const cardTop = window.innerHeight - sheet.offsetHeight - 10 - (card.offsetHeight || 150);
      card.classList.toggle('dock-top', r.bottom > cardTop - 8);
      return;
    }
    const cy = r.top + r.height / 2;
    const cardH = card.offsetHeight || 150;
    const x = r.right + 64;
    const y = Math.min(Math.max(cy - cardH / 2, 96), window.innerHeight - cardH - 100);
    card.style.left = `${x}px`;
    card.style.top = `${y}px`;
    leader.style.left = `${r.right - 4}px`;
    leader.style.top = `${cy}px`;
    leader.style.width = `${x - r.right + 4}px`;
  }

  // Keep the card glued to its band while the slow Ken Burns zoom moves it.
  function track() {
    if (active !== null && !mobile && el.isConnected && !el.hidden) placeCard(active);
    requestAnimationFrame(track);
  }
  requestAnimationFrame(track);

  const floorOf = (t: EventTarget | null): number | null => {
    const n = (t as Element | null)?.closest?.('[data-floor]') as HTMLElement | SVGElement | null;
    if (!n) return null;
    const v = (n as HTMLElement).dataset.floor;
    return v === undefined ? null : Number(v);
  };

  const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  // Hover (desktop)
  const zooming = () => el.classList.contains('zooming');
  el.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse' || zooming()) return;
    const f = floorOf(e.target);
    if (f !== null && (e.target as Element).closest('.band, .tw-row')) setActive(f);
    if ((e.target as Element).closest('.tw-card')) clearTimeout(hideTimer);
  });
  el.addEventListener('pointerout', (e) => {
    if (e.pointerType !== 'mouse' || zooming()) return;
    const to = e.relatedTarget as Element | null;
    if (to && to.closest('.band, .tw-row, .tw-card')) return;
    if ((e.target as Element).closest('.band, .tw-row, .tw-card')) scheduleHide();
  });

  // Click / tap
  el.addEventListener('click', (e) => {
    const t = e.target as Element;
    const open = t.closest<HTMLElement>('[data-open]');
    if (open) return onOpen(Number(open.dataset.open));
    const f = floorOf(t);
    if (f === null || !t.closest('.band, .tw-row, .tw-chip')) {
      if (!t.closest('.tw-card, .tw-sheet, .tw-panel')) setActive(null);
      return;
    }
    // Desktop: one click opens. Touch: first tap previews, second tap opens.
    if (canHover && !t.closest('.tw-chip')) return onOpen(f);
    if (active === f) return onOpen(f);
    setActive(f);
  });

  // Keyboard: rows are buttons; focusing one previews it.
  list.addEventListener('focusin', (e) => {
    const f = floorOf(e.target);
    if (f !== null) setActive(f);
  });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setActive(null);
  });

  // ---- cinematic transitions ----
  let zoomingTo: number | null = null;
  async function zoomInto(floor: number) {
    if (zoomingTo !== null) return; // a second tap while the camera is moving does nothing
    zoomingTo = floor;
    // Keep the chosen floor glowing while the camera moves in on it.
    if (active !== floor) setActive(floor);
    clearTimeout(hideTimer);
    el.classList.add('zooming');
    const g = bandEls.get(floor);
    if (!g || reducedMotion()) { zoomingTo = null; return; }
    const r = g.querySelector('.band-fill')!.getBoundingClientRect();
    const s = stage.getBoundingClientRect();
    const ox = r.left + r.width / 2 - s.left;
    const oy = r.top + r.height / 2 - s.top;
    const dx = window.innerWidth / 2 - (r.left + r.width / 2);
    const dy = window.innerHeight / 2 - (r.top + r.height / 2);
    stage.style.transformOrigin = `${ox}px ${oy}px`;
    el.classList.add('zooming');
    const anim = stage.animate(
      [{ transform: 'translate(0,0) scale(1)', filter: 'brightness(1)' },
       { transform: `translate(${dx}px, ${dy}px) scale(2.6)`, filter: 'brightness(.55)' }],
      { duration: 650, easing: 'cubic-bezier(.55,0,.35,1)', fill: 'forwards' },
    );
    try { await anim.finished; } finally { zoomingTo = null; }
  }

  /** Back to the whole building: drop any zoom left over from opening a floor. */
  function reset() {
    zoomingTo = null;
    const anims = new Set([...stage.getAnimations(), ...document.getAnimations().filter((a) => (a.effect as KeyframeEffect | null)?.target === stage)]);
    anims.forEach((a) => a.cancel());
    stage.style.transform = '';
    stage.style.transformOrigin = '';
    stage.style.opacity = '';
    stage.style.filter = '';
    el.classList.remove('zooming');
    setActive(null);
  }

  function reveal() {
    reset();
    if (reducedMotion()) return;
    stage.animate([{ transform: 'scale(1.06)', opacity: 0.4 }, { transform: 'scale(1)', opacity: 1 }], {
      duration: 700,
      easing: 'cubic-bezier(.2,.7,.2,1)',
    });
  }

  if (reducedMotion()) kb.classList.add('still');
  window.addEventListener('resize', layout);
  /** Availability changed (live sheet): update the counts shown on the tower. */
  function refresh() {
    for (const f of floors) {
      const a = el.querySelector<HTMLElement>(`.tw-row[data-floor="${f.floor}"] .tw-avail`);
      if (a) { a.title = availText(f); a.innerHTML = `<i></i>${f.offices.length ? f.available : f.showroomsAvailable}`; }
    }
    if (active !== null) { const f = byFloor.get(active); if (f) renderCard(f); }
  }

  return { el, layout, zoomInto, reveal, reset, refresh };
}
