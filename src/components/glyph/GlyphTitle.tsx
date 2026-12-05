"use client";

import * as React from "react";
import {
  DISPLAY,
  fitCanvas,
  hasFinePointer,
  pick,
  prefersReducedMotion,
  randomDecode,
  randomGlyph,
  rgba,
  smooth,
  useCanvasLoop,
  useDecodeColor,
  useFontsReady,
  type CellCanvas,
} from "./core";

const CAP_RATIO = 0.73;
const LEVELS = 8;
const TORCH = 90;

/**
 * Rasterise `text` in the display face into one coverage value per cell,
 * fitted to the canvas height and aligned left or centre. The browser's own
 * rasteriser does the downsampling, so stroke edges come out as partial cover.
 */
function cutMask(c: CellCanvas, text: string, align: "left" | "center"): Float32Array {
  const out = new Float32Array(c.cols * c.rows);
  const off = document.createElement("canvas");
  off.width = c.cols;
  off.height = c.rows;
  const o = off.getContext("2d", { willReadFrequently: true });
  if (!o) return out;
  o.setTransform(1 / c.cellW, 0, 0, 1 / c.cellH, 0, 0);
  o.fillStyle = "#fff";
  o.textBaseline = "alphabetic";
  o.textAlign = align;
  const boxH = c.height * 0.86;
  let size = boxH / CAP_RATIO;
  const set = () => {
    o.font = `${size}px ${DISPLAY}`;
    if ("letterSpacing" in o) o.letterSpacing = `${size * 0.04}px`;
  };
  set();
  const w = o.measureText(text).width;
  if (w > c.width - 2) {
    size *= (c.width - 2) / w;
    set();
  }
  const capH = size * CAP_RATIO;
  const x = align === "left" ? 0 : c.width / 2;
  o.fillText(text, x, c.height / 2 + capH / 2);
  const data = o.getImageData(0, 0, c.cols, c.rows).data;
  for (let i = 0; i < out.length; i++) out[i] = smooth((data[i * 4 + 3] / 255 - 0.22) / 0.4);
  return out;
}

/**
 * A heading spelled out of characters, the hero's name in miniature. It
 * decodes in when scrolled to (a front sweeping left to right through the
 * decode colour), then idles with its letters flickering and churning. The
 * pointer is a torch over it: it relights the letters, wakes grey noise
 * around them and stirs the glyphs, exactly as on the hero.
 *
 * The heading text itself stays in the DOM (visually hidden) for search and
 * screen readers; the canvas is decoration.
 */
