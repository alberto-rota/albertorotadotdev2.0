"use client";

import * as React from "react";
import {
  DENSITY,
  fitCanvas,
  hasFinePointer,
  pick,
  prefersReducedMotion,
  randomDecode,
  rgba,
  smooth,
  useCanvasLoop,
  useDecodeColor,
  type CellCanvas,
} from "./core";

const TORCH = 74; // px
/** Half-life of a torch reveal, seconds: how fast the glyphs close back over the picture. */
const REVEAL_HALF_LIFE = 0.55;
/** Animated GIFs are re-sampled at this rate so the glyph art plays along. */
const GIF_FPS = 9;
const LEVELS = DENSITY.length - 1;

type Art = {
  level: Uint8Array;
  color: string[];
  chars: string[];
  /** Suggested backing for a cut-out logo, or null for a full picture. */
  matte: string | null;
};

/**
 * Sample `img` into one brightness and colour per cell. Contrast is stretched
 * between the 4th and 96th percentile, so a pale paper page or a dim
 * screenshot both use the whole density ramp.
 */
type Place = { x: number; y: number; w: number; h: number };

/** Where the picture sits in the box, in CSS px (object-fit, plus an inset for `contain`). */
function placeImage(img: HTMLImageElement, c: CellCanvas, fit: "cover" | "contain", invert: boolean, inset: number): Place {
  const iw = img.naturalWidth || 1;
  const ih = img.naturalHeight || 1;
  const bw = Math.max(1, c.width - 2 * inset);
  const bh = Math.max(1, c.height - 2 * inset);
  const scale = fit === "cover" ? Math.max(bw / iw, bh / ih) : Math.min(bw / iw, bh / ih);
  const w = iw * scale;
  const h = ih * scale;
  // Papers keep the top of the page in view, like `object-top`.
  const y = fit === "cover" && invert ? inset : inset + (bh - h) / 2;
  return { x: inset + (bw - w) / 2, y, w, h };
}

let OFF: HTMLCanvasElement | null = null;

function sample(img: HTMLImageElement, c: CellCanvas, place: Place, invert: boolean, screen = false): Art | null {
  const { cols, rows } = c;
  // One scratch canvas for every sample on the page (GIFs re-sample often).
  OFF ??= document.createElement("canvas");
  if (OFF.width !== cols) OFF.width = cols;
  if (OFF.height !== rows) OFF.height = rows;
  const o = OFF.getContext("2d", { willReadFrequently: true });
  if (!o || !img.naturalWidth) return null;
  // Draw in CSS pixels through a transform onto the cell grid, on transparent.
  o.setTransform(1, 0, 0, 1, 0, 0);
  o.clearRect(0, 0, cols, rows);
  o.setTransform(1 / c.cellW, 0, 0, 1 / c.cellH, 0, 0);
  o.drawImage(img, place.x, place.y, place.w, place.h);
  let data: Uint8ClampedArray;
  try {
    data = o.getImageData(0, 0, cols, rows).data;
  } catch {
    return null; // cross-origin without CORS: no art, the picture shows as is
  }
  const n = cols * rows;
  const covered = Math.round(n * Math.min(1, (place.w * place.h) / (c.width * c.height)));
  // A cut-out (logo on transparency): opacity is the ink, whatever its colour.
  let clear = 0;
  for (let i = 0; i < n; i++) if (data[i * 4 + 3] < 200) clear++;
  const cutout = clear - (n - covered) > covered * 0.08;

  const lum = new Float32Array(n);
  const hist = new Uint32Array(256);
  let inkSum = 0;
  let inkN = 0;
  const bg = invert ? 255 : 0;
  for (let i = 0; i < n; i++) {
    const a = data[i * 4 + 3] / 255;
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const own = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    let l: number;
    if (cutout) {
      l = a;
      if (a > 0.5) {
        inkSum += own;
        inkN++;
      }
    } else {
      l = (own * 255 * a + bg * (1 - a)) / 255;
      if (invert) l = 1 - l;
    }
    lum[i] = l;
    hist[Math.min(255, (l * 255) | 0)]++;
  }
  const pct = (p: number) => {
    let acc = 0;
    for (let k = 0; k < 256; k++) {
      acc += hist[k];
      if (acc >= n * p) return k / 255;
    }
    return 1;
  };
  // Screens (terminal recordings) are one flat background with thin text on
  // it: measure from the background up, or the text averages away.
  const lo = cutout ? 0 : screen ? pct(0.5) : pct(0.04);
  // Never stretch a near-flat frame (a blank GIF frame) into noise.
  const hi = cutout ? 1 : Math.max(lo + 0.22, pct(screen ? 0.985 : 0.96));
  const level = new Uint8Array(n);
  const color = new Array<string>(n);
  const chars = new Array<string>(n);
  for (let i = 0; i < n; i++) {
    const l = Math.pow(Math.min(1, Math.max(0, (lum[i] - lo) / (hi - lo))), invert || cutout ? 0.9 : 0.7);
    const lv = Math.round(l * LEVELS);
    level[i] = lv;
    chars[i] = pick(DENSITY[lv]);
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    const sat = mx ? (mx - mn) / mx : 0;
    if (sat > 0.28 && mx > 36) {
      // Keep the hue, lift it so a dark saturated pixel still reads.
      const k = 255 / Math.max(90, mx);
      color[i] = `rgb(${Math.min(255, r * k) | 0}, ${Math.min(255, g * k) | 0}, ${Math.min(255, b * k) | 0})`;
    } else {
      const v = (120 + l * 135) | 0;
      color[i] = `rgb(${v}, ${v}, ${v})`;
    }
  }
  // Light ink wants a dark backing when revealed, dark ink a light one.
  const matte = cutout ? (inkN && inkSum / inkN > 0.55 ? "#000" : "#fff") : null;
  return { level, color, chars, matte };
}

