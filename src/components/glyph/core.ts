"use client";

import * as React from "react";
import { GLYPHS } from "../site/GlyphField";
import type { Rgb } from "../site/types";

/**
 * Shared vocabulary of the glyph site: the character pools, the colour of a
 * decode, and the small helpers every canvas and every scrambling label uses.
 * Everything on this version of the page is made of the same characters as
 * the hero's name, so they all draw from here.
 */

export const MONO = '"Cascadia Code NF", ui-monospace, SFMono-Regular, Menlo, monospace';
export const DISPLAY = '"Bebas Neue", ui-sans-serif, system-ui, sans-serif';

export { GLYPHS };

/** Dense "computing" characters a cell cycles through while it decodes. */
export const DECODE = [..."01#%&@$*+=<>/\\|⣿⡿⣷⣯⣟⢿░▒╳╬"];

/**
 * Characters by visual weight, light to heavy, for turning an image into
 * glyphs. Each level offers a few interchangeable characters so a cell can
 * churn without changing how bright it reads.
 */
export const DENSITY: string[][] = [
  [" "],
  ["·", ".", "⠁", "⠂", "⠄", "⠈"],
  [":", "-", "⠃", "⠆", "⠘", "⠰", "'"],
  ["=", "+", "⠇", "⠖", "⠸", "~", "÷"],
  ["*", "x", "⠧", "⠶", "⠼", "¤", "o"],
  ["%", "#", "⠷", "⡷", "⢾", "&", "§"],
  ["@", "B", "⣷", "⣯", "⣟", "⢿", "&"],
  ["⣿", "@", "#", "W", "M", "8"],
];

/** Default decode colour; the page overrides it from `hero.glyph.colors.decode`. */
export const DECODE_RGB: Rgb = [255, 0, 0];

export function pick<T>(pool: readonly T[]): T {
  return pool[(Math.random() * pool.length) | 0];
}

export const randomGlyph = () => pick(GLYPHS);
export const randomDecode = () => pick(DECODE);

export function rgba([r, g, b]: Rgb, a: number): string {
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
}

export function hexToRgb(hex: string | undefined, fallback: Rgb = [255, 255, 255]): Rgb {
  if (!hex) return fallback;
  const h = hex.replace(/^#/, "");
  const full = h.length === 3 ? h.replace(/(.)/g, "$1$1") : h.slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n) || full.length !== 6) return fallback;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function smooth(t: number): number {
  const u = t < 0 ? 0 : t > 1 ? 1 : t;
  return u * u * (3 - 2 * u);
}

/** The colour decodes flash in, shared through context so it is set once. */
export const DecodeColor = React.createContext<Rgb>(DECODE_RGB);
export const useDecodeColor = () => React.useContext(DecodeColor);

/** True once the mono and display faces are in, so canvases measure real metrics. */
export function useFontsReady(): boolean {
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => {
    let alive = true;
    const done = () => alive && setReady(true);
    if (!document.fonts) {
      done();
      return;
    }
    Promise.all([
      document.fonts.load(`10px "Cascadia Code NF"`),
      document.fonts.load('100px "Bebas Neue"'),
    ]).then(done, done);
    return () => {
      alive = false;
    };
  }, []);
  return ready;
}

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function hasFinePointer(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

/**
 * A canvas sized to its host at device resolution, with a font set and the
 * cell metrics measured from it. Returns null until it has a size.
 */
export type CellCanvas = {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  cellW: number;
  cellH: number;
  cols: number;
  rows: number;
};

export function fitCanvas(
  host: HTMLElement,
  canvas: HTMLCanvasElement,
  fontSize: number,
  lineRatio = 1.22
): CellCanvas | null {
  const r = host.getBoundingClientRect();
  const width = Math.max(1, r.width);
  const height = Math.max(1, r.height);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.font = `${fontSize}px ${MONO}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const cellW = Math.max(fontSize * 0.55, ctx.measureText("M").width);
  const cellH = fontSize * lineRatio;
  return {
    ctx,
    width,
    height,
    cellW,
    cellH,
    cols: Math.max(1, Math.ceil(width / cellW)),
    rows: Math.max(1, Math.ceil(height / cellH)),
  };
}

/**
 * Run `frame(dt, t)` on rAF only while `el` is on screen and the tab is
 * visible. `frame` returns false to say it has nothing left to animate; the
 * loop then sleeps until `wake()` is called.
 */
export function useCanvasLoop(
  ref: React.RefObject<HTMLElement | null>,
  frame: React.MutableRefObject<((dt: number, t: number) => boolean) | null>
) {
  const wakeRef = React.useRef<() => void>(() => {});
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    let last = performance.now();
    let onScreen = false;
    const t0 = last;
    const tick = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const more = frame.current?.(dt, (now - t0) / 1000) ?? false;
      if (more && onScreen && !document.hidden) raf = requestAnimationFrame(tick);
    };
    const wake = () => {
      if (raf || !onScreen || document.hidden) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    };
    wakeRef.current = wake;
    const io = new IntersectionObserver(
      ([e]) => {
        onScreen = e.isIntersecting;
        if (onScreen) wake();
        else if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      },
      { rootMargin: "80px" }
    );
    io.observe(el);
    const onVis = () => !document.hidden && wake();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [ref, frame]);
  return wakeRef;
}

export function scrollToId(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const top = el.getBoundingClientRect().top + window.scrollY - 64;
  window.scrollTo({ top: Math.max(0, top), behavior: prefersReducedMotion() ? "auto" : "smooth" });
}

export function pad(n: number, width = 2): string {
  return String(n).padStart(width, "0");
}