export function GlyphTitle({
  text,
  as: Tag = "h2",
  className = "h-[clamp(52px,8vw,104px)]",
  align = "left",
  fontSize,
  id,
}: {
  text: string;
  as?: React.ElementType;
  className?: string;
  align?: "left" | "center";
  fontSize?: number;
  id?: string;
}) {
  const hostRef = React.useRef<HTMLDivElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const frameRef = React.useRef<((dt: number, t: number) => boolean) | null>(null);
  const fonts = useFontsReady();
  const decode = useDecodeColor();
  const wake = useCanvasLoop(hostRef, frameRef);

  React.useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas || !fonts) return;
    const reduced = prefersReducedMotion();
    const WORD = Array.from({ length: LEVELS }, (_, i) => rgba([255, 255, 255], ((i + 1) / LEVELS) * 0.98));
    const NOISE = Array.from({ length: LEVELS }, (_, i) => rgba([255, 255, 255], ((i + 1) / LEVELS) * 0.3));
    const RED = rgba(decode, 0.95);

    let c: CellCanvas | null = null;
    let mask: Float32Array = new Float32Array(0);
    let chars: string[] = [];
    let lit: Float32Array = new Float32Array(0);
    let settle: Float32Array = new Float32Array(0);
    let started = -1;
    let pointer: { x: number; y: number } | null = null;
    let lastT = 0;

    const build = () => {
      const size = fontSize ?? (host.clientWidth < 640 ? 4.5 : 6);
      c = fitCanvas(host, canvas, size);
      if (!c) return;
      mask = cutMask(c, text, align);
      const n = c.cols * c.rows;
      chars = Array.from({ length: n }, randomGlyph);
      lit = new Float32Array(n);
      settle = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const col = i % c.cols;
        settle[i] = (col / c.cols) * 0.8 + Math.random() * 0.3;
      }
      if (reduced) started = -10;
    };
    build();

    const draw = (t: number) => {
      if (!c) return;
      const { ctx, cols, cellW, cellH, width, height } = c;
      ctx.clearRect(0, 0, width, height);
      const buckets: number[][] = Array.from({ length: LEVELS }, () => []);
      const noise: number[][] = Array.from({ length: LEVELS }, () => []);
      const red: number[] = [];
      // -1: not reached yet, -2: about to start, -10: reduced motion (settled).
      const since = started === -1 || started === -2 ? -1 : started === -10 ? 99 : t - started;
      for (let i = 0; i < mask.length; i++) {
        const m = mask[i];
        if (m > 0.02) {
          if (since < 0) continue;
          const s = settle[i];
          if (since < s - 0.28) continue;
          if (since < s) {
            red.push(i);
            continue;
          }
          const v = Math.min(1, m * (0.74 + 0.26 * lit[i]));
          if (v > 0.04) buckets[Math.min(LEVELS - 1, (v * LEVELS) | 0)].push(i);
        } else if (lit[i] > 0.05) {
          noise[Math.min(LEVELS - 1, (lit[i] * LEVELS) | 0)].push(i);
        }
      }
      const half = cellH / 2;
      const put = (i: number) => {
        const col = i % cols;
        ctx.fillText(chars[i], col * cellW, ((i - col) / cols) * cellH + half);
      };
      for (let l = 0; l < LEVELS; l++) {
        if (noise[l].length) {
          ctx.fillStyle = NOISE[l];
          noise[l].forEach(put);
        }
        if (buckets[l].length) {
          ctx.fillStyle = WORD[l];
          buckets[l].forEach(put);
        }
      }
      if (red.length) {
        ctx.fillStyle = RED;
        for (const i of red) {
          chars[i] = randomDecode();
          put(i);
        }
      }
    };

    const torch = (x: number, y: number) => {
      if (!c) return;
      const { cols, rows, cellW, cellH } = c;
      const c0 = Math.max(0, Math.floor((x - TORCH) / cellW));
      const c1 = Math.min(cols - 1, Math.ceil((x + TORCH) / cellW));
      const r0 = Math.max(0, Math.floor((y - TORCH) / cellH));
      const r1 = Math.min(rows - 1, Math.ceil((y + TORCH) / cellH));
      for (let r = r0; r <= r1; r++) {
        for (let k = c0; k <= c1; k++) {
          const d = Math.hypot((k + 0.5) * cellW - x, (r + 0.5) * cellH - y) / TORCH;
          if (d >= 1) continue;
          const i = r * cols + k;
          const v = smooth((1 - d) / 0.5);
          if (v > lit[i]) lit[i] = v;
          if (Math.random() < 0.25 * (1 - d)) chars[i] = randomGlyph();
        }
      }
    };

    frameRef.current = (dt, t) => {
      lastT = t;
      if (!c) return false;
      if (started === -1) return false;
      if (started === -2) started = t;
      // Fade: letters slowly back to their resting brightness, noise quickly.
      const keepW = Math.exp(-dt * 1.2);
      const keepN = Math.exp(-dt * 4.5);
      for (let i = 0; i < lit.length; i++) {
        if (lit[i] === 0) continue;
        lit[i] *= mask[i] > 0.02 ? keepW : keepN;
        if (lit[i] < 0.01) lit[i] = 0;
      }
      if (pointer) {
        torch(pointer.x, pointer.y);
        pointer = null;
      }
      // Ambient life: a few letters spark and churn every frame.
      const sparks = Math.random() < 0.6 ? 2 : 1;
      for (let k = 0; k < sparks; k++) {
        const i = (Math.random() * mask.length) | 0;
        if (mask[i] > 0.5) {
          lit[i] = 1;
          chars[i] = randomGlyph();
        } else if (Math.random() < 0.08) {
          lit[i] = 0.5 + Math.random() * 0.5;
          chars[i] = pick(["·", ":", "⠂", "⠄", "┆", "╎"]);
        }
      }
      if (Math.random() < 0.15) {
        const i = (Math.random() * chars.length) | 0;
        if (mask[i] > 0.02) chars[i] = randomGlyph();
      }
      draw(t);
      return !reduced;
    };

    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting || started !== -1) return;
        started = -2;
        wake.current();
        io.disconnect();
      },
      { threshold: 0.5 }
    );
    if (reduced) {
      draw(lastT);
    } else io.observe(host);

    const onMove = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      if (x < -TORCH || y < -TORCH || x > r.width + TORCH || y > r.height + TORCH) return;
      pointer = { x, y };
      wake.current();
    };
    if (!reduced && hasFinePointer()) window.addEventListener("pointermove", onMove, { passive: true });

    const ro = new ResizeObserver(() => {
      const prev = started;
      build();
      started = prev === -1 ? -1 : prev;
      if (reduced) draw(0);
      else wake.current();
    });
    ro.observe(host);

    return () => {
      io.disconnect();
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      frameRef.current = null;
    };
  }, [fonts, text, align, fontSize, decode, wake]);

  return (
    <Tag id={id} className="relative m-0 p-0">
      <span className="sr-only">{text}</span>
      <div ref={hostRef} aria-hidden className={`relative w-full ${className}`}>
        <canvas ref={canvasRef} className="absolute inset-0 block h-full w-full" />
      </div>
    </Tag>
  );
}
