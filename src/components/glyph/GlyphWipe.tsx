"use client";

import * as React from "react";
import { fitCanvas, pick, prefersReducedMotion, randomDecode, randomGlyph, rgba, useDecodeColor } from "./core";

export type WipeHandle = {
  /** Cover the screen in glyphs from `origin`, call `onCovered`, then dissolve. */
  run: (origin: { x: number; y: number } | undefined, onCovered: () => void) => void;
};

const FONT = 14;
const IN = 0.16; // seconds for the front to reach the far corner
const HOLD = 0.02;
const OUT = 0.22; // spread of the dissolve

/**
 * The transition between the page and a detail view. A front of decoding
 * characters spreads from where you clicked until the screen is solid with
 * them; the view underneath is swapped while nothing can be seen; then the
 * cells drop out at random, each flashing once in the decode colour, and the
 * new view shows through.
 */
export function GlyphWipe({ ref }: { ref: React.Ref<WipeHandle> }) {
  const hostRef = React.useRef<HTMLDivElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const decode = useDecodeColor();
  const rafRef = React.useRef(0);

  React.useImperativeHandle(
    ref,
    () => ({
      run(origin, onCovered) {
        const host = hostRef.current;
        const canvas = canvasRef.current;
        if (!host || !canvas || prefersReducedMotion()) {
          onCovered();
          return;
        }
        cancelAnimationFrame(rafRef.current);
        host.style.display = "block";
        const c = fitCanvas(host, canvas, FONT);
        if (!c) {
          host.style.display = "none";
          onCovered();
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
        const n = cols * rows;
        const tIn = new Float32Array(n);
        const tOut = new Float32Array(n);
        const chars = new Array<string>(n);
        for (let i = 0; i < n; i++) {
          const col = i % cols;
          const row = (i - col) / cols;
          const d = Math.hypot((col + 0.5) * cellW - ox, (row + 0.5) * cellH - oy) / far;
          tIn[i] = d * IN + Math.random() * 0.05;
          tOut[i] = IN + HOLD + 0.05 + Math.random() * OUT + d * 0.08;
          chars[i] = Math.random() < 0.35 ? randomGlyph() : "";
        }
        const RED = rgba(decode, 0.95);
        const DIM = rgba([255, 255, 255], 0.22);
        const covered = IN + 0.05 + HOLD * 0.5;
        const end = IN + HOLD + 0.05 + OUT + 0.08 + 0.08;
        let swapped = false;
        const t0 = performance.now();
        const half = cellH / 2;

        const frame = (now: number) => {
          const t = (now - t0) / 1000;
          if (!swapped && t >= covered) {
            swapped = true;
            onCovered();
          }
          ctx.clearRect(0, 0, width, height);
          // Solid cells, merged into runs per row.
          ctx.fillStyle = "#000";
          for (let r = 0; r < rows; r++) {
            let start = -1;
            for (let k = 0; k <= cols; k++) {
              const i = r * cols + k;
              const solid = k < cols && t >= tIn[i] + 0.04 && t < tOut[i];
              if (solid && start < 0) start = k;
              if (!solid && start >= 0) {
                ctx.fillRect(start * cellW, r * cellH, (k - start) * cellW + 0.5, cellH + 0.5);
                start = -1;
              }
            }
          }
          for (let i = 0; i < n; i++) {
            const a = tIn[i];
            const b = tOut[i];
            if (t < a || t >= b + 0.07) continue;
            const col = i % cols;
            const x = col * cellW;
            const y = ((i - col) / cols) * cellH + half;
            if (t < a + 0.05 || t >= b) {
              ctx.fillStyle = RED;
              ctx.fillText(randomDecode(), x, y);
            } else if (chars[i]) {
              if (Math.random() < 0.08) chars[i] = pick([randomGlyph(), ""]);
              ctx.fillStyle = DIM;
              ctx.fillText(chars[i], x, y);
            }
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