/**
 * A picture drawn in characters. The image is sampled into the cell grid and
 * every cell picks a glyph by brightness (`DENSITY`) and keeps the pixel's hue.
 * The real picture sits underneath: the pointer is a torch that burns the
 * glyphs away around it, so you see the photo through a hole that closes
 * again behind you, its rim flashing in the decode colour.
 *
 * `settle` instead dissolves the glyphs for good once the image is on screen
 * (used in the detail view, where the picture itself is the content).
 * Animated GIFs are re-sampled continuously, so the art plays with them.
 */
export function GlyphImage({
  src,
  alt = "",
  fit = "cover",
  invert = false,
  fontSize = 8,
  settle = false,
  className = "",
  imgClassName = "",
  active = false,
  matte,
  inset = 0,
  screen = false,
}: {
  src: string;
  alt?: string;
  fit?: "cover" | "contain";
  /** Light backgrounds (paper pages): dark ink becomes the bright glyphs. */
  invert?: boolean;
  fontSize?: number;
  settle?: boolean;
  className?: string;
  imgClassName?: string;
  /** The card around it is hovered: glyphs brighten. */
  active?: boolean;
  /** Colour behind the revealed picture; "auto" picks by the logo's ink. */
  matte?: string;
  /** Padding around a `contain` picture, px; match it in `imgClassName`. */
  inset?: number;
  /** A screen recording: flat background, thin bright text. */
  screen?: boolean;
}) {
  const hostRef = React.useRef<HTMLDivElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const imgRef = React.useRef<HTMLImageElement | null>(null);
  const frameRef = React.useRef<((dt: number, t: number) => boolean) | null>(null);
  const [loaded, setLoaded] = React.useState(false);
  const [plain, setPlain] = React.useState(false);
  const decode = useDecodeColor();
  const wake = useCanvasLoop(hostRef, frameRef);
  const isGif = /\.gif($|\?)/i.test(src);

  React.useEffect(() => {
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth) setLoaded(true);
  }, [src]);

  React.useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!host || !canvas || !img || !loaded) return;
    const reduced = prefersReducedMotion();
    const fine = hasFinePointer();
    const RED = rgba(decode, 0.95);

    let c: CellCanvas | null = null;
    let art: Art | null = null;
    let place: Place = { x: 0, y: 0, w: 0, h: 0 };
    let shown = false;
    let reveal = new Float32Array(0);
    let thresh = new Float32Array(0);
    let settleAt = -1;
    let pointer: { x: number; y: number } | null = null;
    let lastSample = 0;
    let lastChurn = 0;
    let dirty = true;

    const build = () => {
      c = fitCanvas(host, canvas, fontSize);
      if (!c) return;
      place = placeImage(img, c, fit, invert, inset);
      art = sample(img, c, place, invert, screen);
      if (art && matte === "auto") img.style.background = art.matte ?? "";
      if (!art) {
        setPlain(true);
        return;
      }
      const n = c.cols * c.rows;
      reveal = new Float32Array(n);
      thresh = new Float32Array(n);
      // Settling runs outward from the centre, frayed by noise.
      for (let i = 0; i < n; i++) {
        const col = i % c.cols;
        const row = (i - col) / c.cols;
        const dx = col / c.cols - 0.5;
        const dy = row / c.rows - 0.5;
        thresh[i] = Math.min(1, Math.hypot(dx, dy) * 1.2 + Math.random() * 0.35);
      }
      if (settle && reduced) reveal.fill(1);
      dirty = true;
    };
    build();

    const cellAt = (i: number) => {
      const col = i % c!.cols;
      return [col * c!.cellW, ((i - col) / c!.cols) * c!.cellH] as const;
    };

    const paint = () => {
      if (!c || !art) return;
      const { ctx, width, height, cellW, cellH, cols } = c;
      // One solid black ground: per-cell fills leave hairline seams between rows.
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, width, height);
      // The picture, through the revealed cells, in a few opacity steps.
      const STEPS = 4;
      for (let s = 1; s <= STEPS; s++) {
        const lo = (s - 1) / STEPS;
        const hi = s / STEPS;
        let any = false;
        ctx.beginPath();
        for (let i = 0; i < reveal.length; i++) {
          const v = reveal[i];
          if (v <= 0.02 || v <= lo || (v > hi && s < STEPS)) continue;
          const col = i % cols;
          ctx.rect(col * cellW - 0.25, ((i - col) / cols) * cellH - 0.25, cellW + 0.5, cellH + 0.5);
          any = true;
        }
        if (!any) continue;
        ctx.save();
        ctx.clip();
        ctx.globalAlpha = hi;
        const backing = matte === "auto" ? art.matte : matte;
        if (backing) {
          ctx.fillStyle = backing;
          ctx.fillRect(0, 0, width, height);
        }
        ctx.drawImage(img, place.x, place.y, place.w, place.h);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      const half = cellH / 2;
      for (let i = 0; i < reveal.length; i++) {
        const v = reveal[i];
        if (v > 0.98) continue;
        const lv = art.level[i];
        const rim = v > 0.15 && v < 0.7;
        if (!lv && !rim) continue;
        const [x, y] = cellAt(i);
        if (rim) {
          ctx.fillStyle = RED;
          ctx.globalAlpha = 1;
          ctx.fillText(randomDecode(), x, y + half);
          continue;
        }
        ctx.fillStyle = art.color[i];
        ctx.globalAlpha = 1 - v;
        ctx.fillText(art.chars[i], x, y + half);
      }
      ctx.globalAlpha = 1;
    };

    /** Swap a few glyphs for others of the same weight, redrawing only those cells. */
    const churn = (count: number) => {
      if (!c || !art) return;
      const { ctx, cellW, cellH } = c;
      for (let k = 0; k < count; k++) {
        const i = (Math.random() * art.level.length) | 0;
        const lv = art.level[i];
        if (!lv || reveal[i] > 0.02) continue;
        art.chars[i] = pick(DENSITY[lv]);
        const [x, y] = cellAt(i);
        ctx.fillStyle = "#000";
        ctx.fillRect(x, y, cellW + 0.5, cellH + 0.5);
        ctx.fillStyle = art.color[i];
        ctx.fillText(art.chars[i], x, y + cellH / 2);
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
          const v = smooth((1 - d) / 0.45);
          if (v > reveal[i]) reveal[i] = v;
        }
      }
    };

    frameRef.current = (dt, t) => {
      if (!c || !art) return false;
      let busy = false;

      if (isGif && !reduced && t - lastSample > 1 / GIF_FPS) {
        lastSample = t;
        const next = sample(img, c, place, invert, screen);
        if (next) art = next;
        dirty = true;
      }
      if (isGif && !reduced) busy = true;

      if (settle && settleAt < 0 && !reduced) settleAt = t + 0.35;
      if (settle && settleAt >= 0) {
        const p = (t - settleAt) / 1.1;
        let pending = false;
        for (let i = 0; i < reveal.length; i++) {
          const target = smooth((p - thresh[i]) / 0.25);
          if (target > reveal[i]) reveal[i] = target;
          if (reveal[i] < 1) pending = true;
        }
        dirty = true;
        busy ||= pending;
        if (!pending && !shown) {
          // Fully settled: hand over to the real <img> (crisp, and GIFs keep playing).
          shown = true;
          img.style.opacity = "1";
          canvas.style.opacity = "0";
          return false;
        }
      } else {
        // Torch holes close back over the picture.
        const keep = Math.exp((-Math.LN2 / REVEAL_HALF_LIFE) * dt);
        let open = false;
        for (let i = 0; i < reveal.length; i++) {
          if (reveal[i] === 0) continue;
          reveal[i] *= keep;
          if (reveal[i] < 0.01) reveal[i] = 0;
          open = true;
        }
        if (open) dirty = true;
        busy ||= open;
      }

      if (pointer && !settle) {
        torch(pointer.x, pointer.y);
        pointer = null;
        dirty = true;
        busy = true;
      }

      if (dirty) {
        paint();
        dirty = false;
      } else if (!reduced && t - lastChurn > 1 / 14) {
        lastChurn = t;
        churn(Math.max(2, (art.level.length / 400) | 0));
      }
      // Idle cards keep churning while on screen; settled images stop.
      return busy || (!settle && !reduced);
    };

    paint();
    wake.current();

    const onMove = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      if (x < 0 || y < 0 || x > r.width || y > r.height) return;
      pointer = { x, y };
      wake.current();
    };
    if (!settle && fine && !reduced) window.addEventListener("pointermove", onMove, { passive: true });

    let lastW = host.clientWidth;
    let lastH = host.clientHeight;
    const ro = new ResizeObserver(() => {
      if (host.clientWidth === lastW && host.clientHeight === lastH) return;
      lastW = host.clientWidth;
      lastH = host.clientHeight;
      build();
      paint();
      wake.current();
    });
    ro.observe(host);

    return () => {
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      frameRef.current = null;
    };
  }, [loaded, fit, invert, fontSize, settle, decode, isGif, wake, matte, inset, screen]);

  return (
    <div ref={hostRef} className={`relative overflow-hidden bg-black ${className}`}>
      {/* Held at 1% under the opaque canvas, not 0: Chrome stops advancing a GIF
          it never paints, and the glyph art samples its current frame. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        crossOrigin="anonymous"
        loading="lazy"
        decoding="async"
        onLoad={() => setLoaded(true)}
        className={`absolute inset-0 h-full w-full ${fit === "contain" ? "object-contain" : invert ? "object-cover object-top" : "object-cover"} ${imgClassName}`}
        style={{ opacity: plain ? 1 : 0.01 }}
      />
      {!plain ? (
        <canvas
          ref={canvasRef}
          aria-hidden
          className="pointer-events-none absolute inset-0 block h-full w-full transition-[filter] duration-300"
          style={{ filter: active ? "brightness(1.35)" : undefined }}
        />
      ) : null}
    </div>
  );
}
