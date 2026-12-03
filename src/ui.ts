// Small shared UI pieces: icons, top bar, toast, motion preference.

import { GENERAL_ENQUIRY, PROJECT, waLink } from './data';

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const icon = {
  whatsapp: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2 0-.1-.2-.2-.4-.3Z"/></svg>`,
  grid: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.4" d="M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z"/></svg>`,
  info: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M12 11v5.5M12 7.6v.1" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
  arrow: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6.5l5.5 5.5-5.5 5.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  back: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H6M11 6.5 5.5 12l5.5 5.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  up: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6.5 14.5 5.5-5.5 5.5 5.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  down: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6.5 9.5 5.5 5.5 5.5-5.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
};

export function topBar(): HTMLElement {
  const el = document.createElement('header');
  el.className = 'topbar';
  el.innerHTML = `
    <a class="brand" href="#" aria-label="Elite The Vision, back to the tower">
      <picture>
        <source type="image/webp" srcset="/img/logo-240.webp 240w, /img/logo-480.webp 480w" sizes="110px" />
        <img src="/img/logo-240.png" srcset="/img/logo-240.png 240w, /img/logo-480.png 480w" sizes="110px"
             width="240" height="132" alt="Elite The Vision · Offices &amp; Showrooms" />
      </picture>
    </a>
    <nav class="topnav" aria-label="More">
      <button class="navbtn" data-act="gallery">${icon.grid}<span>Gallery</span></button>
      <button class="navbtn" data-act="project">${icon.info}<span>Project</span></button>
      <a class="btn-gold btn-enquire" target="_blank" rel="noopener" href="${waLink(GENERAL_ENQUIRY)}">
        ${icon.whatsapp}<span>Enquire</span>
      </a>
    </nav>`;
  el.querySelectorAll<HTMLButtonElement>('[data-act]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (b.dataset.act === 'gallery') (await import('./extras/gallery')).openGallery();
      else (await import('./extras/project')).openProject();
    }),
  );
  return el;
}

let toastTimer = 0;
export function toast(msg: string) {
  let t = document.querySelector<HTMLDivElement>('.toast');
  if (!t) {
    t = document.createElement('div');
    t.className = 'toast glass';
    t.setAttribute('role', 'status');
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t!.classList.remove('show'), 2600);
}

export const phoneLine = () => `<a href="${PROJECT.phoneHref}">${PROJECT.phone}</a>`;
