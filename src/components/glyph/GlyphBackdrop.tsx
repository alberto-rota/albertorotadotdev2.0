"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { fitCanvas, hasFinePointer, prefersReducedMotion, randomGlyph, rgba, type CellCanvas } from "./core";

const FONT = 12;
const LEVELS = 8;
const TRAIL_RADIUS = 34;
const FADE_HALF_LIFE = 0.42;

/**
 * The page behind the page: a fixed field of character cells the size of the
 * viewport. Most of it is dark. The pointer drags a short wake of glyphs
 * behind it that drains away. Nothing runs while the pointer is still.
 *
 * It stays out of the way of the hero (which has its own, brighter field):
 * it fades in once the hero has mostly scrolled past.
 */
export function GlyphBackdrop({ heroId = "top" }: { heroId?: string }) {
  const hostRef = React.useRef<HTMLDivElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);

  React.useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;
    if (prefersReducedMotion()) return;
    const fine = hasFinePointer();
    const COLORS = Array.from({ length: LEVELS }, (_, i) => rgba([255, 255, 255], ((i + 1) / LEVELS) * 0.42));

    let c: CellCanvas | null = null;
    let lit = new Float32Array(0);
    let chars: string[] = [];
    let raf = 0;
    let last = performance.now();
    let queued: { x: number; y: number } | null = null;
    let prev: { x: number; y: number; t: number } | null = null;

    const build = () => {
      c = fitCanvas(host, canvas, FONT);
      if (!c) return;
      lit = new Float32Array(c.cols * c.rows);
      chars = Array.from({ length: c.cols * c.rows }, randomGlyph);
    };
    build();

    const stamp = (x: number, y: number) => {
      if (!c) return;
      const { cols, rows, cellW, cellH } = c;
      const c0 = Math.max(0, Math.floor((x - TRAIL_RADIUS) / cellW));
      const c1 = Math.min(cols - 1, Math.ceil((x + TRAIL_RADIUS) / cellW));
      const r0 = Math.max(0, Math.floor((y - TRAIL_RADIUS) / cellH));
      const r1 = Math.min(rows - 1, Math.ceil((y + TRAIL_RADIUS) / cellH));
      for (let r = r0; r <= r1; r++) {
        for (let k = c0; k <= c1; k++) {
          const d = Math.hypot((k + 0.5) * cellW - x, (r + 0.5) * cellH - y) / TRAIL_RADIUS;
          if (d >= 1 || Math.random() > 0.55) continue;
          const i = r * cols + k;
          const v = (1 - d) * (0.6 + Math.random() * 0.4);
          if (v > lit[i]) {
            lit[i] = v;
            chars[i] = randomGlyph();
          }
        }
      }
    };

    // Read the hero's position on scroll only, never inside the frame loop.
    let vis = 0;
    const measure = () => {
      const hero = document.getElementById(heroId);
      const hb = hero ? hero.getBoundingClientRect().bottom : 0;
      vis = Math.max(0, Math.min(1, 1 - hb / (window.innerHeight * 0.6)));
      host.style.opacity = vis.toFixed(3);
    };
    measure();

    // The loop only runs while there is a trail to draw; otherwise it sleeps.
    const frame = (now: number) => {
      raf = 0;
      if (!c || document.hidden) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const keep = Math.exp((-Math.LN2 / FADE_HALF_LIFE) * dt);
      let any = false;
      for (let i = 0; i < lit.length; i++) {
        if (!lit[i]) continue;
        lit[i] *= keep;
        if (lit[i] < 0.02) lit[i] = 0;
        else any = true;
      }
      if (queued) {
        const { x, y } = queued;
        queued = null;
        if (prev && now - prev.t < 120) {
          const dist = Math.hypot(x - prev.x, y - prev.y);
          const steps = Math.min(16, Math.ceil(dist / (TRAIL_RADIUS * 0.6)));
          for (let s = 1; s <= steps; s++) stamp(prev.x + ((x - prev.x) * s) / steps, prev.y + ((y - prev.y) * s) / steps);
        } else stamp(x, y);
        prev = { x, y, t: now };
        any = true;
      }
      const { ctx, width, height, cols, cellW, cellH } = c;
      ctx.clearRect(0, 0, width, height);
      if (!any) return;
      const half = cellH / 2;
      const buckets: number[][] = Array.from({ length: LEVELS }, () => []);
      for (let i = 0; i < lit.length; i++) {
        if (lit[i] > 0.04) buckets[Math.min(LEVELS - 1, (lit[i] * LEVELS) | 0)].push(i);
      }
      for (let l = 0; l < LEVELS; l++) {
        if (!buckets[l].length) continue;
        ctx.fillStyle = COLORS[l];
        for (const i of buckets[l]) {
          const col = i % cols;
          ctx.fillText(chars[i], col * cellW, ((i - col) / cols) * cellH + half);
        }
      }
      raf = requestAnimationFrame(frame);
    };
    const wake = () => {
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };

    const onMove = (e: PointerEvent) => {
      if (vis === 0) return;
      queued = { x: e.clientX, y: e.clientY };
      wake();
    };
    window.addEventListener("scroll", measure, { passive: true });
    if (fine) window.addEventListener("pointermove", onMove, { passive: true });
    const onResize = () => {
      build();
      measure();
    };
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", measure);
    };
  }, [heroId]);

  return (
    <div ref={hostRef} aria-hidden className="pointer-events-none fixed inset-0 z-0" style={{ opacity: 0 }}>
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}

