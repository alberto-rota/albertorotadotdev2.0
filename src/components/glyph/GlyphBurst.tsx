"use client";

import * as React from "react";
import { fitCanvas, prefersReducedMotion, randomDecode, rgba, useDecodeColor } from "./core";

export type BurstHandle = {
  /** Send a sparse ring of decoding characters out from `origin`. */
  run: (origin?: { x: number; y: number }) => void;
};

const FONT = 13;
const DURATION = 0.55; // seconds for the ring to cross the screen
const TAIL = 0.16; // how long a cell stays lit after the ring passes
const DENSITY = 0.22; // share of cells the ring lights

/**
 * The glyph effect for opening a detail view, kept light: the view fades in
 * underneath right away while a thin, sparse ring of characters in the decode
 * colour spreads out from where you clicked and is gone in about half a second.
 * It never covers the page.
 */
export function GlyphBurst({ ref }: { ref: React.Ref<BurstHandle> }) {
  const hostRef = React.useRef<HTMLDivElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const decode = useDecodeColor();
  const rafRef = React.useRef(0);

  React.useImperativeHandle(
    ref,
    () => ({
      run(origin) {
        const host = hostRef.current;
        const canvas = canvasRef.current;
        if (!host || !canvas || prefersReducedMotion()) return;
        cancelAnimationFrame(rafRef.current);
        host.style.display = "block";
        const c = fitCanvas(host, canvas, FONT);
        if (!c) {
          host.style.display = "none";
          return;
        }
        const { ctx, cols, rows, cellW, cellH, width, height } = c;
        const ox = origin?.x ?? width / 2;
        const oy = origin?.y ?? height / 2;
        const far = Math.max(
          Math.hypot(ox, oy),
          Math.hypot(width - ox, oy),
          Math.hypot(ox, height - oy),
          Math.hypot(width - ox, height - oy)
        );
        // Only the cells the ring will light, with the time it reaches each.
        const cells: { x: number; y: number; t: number }[] = [];
        for (let r = 0; r < rows; r++) {
          for (let k = 0; k < cols; k++) {
            if (Math.random() > DENSITY) continue;
            const x = k * cellW;
            const y = r * cellH;
            const d = Math.hypot(x + cellW / 2 - ox, y + cellH / 2 - oy) / far;
            // Ease out: fast near the click, slowing as it spreads.
            cells.push({ x, y: y + cellH / 2, t: (1 - Math.sqrt(1 - d)) * DURATION + Math.random() * 0.04 });
          }
        }
        const t0 = performance.now();
        const end = DURATION + TAIL + 0.05;
        const LEVELS = 4;
        const colors = Array.from({ length: LEVELS }, (_, l) => rgba(decode, ((l + 1) / LEVELS) * 0.9));

        const frame = (now: number) => {
          const t = (now - t0) / 1000;
          ctx.clearRect(0, 0, width, height);
          const buckets: (typeof cells)[] = Array.from({ length: LEVELS }, () => []);
          for (const cell of cells) {
            const age = t - cell.t;
            if (age < 0 || age > TAIL) continue;
            buckets[Math.min(LEVELS - 1, ((1 - age / TAIL) * LEVELS) | 0)].push(cell);
          }
          for (let l = 0; l < LEVELS; l++) {
            if (!buckets[l].length) continue;
            ctx.fillStyle = colors[l];
            for (const cell of buckets[l]) ctx.fillText(randomDecode(), cell.x, cell.y);
          }
          if (t < end) rafRef.current = requestAnimationFrame(frame);
          else {
            ctx.clearRect(0, 0, width, height);
            host.style.display = "none";
          }
        };
        rafRef.current = requestAnimationFrame(frame);
      },
    }),
    [decode]
  );

  React.useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  return (
    <div ref={hostRef} aria-hidden className="pointer-events-none fixed inset-0 z-[95]" style={{ display: "none" }}>
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
