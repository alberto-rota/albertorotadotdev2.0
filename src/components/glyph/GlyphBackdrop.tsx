"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { fitCanvas, hasFinePointer, pick, prefersReducedMotion, randomGlyph, rgba, type CellCanvas } from "./core";

const FONT = 12;
const LEVELS = 8;
const TRAIL_RADIUS = 34;
const FADE_HALF_LIFE = 0.42;
const SPARK_RATE = 22; // per second, across the viewport
const QUIET = ["·", ":", "⠂", "⠄", "⠁", "⠈", "╎", "┆", "'", "."];

/**
 * The page behind the page: a fixed field of character cells the size of the
 * viewport. Most of it is dark. The pointer drags a short wake of glyphs
 * behind it that drains away, and a slow scatter of dim marks blinks in and
 * out so the black never quite reads as empty.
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
    let debt = 0;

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

    const heroBottom = () => {
      const hero = document.getElementById(heroId);
      return hero ? hero.getBoundingClientRect().bottom : 0;
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!c || document.hidden) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      // Fade in as the hero leaves.
      const hb = heroBottom();
      const vis = Math.max(0, Math.min(1, 1 - hb / (c.height * 0.6)));
      host.style.opacity = vis.toFixed(3);
      if (vis === 0) return;

      const keep = Math.exp((-Math.LN2 / FADE_HALF_LIFE) * dt);
      for (let i = 0; i < lit.length; i++) {
        if (!lit[i]) continue;
        lit[i] *= keep;
        if (lit[i] < 0.02) lit[i] = 0;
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
      }

      debt += SPARK_RATE * dt;
      while (debt >= 1) {
        debt -= 1;
        const i = (Math.random() * lit.length) | 0;
        lit[i] = Math.max(lit[i], 0.25 + Math.random() * 0.35);
        chars[i] = pick(QUIET);
      }

      const { ctx, width, height, cols, cellW, cellH } = c;
      ctx.clearRect(0, 0, width, height);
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
    };
    raf = requestAnimationFrame(frame);

    const onMove = (e: PointerEvent) => {
      queued = { x: e.clientX, y: e.clientY };
    };
    if (fine) window.addEventListener("pointermove", onMove, { passive: true });
    const onResize = () => build();
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", onResize);
    };
  }, [heroId]);

  return (
    <div ref={hostRef} aria-hidden className="pointer-events-none fixed inset-0 z-0" style={{ opacity: 0 }}>
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}

const INTERACTIVE = 'a, button, [role="button"], input, textarea, select, label, summary, [data-cursor="hover"]';

/**
 * The pointer as a terminal caret: a white block, one cell wide, snapped to
 * the backdrop's character grid and inverting whatever it sits on. Over a
 * link or button it opens into a bracket pair around the cell. Still for a
 * moment, it starts to blink. Fine pointers only.
 */
export function GlyphCursor() {
  const [enabled, setEnabled] = React.useState(false);
  const ref = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!hasFinePointer()) return;
    setEnabled(true);
  }, []);

  React.useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    document.documentElement.classList.add("cursor-none");
    // Measure the backdrop's cell so the caret lands on its grid.
    const probe = document.createElement("canvas").getContext("2d");
    let cw = FONT * 0.6;
    if (probe) {
      probe.font = `${FONT}px "Cascadia Code NF", ui-monospace, monospace`;
      cw = probe.measureText("M").width || cw;
    }
    const ch = FONT * 1.22;
    el.style.width = `${cw}px`;
    let idle = 0;
    const onMove = (e: PointerEvent) => {
      const x = Math.floor(e.clientX / cw) * cw;
      const y = Math.floor(e.clientY / ch) * ch;
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      el.style.opacity = "1";
      el.dataset.idle = "false";
      window.clearTimeout(idle);
      idle = window.setTimeout(() => (el.dataset.idle = "true"), 700);
      const t = e.target as Element | null;
      el.dataset.hover = t?.closest?.(INTERACTIVE) ? "true" : "false";
    };
    const onDown = () => (el.dataset.press = "true");
    const onUp = () => (el.dataset.press = "false");
    const onLeave = () => (el.style.opacity = "0");
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    document.addEventListener("mouseleave", onLeave);
    window.addEventListener("blur", onLeave);
    return () => {
      document.documentElement.classList.remove("cursor-none");
      window.clearTimeout(idle);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      document.removeEventListener("mouseleave", onLeave);
      window.removeEventListener("blur", onLeave);
    };
  }, [enabled]);

  if (!enabled) return null;
  return createPortal(
    <div
      ref={ref}
      aria-hidden
      className="glyph-cursor"
      data-hover="false"
      data-idle="false"
      style={{ width: `${FONT * 0.6}px`, height: `${FONT * 1.22}px`, opacity: 0 }}
    >
      <span className="glyph-cursor__l">[</span>
      <span className="glyph-cursor__block" />
      <span className="glyph-cursor__r">]</span>
    </div>,
    document.body
  );
}
