// Level 3: the office details panel (right panel on laptops, bottom sheet on phones).

import { Office, PROJECT, STATUS_LABEL, floorName, fmt, officeEnquiry, ordinal, sqm, waLink } from '../data';
import { BANDS, IMG_H, IMG_W } from '../tower/calibration';
import { layoutOffice, Layout } from '../layout/engine';
import { miniPlanSvg } from '../layout/mini-plan';
import { icon } from '../ui';

const cache = new Map<string, Layout>();
export function layoutFor(o: Office) {
  let L = cache.get(o.id);
  if (!L) { L = layoutOffice(o); cache.set(o.id, L); }
  return L;
}

const ico = {
  area: '<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4z M4 9h16 M9 4v16" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>',
  wash: '<svg viewBox="0 0 24 24"><path d="M5 11h14v2a6 6 0 0 1-6 6h-2a6 6 0 0 1-6-6v-2Zm2 0V6a2 2 0 0 1 4 0" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
  pantry: '<svg viewBox="0 0 24 24"><path d="M6 9h10v5a4 4 0 0 1-4 4h-2a4 4 0 0 1-4-4V9Zm10 1h1.5a2 2 0 0 1 0 4H16M9 4v2M12 4v2" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
  terrace: '<svg viewBox="0 0 24 24"><path d="M12 4c3 3 3 7 0 10-3-3-3-7 0-10Zm0 10v6M5 20h14" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>',
  balcony: '<svg viewBox="0 0 24 24"><path d="M4 12h16M5 12v7M9 12v7M13 12v7M17 12v7M4 19h16M7 12V5h10v7" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>',
  corner: '<svg viewBox="0 0 24 24"><path d="M5 19V5h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M9 15h10v4" fill="none" stroke="currentColor" stroke-width="1.1" opacity=".5"/></svg>',
  height: '<svg viewBox="0 0 24 24"><path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 4v11M7.5 8.5 12 4l4.5 4.5M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  phone: '<svg viewBox="0 0 24 24"><path d="M6.6 3.5h2.6l1.4 4-2 1.3a10.5 10.5 0 0 0 6.6 6.6l1.3-2 4 1.4v2.6a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2Z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>',
  cube: '<svg viewBox="0 0 24 24"><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Zm0 9 8-4.5M12 12v9M12 12 4 7.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>',
  chev: '<svg viewBox="0 0 24 24"><path d="m7 14 5-5 5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
};

/** Tower thumbnail with the office's floor lit up. */
function locator(floor: number) {
  const x0 = 690, y0 = 190, w = 960, h = 1900;
  const b = BANDS.find((q) => q.floor === floor)!;
  return `<svg class="dt-tower" viewBox="${x0} ${y0} ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <image href="/img/hero-1200.webp" x="0" y="0" width="${IMG_W}" height="${IMG_H}" preserveAspectRatio="none"/>
    <rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="rgba(9,13,20,.38)"/>
    <rect x="${b.x0}" y="${b.y0}" width="${b.x1 - b.x0}" height="${b.y1 - b.y0}" fill="rgba(241,223,138,.55)" stroke="#f1df8a" stroke-width="8"/>
  </svg>`;
}

export function featureList(o: Office, L: Layout) {
  const f: { icon: string; label: string; sub?: string }[] = [];
  if (o.features.includes('washroom')) f.push({ icon: ico.wash, label: 'Private washroom' });
  if (o.features.includes('pantry')) f.push({ icon: ico.pantry, label: 'Pantry' });
  for (const x of o.outdoor) f.push({ icon: x.type === 'terrace' ? ico.terrace : ico.balcony, label: x.type === 'terrace' ? 'Private terrace' : 'Balcony', sub: x.dims });
  if (L.glass.length >= 2) f.push({ icon: ico.corner, label: 'Corner office', sub: `Glazing on ${L.glass.length} sides` });
  return f;
}

