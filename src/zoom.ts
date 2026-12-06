// The drawing's zoom: a viewBox inside the full one, moved by pinch, pan, double-tap and the
// trackpad. Pure maths here; the gestures are wired in `wireZoom`.

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const MAX_ZOOM = 4;

/** Keeps the box inside the full drawing and no more than MAX_ZOOM in; null once back at 1×. */
export function clampBox(b: Box, full: Box): Box | null {
  const w = Math.min(full.w, Math.max(full.w / MAX_ZOOM, b.w));
  if (w >= full.w - 0.5) return null;
  const h = (w / full.w) * full.h;
  const x = Math.min(full.x + full.w - w, Math.max(full.x, b.x));
  const y = Math.min(full.y + full.h - h, Math.max(full.y, b.y));
  return { x, y, w, h };
}

/** Zooms by `factor` (>1 = in) keeping the drawing point (px, py) where it is on screen. */
export function zoomAt(current: Box | null, full: Box, factor: number, px: number, py: number): Box | null {
  const b = current ?? full;
  const w = b.w / factor;
  const h = b.h / factor;
  return clampBox({ x: px - ((px - b.x) / b.w) * w, y: py - ((py - b.y) / b.h) * h, w, h }, full);
}

/** Moves by (dx, dy) in drawing units. */
export function panBy(current: Box | null, full: Box, dx: number, dy: number): Box | null {
  if (!current) return null;
  return clampBox({ ...current, x: current.x - dx, y: current.y - dy }, full);
}

/** The pin nearest (x, y), if any is within `radius` (drawing units). */
export function nearestPin<T extends { pin: { x: number; y: number } }>(pins: readonly T[], x: number, y: number, radius: number): T | null {
  let best: T | null = null;
  let bestD = radius * radius;
  for (const p of pins) {
    const d = (p.pin.x - x) ** 2 + (p.pin.y - y) ** 2;
    if (d <= bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}

/**
 * The gestures. Two fingers pinch (and pan); one finger pans only once zoomed, so an unzoomed
 * drawing still scrolls the page; a double tap zooms 2× there, or back out; ctrl/⌘ + wheel (a
 * trackpad pinch) zooms on a computer. A tap that didn't move goes to `onTap` with the point; one
 * it didn't use (no pin there) counts toward a double tap, so tapping pins never zooms.
 */
export function wireZoom(svgEl: SVGSVGElement, full: Box, get: () => Box | null, set: (b: Box | null) => void, onTap: (x: number, y: number, scale: number) => boolean): void {
  const apply = (b: Box | null) => {
    set(b);
    const v = b ?? full;
    svgEl.setAttribute("viewBox", `${v.x} ${v.y} ${v.w} ${v.h}`);
    svgEl.classList.toggle("is-zoomed", !!b);
  };
  /** Screen point → drawing point, and drawing units per screen pixel. */
  const toDrawing = (cx: number, cy: number) => {
    const r = svgEl.getBoundingClientRect();
    const v = get() ?? full;
    const s = Math.max(v.w / r.width, v.h / r.height);
    // preserveAspectRatio meet: the drawing is centred in the box.
    const ox = (r.width - v.w / s) / 2;
    const oy = (r.height - v.h / s) / 2;
    return { x: v.x + (cx - r.left - ox) * s, y: v.y + (cy - r.top - oy) * s, s };
  };

  let pinch: { d: number; mid: { x: number; y: number } } | null = null;
  let pan: { cx: number; cy: number } | null = null;
  let moved = false;
  let lastTap = 0;
  const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  const midOf = (t: TouchList) => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });

  svgEl.addEventListener(
    "touchstart",
    (ev) => {
      moved = false;
      if (ev.touches.length === 2) {
        ev.preventDefault();
        pinch = { d: dist(ev.touches), mid: midOf(ev.touches) };
        pan = null;
      } else if (ev.touches.length === 1) {
        pan = { cx: ev.touches[0].clientX, cy: ev.touches[0].clientY };
      }
    },
    { passive: false }
  );
  svgEl.addEventListener(
    "touchmove",
    (ev) => {
      if (pinch && ev.touches.length === 2) {
        ev.preventDefault();
        moved = true;
        const d = dist(ev.touches);
        const mid = midOf(ev.touches);
        const p = toDrawing(mid.x, mid.y);
        let b = zoomAt(get(), full, d / pinch.d, p.x, p.y);
        b = panBy(b, full, (mid.x - pinch.mid.x) * p.s, (mid.y - pinch.mid.y) * p.s);
        apply(b);
        pinch = { d, mid };
      } else if (pan && ev.touches.length === 1) {
        const t = ev.touches[0];
        const dx = t.clientX - pan.cx;
        const dy = t.clientY - pan.cy;
        if (Math.hypot(dx, dy) > 6) moved = true;
        // Unzoomed, a one-finger drag is the page scrolling: leave it alone.
        if (!get()) return;
        ev.preventDefault();
        const s = toDrawing(t.clientX, t.clientY).s;
        apply(panBy(get(), full, dx * s, dy * s));
        pan = { cx: t.clientX, cy: t.clientY };
      }
    },
    { passive: false }
  );
  svgEl.addEventListener("touchend", (ev) => {
    if (ev.touches.length < 2) pinch = null;
    if (ev.touches.length === 0) pan = null;
  });

  svgEl.addEventListener("click", (ev) => {
    if (moved) {
      moved = false;
      return;
    }
    const p = toDrawing(ev.clientX, ev.clientY);
    if (onTap(p.x, p.y, p.s)) {
      lastTap = 0;
      return;
    }
    const now = Date.now();
    if (now - lastTap < 350) {
      lastTap = 0;
      apply(get() ? null : zoomAt(null, full, 2, p.x, p.y));
      return;
    }
    lastTap = now;
  });
  svgEl.addEventListener(
    "wheel",
    (ev) => {
      if (!ev.ctrlKey && !ev.metaKey) return;
      ev.preventDefault();
      const p = toDrawing(ev.clientX, ev.clientY);
      apply(zoomAt(get(), full, Math.exp(-ev.deltaY / 200), p.x, p.y));
    },
    { passive: false }
  );
  apply(get());
}
