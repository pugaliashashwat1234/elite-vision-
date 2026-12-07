// Minimal pan & zoom for the floor plan: wheel / pinch / drag / double-tap, plus buttons.
// It transforms an inner element with CSS; taps that become drags don't trigger clicks.

export interface PanZoom {
  reset(animate?: boolean): void;
  zoomBy(f: number): void;
  focus(cx: number, cy: number, scale: number, vx?: number, vy?: number): void; // content px at scale 1 -> view point
  get scale(): number;
  moved(): boolean;
}

export function panZoom(view: HTMLElement, content: HTMLElement, onChange?: (scale: number) => void): PanZoom {
  let s = 1, tx = 0, ty = 0;
  const MIN = 1, MAX = 4;
  const pts = new Map<number, { x: number; y: number }>();
  let start: { s: number; tx: number; ty: number; d: number; mx: number; my: number } | null = null;
  let dragDist = 0;
  let lastTap = 0;

  function clamp() {
    if (s <= 1.001) { s = 1; tx = 0; ty = 0; return; }
    const w = view.clientWidth, h = view.clientHeight;
    const bx = content.offsetLeft, by = content.offsetTop;
    const cw = content.offsetWidth * s, ch = content.offsetHeight * s;
    // content edges on screen are bx+tx .. bx+tx+cw; keep the view covered (or centred if smaller)
    tx = cw > w ? Math.min(-bx, Math.max(w - cw - bx, tx)) : (w - cw) / 2 - bx;
    ty = ch > h ? Math.min(-by, Math.max(h - ch - by, ty)) : (h - ch) / 2 - by;
  }
  function apply(animate = false) {
    clamp();
    content.style.transition = animate ? 'transform .45s cubic-bezier(.2,.7,.2,1)' : 'none';
    content.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
    content.style.setProperty("--pz-s", String(s));
    view.classList.toggle('zoomed', s > 1.01);
    onChange?.(s);
  }
  function zoomAt(f: number, x: number, y: number, animate = false) {
    const ns = Math.min(MAX, Math.max(MIN, s * f));
    const r = view.getBoundingClientRect();
    const ox = x - r.left - content.offsetLeft, oy = y - r.top - content.offsetTop;
    tx = ox - ((ox - tx) * ns) / s;
    ty = oy - ((oy - ty) * ns) / s;
    s = ns;
    apply(animate);
  }

  view.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomAt(Math.exp(-e.deltaY * 0.0022), e.clientX, e.clientY);
  }, { passive: false });

  view.addEventListener('pointerdown', (e) => {
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dragDist = 0;
    begin();
  });
  function begin() {
    const p = [...pts.values()];
    const mx = p.reduce((a, q) => a + q.x, 0) / p.length;
    const my = p.reduce((a, q) => a + q.y, 0) / p.length;
    const d = p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0;
    start = { s, tx, ty, d, mx, my };
  }
  view.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !start) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = [...pts.values()];
    const mx = p.reduce((a, q) => a + q.x, 0) / p.length;
    const my = p.reduce((a, q) => a + q.y, 0) / p.length;
    dragDist = Math.max(dragDist, Math.hypot(mx - start.mx, my - start.my));
    if (p.length > 1 && start.d > 0) {
      const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      const ns = Math.min(MAX, Math.max(MIN, (start.s * d) / start.d));
      const r = view.getBoundingClientRect();
      const ox = start.mx - r.left - content.offsetLeft, oy = start.my - r.top - content.offsetTop;
      s = ns;
      tx = ox - ((ox - start.tx) * ns) / start.s + (mx - start.mx);
      ty = oy - ((oy - start.ty) * ns) / start.s + (my - start.my);
      dragDist = 99;
      apply();
    } else if (s > 1.01 && dragDist > 4) {
      tx = start.tx + (mx - start.mx);
      ty = start.ty + (my - start.my);
      view.setPointerCapture?.(e.pointerId);
      apply();
    }
  });
  const end = (e: PointerEvent) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (pts.size) begin(); else start = null;
    if (e.type === 'pointerup' && e.pointerType !== 'mouse' && dragDist < 6) {
      const now = performance.now();
      if (now - lastTap < 300) zoomAt(s > 1.5 ? 1 / s : 2.2, e.clientX, e.clientY, true);
      lastTap = now;
    }
  };
  view.addEventListener('pointerup', end);
  view.addEventListener('pointercancel', end);
  view.addEventListener('dblclick', (e) => zoomAt(s > 1.5 ? 1 / s : 2.2, e.clientX, e.clientY, true));
  // a drag must not count as a tap on an office
  view.addEventListener('click', (e) => { if (dragDist > 6) { e.stopPropagation(); e.preventDefault(); } }, true);

  return {
    reset(animate = true) { s = 1; tx = 0; ty = 0; apply(animate); },
    zoomBy(f) { const r = view.getBoundingClientRect(); zoomAt(f, r.left + r.width / 2, r.top + r.height / 2, true); },
    focus(cx, cy, scale, vx = view.clientWidth / 2, vy = view.clientHeight / 2) {
      s = Math.min(MAX, Math.max(MIN, scale));
      tx = vx - content.offsetLeft - cx * s;
      ty = vy - content.offsetTop - cy * s;
      apply(true);
    },
    get scale() { return s; },
    moved: () => dragDist > 6,
  };
}