const INTERACTIVE = 'a, button, [role="button"], input, textarea, select, label, summary, [data-cursor="hover"]';
const TAIL_IDLE = "_";
const TAIL_LINK = "↗";

/**
 * The pointer as a small square that sits exactly under the pointer, with a
 * single character trailing behind it on a soft lag. While the pointer moves
 * the character scrambles through glyphs; when it stops it settles into a
 * caret. Over a link the square opens into a frame and the character turns
 * into an arrow. Fine pointers only.
 */
export function GlyphCursor() {
  const [enabled, setEnabled] = React.useState(false);
  const dotRef = React.useRef<HTMLDivElement | null>(null);
  const tailRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!hasFinePointer()) return;
    setEnabled(true);
  }, []);

  React.useEffect(() => {
    const dot = dotRef.current;
    const tail = tailRef.current;
    if (!enabled || !dot || !tail) return;
    document.documentElement.classList.add("cursor-none");
    const still = prefersReducedMotion();
    let x = -100, y = -100, tx = -100, ty = -100;
    let raf = 0;
    let hover = false;
    let lastMove = 0;
    let lastSwap = 0;

    const frame = (now: number) => {
      raf = 0;
      // Exponential follow: quick to catch up, never overshoots.
      tx += (x - tx) * 0.2;
      ty += (y - ty) * 0.2;
      tail.style.transform = `translate3d(${tx + 12}px, ${ty + 10}px, 0)`;
      const moving = now - lastMove < 140;
      if (hover) tail.textContent = TAIL_LINK;
      else if (moving && !still) {
        if (now - lastSwap > 45) {
          tail.textContent = randomGlyph();
          lastSwap = now;
        }
      } else tail.textContent = TAIL_IDLE;
      tail.dataset.idle = !moving && !hover ? "true" : "false";
      if (Math.abs(x - tx) > 0.3 || Math.abs(y - ty) > 0.3 || moving) raf = requestAnimationFrame(frame);
    };
    const wake = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };

    const onMove = (e: PointerEvent) => {
      x = e.clientX;
      y = e.clientY;
      if (tx < -50) {
        tx = x;
        ty = y;
      }
      lastMove = performance.now();
      dot.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
      dot.style.opacity = "1";
      tail.style.opacity = "1";
      const t = e.target as Element | null;
      hover = Boolean(t?.closest?.(INTERACTIVE));
      dot.dataset.hover = hover ? "true" : "false";
      wake();
    };
    const onDown = () => (dot.dataset.press = "true");
    const onUp = () => (dot.dataset.press = "false");
    const onLeave = () => {
      dot.style.opacity = "0";
      tail.style.opacity = "0";
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    document.addEventListener("mouseleave", onLeave);
    window.addEventListener("blur", onLeave);
    return () => {
      document.documentElement.classList.remove("cursor-none");
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      document.removeEventListener("mouseleave", onLeave);
      window.removeEventListener("blur", onLeave);
    };
  }, [enabled]);

  if (!enabled) return null;
  return createPortal(
    <>
      <div ref={dotRef} aria-hidden className="glyph-cursor" data-hover="false" style={{ opacity: 0 }} />
      <div ref={tailRef} aria-hidden className="glyph-cursor-tail" style={{ opacity: 0 }}>
        {TAIL_IDLE}
      </div>
    </>,
    document.body
  );
}