export function detailsHtml(o: Office) {
  const L = layoutFor(o);
  const feats = featureList(o, L);
  const status = STATUS_LABEL[o.status];
  const fl = o.floor;
  return `
  <div class="dt-grip" aria-hidden="true"></div>
  <button class="sel-x" data-act="close" aria-label="Close">×</button>
  <header class="dt-head">
    <p class="eyebrow">${floorName(fl)} · Office</p>
    <div class="dt-title"><h3 class="display dt-num">${o.id}</h3><span class="pill pill-${o.status}">${status}</span></div>
    <p class="dt-pos">${o.position}</p>
    <p class="dt-peek">${fmt(o.sqft)} sq ft · ${o.dims}</p>
  </header>
  <div class="dt-body">
    <section class="dt-tour" data-tour="${o.id}" hidden></section>
    <dl class="dt-facts">
      <div><dt>${ico.area}Approx. area</dt><dd>${fmt(o.sqft)} <span>sq ft</span><small>${fmt(sqm(o.sqft))} sq m</small></dd></div>
      <div><dt>${ico.area}Size</dt><dd class="dt-dims">${o.dims}</dd></div>
      <div><dt>${ico.height}Ceiling</dt><dd>11 <span>ft tall</span></dd></div>
      <div><dt>${ico.chev}Floor</dt><dd>${ordinal(fl)} <span>of G+17</span></dd></div>
    </dl>
    ${feats.length ? `<ul class="dt-feats">${feats.map((x) => `<li>${x.icon}<span>${x.label}${x.sub ? `<small>${x.sub}</small>` : ''}</span></li>`).join('')}</ul>` : ''}
    <section class="dt-cap">
      <h4>Suggested capacity</h4>
      <p class="dt-cap-line">${L.summary}</p>
      <div class="dt-mini" role="img" aria-label="Suggested layout, window side at the top">${miniPlanSvg(L, { labels: true })}<span class="dt-win">Window</span></div>
      <p class="dt-small">Indicative layout from our planner, sized to this office's real dimensions.</p>
    </section>
    <section class="dt-loc">
      ${locator(fl)}
      <div>
        <h4>Where it is</h4>
        <p>${floorName(fl)} of the G+17 tower</p><p>${o.position}</p>
        <p class="dt-price">${o.price ? o.price : 'Price on request'}</p>
      </div>
    </section>
    <p class="dt-small dt-note">Approx. area is width × depth from the brochure plan; refer to the RERA carpet area in your agreement. Offices are handed over as per specifications.</p>
  </div>
  <footer class="dt-actions">
    <button class="btn-gold dt-walk" data-act="tour" data-i="0" hidden>${ico.eye}<span>Walk through the office</span></button>
    <button class="btn-gold dt-3d" data-act="3d">${ico.cube}<span>Explore in 3D</span></button>
    <div class="dt-row">
      <a class="dt-btn" data-act="wa" target="_blank" rel="noopener" href="${waLink(officeEnquiry(o))}">${icon.whatsapp}<span>WhatsApp</span></a>
      <a class="dt-btn" data-act="call" href="${PROJECT.phoneHref}">${ico.phone}<span>${PROJECT.phone}</span></a>
      <button class="dt-btn dt-share" data-act="share">${ico.share}<span>Share</span></button>
    </div>
    <button class="dt-more" data-act="expand">${ico.chev}<span>Full details</span></button>
  </footer>`;
}

export async function shareOffice(o: Office, toast: (m: string) => void) {
  const url = `${location.origin}${location.pathname}#office-${o.id}`;
  const text = `Office ${o.id} at Elite The Vision, Jagatpur: ${fmt(o.sqft)} sq ft on the ${floorName(o.floor).toLowerCase()}.`;
  const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
  if (nav.share && matchMedia('(pointer: coarse)').matches) {
    try { await nav.share({ title: `Office ${o.id} · Elite The Vision`, text, url }); return; } catch { /* cancelled */ }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast('Link copied. Paste it in WhatsApp to share this office.');
  } catch {
    window.prompt('Copy this link:', url);
  }
}

/** Fills the "Inside this office" strip once the interior index has loaded. */
export async function fillTour(root: HTMLElement, o: Office) {
  const { loadInteriors, shotsFor, eyeHeight } = await import('../tour/data');
  const I = await loadInteriors();
  const sec = root.querySelector<HTMLElement>(`.dt-tour[data-tour="${o.id}"]`);
  if (!I || !sec) return;
  const shots = shotsFor(I, o);
  if (!shots.length) return;
  sec.innerHTML = `
    <button class="dt-hero" data-act="tour" data-i="0" aria-label="Walk through office ${o.id}">
      <img src="/img/interiors/${shots[0].img}-t.webp" alt="" />
      <span class="dt-hero-tag">${ico.eye}Walk through · view from ${ordinal(o.floor)} floor (~${eyeHeight(o.floor)} m)</span>
    </button>
    <div class="dt-thumbs">${shots.map((s, i) => `<button data-act="tour" data-i="${i}"><img src="/img/interiors/${s.img}-t.webp" alt="" loading="lazy" /><span>${s.label}</span></button>`).join('')}</div>`;
  sec.hidden = false;
  root.querySelector<HTMLElement>('.dt-walk')?.removeAttribute('hidden');
  root.classList.add('has-tour');
}
