// Slide-over with the project facts, specifications, location and RERA details (all from the brochure).
import { PROJECT, GENERAL_ENQUIRY, waLink } from '../data';
import { icon, reducedMotion } from '../ui';

const SPECS: [string, string, string][] = [
  ['Structure', 'Earthquake-resistant, safe and sound RCC frame structure as per IS.', 'M4 20V9l8-5 8 5v11M9 20v-6h6v6'],
  ['Doors', 'Superior-quality main doors.', 'M6 21V3h12v18M14 12h.01M4 21h16'],
  ['Windows', 'Fully glazed anodized aluminium windows.', 'M4 4h16v16H4zM12 4v16M4 12h16'],
  ['Paint', 'Putty finish on all interior walls.', 'M5 4h12v5H5zM17 6h2v5h-7v3M11 14h2v6h-2z'],
  ['Flooring', 'Vitrified tiles.', 'M3 9l9-5 9 5-9 5-9-5zM3 14l9 5 9-5'],
  ['Elevators', 'Premium-quality, high-speed, fully automatic elevators.', 'M6 3h12v18H6zM10 8l2-2 2 2M10 16l2 2 2-2'],
  ['Toilets & plumbing', 'Vitrified tile flooring, concealed plumbing and superior-quality sanitaryware.', 'M5 11h14v2a6 6 0 0 1-6 6h-2a6 6 0 0 1-6-6v-2Zm2 0V6a2 2 0 0 1 4 0'],
  ['Electrical', 'Concealed wiring and modular switches in each unit / office.', 'M13 3 5 14h6l-1 7 8-11h-6l1-7z'],
];

let el: HTMLElement | null = null;

export function openProject() {
  if (!el) el = build();
  el.hidden = false;
  document.body.classList.add('modal-open');
  requestAnimationFrame(() => el!.classList.add('in'));
  el.querySelector<HTMLElement>('.pj-panel')!.focus({ preventScroll: true });
}

function build() {
  const s = document.createElement('section');
  s.className = 'project';
  s.hidden = true;
  s.setAttribute('role', 'dialog');
  s.setAttribute('aria-label', 'About the project');
  const maps = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Elite The Vision, Malabar County, Jagatpur, Ahmedabad 382470');
  s.innerHTML = `
    <div class="pj-shade"></div>
    <div class="pj-panel glass" tabindex="-1">
      <button class="pj-close" aria-label="Close">×</button>
      <img class="pj-logo" src="/img/logo-480.webp" alt="Elite The Vision · Offices &amp; Showrooms" width="180" height="99">
      <p class="pj-lead display">Spaces that shape tomorrow.</p>
      <ul class="pj-stats">${PROJECT.stats.map((x) => `<li><b>${x.value}</b><span>${x.label}</span></li>`).join('')}</ul>
      <p class="pj-text">Elite The Vision is a G+17 landmark of premium offices and showrooms in Jagatpur, Ahmedabad: 194 offices with 11 ft tall interiors above a glass retail podium of 24 showrooms, a double-height entrance foyer, 7 lifts and parking across six levels (three basements plus ground, first and second floors).</p>

      <h4>Specifications</h4>
      <ul class="pj-specs">${SPECS.map(([t, d, p]) => `<li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg><div><b>${t}</b><span>${d}</span></div></li>`).join('')}</ul>

      <h4>Location</h4>
      <p class="pj-addr">Plot 55, Sub Plot 55/2, Malabar County, Jagatpur, Ahmedabad 382470. Near SG Highway and Nirma University, on a 30 m wide road.</p>
      <ul class="pj-dist">
        <li><b>18.7</b><span>km</span><em>Airport</em></li>
        <li><b>3.0</b><span>km</span><em>Hospital</em></li>
        <li><b>0.6</b><span>km</span><em>Garden</em></li>
      </ul>
      <a class="pj-link" href="${maps}" target="_blank" rel="noopener">Open in Google Maps ${icon.arrow}</a>

      <h4>The team</h4>
      <dl class="pj-team">
        <div><dt>Developer</dt><dd>Shakti Corporation</dd></div>
        <div><dt>Architect</dt><dd>Ms. Vidhi Gajjar, ADS Architect Pvt. Ltd.</dd></div>
      </dl>

      <h4>RERA</h4>
      <p class="pj-rera">PR/GJ/AHMEDABAD/AHMEDABAD CITY/Ahmedabad Municipal Corporation/CAA15805/060925/300629</p>
      <a class="pj-link" href="https://gujrera.gujarat.gov.in" target="_blank" rel="noopener">gujrera.gujarat.gov.in ${icon.arrow}</a>

      <h4>Contact</h4>
      <ul class="pj-contact">
        <li><a href="${PROJECT.phoneHref}">${PROJECT.phone}</a></li>
        <li><a href="mailto:${PROJECT.email}">${PROJECT.email}</a></li>
        <li><a href="https://instagram.com/${PROJECT.instagram}" target="_blank" rel="noopener">@${PROJECT.instagram}</a></li>
      </ul>
      <a class="btn-gold pj-cta" target="_blank" rel="noopener" href="${waLink(GENERAL_ENQUIRY)}">${icon.whatsapp}<span>Enquire on WhatsApp</span></a>
    </div>`;
  document.body.appendChild(s);
  const close = () => {
    s.classList.remove('in');
    document.body.classList.remove('modal-open');
    setTimeout(() => { s.hidden = true; }, reducedMotion() ? 0 : 450);
  };
  s.querySelector('.pj-close')!.addEventListener('click', close);
  s.querySelector('.pj-shade')!.addEventListener('click', close);
  s.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  return s;
}
