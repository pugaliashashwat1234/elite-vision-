// Full-screen, swipeable gallery of the renders and brochure interiors.
import { icon, reducedMotion } from '../ui';

const ITEMS: [string, string][] = [
  ['front', 'Front elevation on the 30 m road'],
  ['across-lake', 'The tower at dusk'],
  ['lobby', 'Entrance lobby'],
  ['lift-lobby', 'Lift lobby'],
  ['director-cabin', "Director's cabin with a view"],
  ['office-interior', 'A furnished office (indicative fit-out)'],
  ['corridor', 'Office floor corridor'],
  ['lake-view', 'Looking out from an upper floor'],
  ['context', 'Elite The Vision in its neighbourhood'],
  ['aerial', 'Aerial view'],
  ['podium-front', 'Tower above the glass retail podium'],
  ['low-angle', 'Glazed façade and podium terraces'],
  ['approach', 'From the approach road'],
  ['tower', 'Elite The Vision, G+17'],
  ['side', 'Side elevation'],
  ['facade', 'Glass curtain wall'],
  ['retail', 'Retail podium · 24 showrooms'],
  ['office-11ft', '11 ft tall offices'],
  ['foyer', 'Double-height entrance foyer'],
  ['views', 'Offices with unbroken views'],
  ['parking', 'Parking on 6 levels, with two-wheeler bays'],
];

let el: HTMLElement | null = null;

export function openGallery(start = 0) {
  if (!el) el = build();
  el.hidden = false;
  document.body.classList.add('modal-open');
  if (!reducedMotion()) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, easing: 'ease-out' });
  (el as HTMLElement & { show: (i: number, d?: number) => void }).show(start, 0);
  el.focus({ preventScroll: true });
}

function build() {
  const g = document.createElement('section');
  g.className = 'gallery';
  g.hidden = true;
  g.tabIndex = -1;
  g.setAttribute('role', 'dialog');
  g.setAttribute('aria-label', 'Gallery');
  g.innerHTML = `
    <div class="ga-stage"><div class="ga-track"></div></div>
    <button class="ga-close" aria-label="Close gallery">×</button>
    <button class="ga-nav ga-prev" aria-label="Previous image">${icon.back}</button>
    <button class="ga-nav ga-next" aria-label="Next image">${icon.arrow}</button>
    <div class="ga-meta"><p class="ga-count"></p><h3 class="display ga-cap"></h3><p class="ga-note">Artist's impression from the project brochure</p></div>
    <div class="ga-thumbs" role="listbox" aria-label="Images">${ITEMS.map(([n, c], i) => `<button role="option" data-i="${i}" aria-label="${c}"><img src="/img/gallery/${n}-t.webp" alt="" loading="lazy" decoding="async" width="180" height="120"></button>`).join('')}</div>`;
  document.body.appendChild(g);
  const track = g.querySelector<HTMLDivElement>('.ga-track')!;
  const slides = ITEMS.map(([n, c]) => {
    const s = document.createElement('figure');
    s.className = 'ga-slide';
    s.dataset.src = n;
    s.innerHTML = `<picture><source type="image/webp" data-srcset="/img/gallery/${n}.webp"><img data-src="/img/gallery/${n}.jpg" alt="${c}" decoding="async"></picture>`;
    track.appendChild(s);
    return s;
  });
  let cur = 0;
  const load = (i: number) => {
    const s = slides[i];
    if (!s || s.dataset.loaded) return;
    s.dataset.loaded = '1';
    const src = s.querySelector('source')!, img = s.querySelector('img')!;
    src.srcset = src.dataset.srcset!;
    img.src = img.dataset.src!;
  };
  const show = (i: number, dur = 450) => {
    cur = (i + ITEMS.length) % ITEMS.length;
    [cur, cur + 1, cur - 1].forEach((k) => load((k + ITEMS.length) % ITEMS.length));
    track.style.transition = dur && !reducedMotion() ? `transform ${dur}ms cubic-bezier(.2,.7,.2,1)` : 'none';
    track.style.transform = `translateX(${-cur * 100}%)`;
    g.querySelector('.ga-count')!.textContent = `${String(cur + 1).padStart(2, '0')} / ${String(ITEMS.length).padStart(2, '0')}`;
    g.querySelector('.ga-cap')!.textContent = ITEMS[cur][1];
    g.querySelectorAll<HTMLElement>('.ga-thumbs button').forEach((b, k) => { b.classList.toggle('on', k === cur); b.setAttribute('aria-selected', String(k === cur)); });
    const tb = g.querySelectorAll<HTMLElement>('.ga-thumbs button')[cur];
    const strip = g.querySelector<HTMLElement>('.ga-thumbs')!;
    strip.scrollTo({ left: tb.offsetLeft - (strip.clientWidth - tb.offsetWidth) / 2, behavior: 'smooth' });
  };
  (g as HTMLElement & { show: typeof show }).show = show;
  const close = () => {
    document.body.classList.remove('modal-open');
    if (reducedMotion()) { g.hidden = true; return; }
    g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250 }).finished.then(() => { g.hidden = true; });
  };
  g.querySelector('.ga-close')!.addEventListener('click', close);
  g.querySelector('.ga-prev')!.addEventListener('click', () => show(cur - 1));
  g.querySelector('.ga-next')!.addEventListener('click', () => show(cur + 1));
  g.querySelector('.ga-thumbs')!.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-i]');
    if (b) show(Number(b.dataset.i));
  });
  g.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowRight') show(cur + 1);
    if (e.key === 'ArrowLeft') show(cur - 1);
  });
  // swipe
  const stage = g.querySelector<HTMLElement>('.ga-stage')!;
  let sx = 0, dx = 0, down = false;
  stage.addEventListener('pointerdown', (e) => { down = true; sx = e.clientX; dx = 0; track.style.transition = 'none'; stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointermove', (e) => {
    if (!down) return;
    dx = e.clientX - sx;
    track.style.transform = `translateX(calc(${-cur * 100}% + ${dx}px))`;
  });
  const up = () => {
    if (!down) return;
    down = false;
    if (Math.abs(dx) > 60) show(cur + (dx < 0 ? 1 : -1)); else show(cur, 300);
  };
  stage.addEventListener('pointerup', up);
  stage.addEventListener('pointercancel', up);
  return g;
}
