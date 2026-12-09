"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { GLYPHS } from "./GlyphField";
import { DEFAULT_GLYPH_CONFIG } from "./glyph-words";

type Props = {
  /**
   * Scroll container to track. When omitted, the component tracks the whole
   * page (window scroll). Pass a ref to attach it to an inner scroll area.
   */
  targetRef?: React.RefObject<HTMLElement | null>;
  /** Idle time (ms) before the bar fades out. Use 0 to keep it always visible. */
  hideDelay?: number;
  /** Stacking order of the overlay. */
  zIndex?: number;
  /** Space kept clear above the bar (px), for a header of another height. */
  insetTop?: number;
};

const MIN_THUMB = 40; // px — keeps the thumb grabbable on long pages
// Insets so the bar clears the floating nav (top) and breathes at the edges.
const WINDOW_INSET_TOP = 76;
const WINDOW_INSET_BOTTOM = 14;
// Element mode: clear a sticky header at the top, small breathing room below.
const ELEMENT_INSET_TOP = 58;
const ELEMENT_INSET_BOTTOM = 12;

type Metrics = {
  trackTop: number;
  trackHeight: number;
  thumbTop: number;
  thumbHeight: number;
  right: number; // px from the viewport's right edge
  show: boolean; // content actually overflows
};


/* ---------------------------------------------------------------------------
 * Glyph rail: the scrollbar drawn in the hero's language. One column of
 * terminal characters: dim flickering noise for the track, a bright churning
 * stack for the thumb, and wherever the thumb sweeps, cells decode in the
 * hero's red and drain back to noise.
 * ------------------------------------------------------------------------- */

const RAIL_FONT = 10; // px
const RAIL_LINE = 11; // px per row
const RAIL_COLS = 1;
const RAIL_FAMILY = '"Cascadia Code NF", ui-monospace, monospace';
const TRACK_GLYPHS = Array.from("┆┊╎·:⠂⠄⡀⠁⠈╷╵");
const THUMB_GLYPHS = Array.from("┃┃┃┃║⣿");
/** End caps that taper the thumb, one per column. */
const THUMB_TOP = ["╻"];
const THUMB_BOTTOM = ["╹"];
const HEAT_HALF_LIFE = 0.22; // s for a decoded cell to drain halfway
const NOISE_ALPHA = 0.16;
const NOISE_ALPHA_HOVER = 0.34;

const pick = (pool: string[]) => pool[(Math.random() * pool.length) | 0];
const rgba = ([r, g, b]: readonly number[], a: number) => `rgba(${r},${g},${b},${a})`;

type RailState = {
  thumbTop: number;
  thumbHeight: number;
  height: number;
  hover: boolean;
  dragging: boolean;
};

function GlyphRail({
  stateRef,
  active,
}: {
  stateRef: React.MutableRefObject<RailState>;
  active: boolean;
}) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !active) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const word = DEFAULT_GLYPH_CONFIG.colors.word;
    const decode = DEFAULT_GLYPH_CONFIG.colors.decode;

    let rows = 0;
    // One entry per cell, row-major: index = row * RAIL_COLS + col.
    let glyph: string[] = [];
    let flicker: Float32Array = new Float32Array(0);
    let heat: Float32Array = new Float32Array(0); // per row: the sweep lights both columns
    let prev: [number, number] | null = null;
    let raf = 0;
    let last = performance.now();

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = stateRef.current.height;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.max(1, Math.floor(h / RAIL_LINE));
      if (n !== rows) {
        rows = n;
        glyph = Array.from({ length: n * RAIL_COLS }, () => pick(TRACK_GLYPHS));
        flicker = new Float32Array(n * RAIL_COLS);
        heat = new Float32Array(n);
        prev = null;
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      resize();
      const st = stateRef.current;
      const w = canvas.clientWidth;
      const pad = (st.height - rows * RAIL_LINE) / 2;

      ctx.clearRect(0, 0, w, st.height);
      ctx.font = `${RAIL_FONT}px ${RAIL_FAMILY}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const cw = ctx.measureText("M").width;
      const x0 = w / 2 - (cw * (RAIL_COLS - 1)) / 2;

      // Thumb, in rows.
      const t0 = Math.max(0, Math.floor((st.thumbTop - pad) / RAIL_LINE));
      const t1 = Math.min(rows - 1, Math.max(t0, Math.ceil((st.thumbTop + st.thumbHeight - pad) / RAIL_LINE) - 1));

      // Rows the thumb just swept over light up in the decode colour.
      if (!reduce && prev && (prev[0] !== t0 || prev[1] !== t1)) {
        const lo = Math.min(prev[0], t0);
        const hi = Math.max(prev[1], t1);
        for (let r = lo; r <= hi; r++) if (r < t0 || r > t1) heat[r] = 1;
      }
      prev = [t0, t1];

      const decay = Math.pow(0.5, dt / HEAT_HALF_LIFE);
      const lit = st.hover || st.dragging;
      const noiseAlpha = lit ? NOISE_ALPHA_HOVER : NOISE_ALPHA;

      for (let r = 0; r < rows; r++) {
        const y = pad + r * RAIL_LINE + RAIL_LINE / 2;
        const inThumb = r >= t0 && r <= t1;
        heat[r] *= decay;

        for (let c = 0; c < RAIL_COLS; c++) {
          const k = r * RAIL_COLS + c;
          flicker[k] *= decay;

          if (inThumb) {
            const cap = t1 > t0 && r === t0 ? THUMB_TOP[c] : t1 > t0 && r === t1 ? THUMB_BOTTOM[c] : null;
            if (cap) glyph[k] = cap;
            else if (!reduce && (THUMB_GLYPHS.indexOf(glyph[k]) < 0 || Math.random() < (lit ? 9 : 3) * dt)) {
              glyph[k] = pick(THUMB_GLYPHS);
            }
            ctx.fillStyle = rgba(word, lit ? 1 : 0.88);
          } else if (heat[r] > 0.06) {
            glyph[k] = pick(GLYPHS);
            ctx.fillStyle = rgba(decode, Math.min(1, heat[r] * 1.15));
          } else {
            if (TRACK_GLYPHS.indexOf(glyph[k]) < 0) glyph[k] = pick(TRACK_GLYPHS);
            if (!reduce && Math.random() < 0.5 * dt) {
              glyph[k] = pick(TRACK_GLYPHS);
              flicker[k] = 1; // a freshly churned cell blinks a little brighter
            }
            ctx.fillStyle = rgba(word, noiseAlpha + flicker[k] * 0.25);
          }
          ctx.fillText(glyph[k], x0 + c * cw, y);
        }
      }

      raf = requestAnimationFrame(frame);
    };

    document.fonts?.load(`${RAIL_FONT}px "Cascadia Code NF"`).catch(() => {});
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [active, stateRef]);

  return <canvas ref={canvasRef} aria-hidden className="absolute inset-0 h-full w-full" />;
}

export function CustomScrollbar({ targetRef, hideDelay = 1100, zIndex = 60, insetTop }: Props) {
  const [mounted, setMounted] = React.useState(false);
  const [finePointer, setFinePointer] = React.useState(false);
  const [visible, setVisible] = React.useState(false);
  const [m, setM] = React.useState<Metrics>({
    trackTop: 0,
    trackHeight: 0,
    thumbTop: 0,
    thumbHeight: 0,
    right: 5,
    show: false,
  });

  const dragRef = React.useRef<{
    pointerY: number;
    scrollTop: number;
    range: number; // trackHeight - thumbHeight
    max: number; // scrollH - clientH
  } | null>(null);
  const hideTimer = React.useRef<number | null>(null);
  const [hover, setHover] = React.useState(false);
  const [dragging, setDragging] = React.useState(false);
  const railRef = React.useRef<RailState>({
    thumbTop: 0,
    thumbHeight: 0,
    height: 0,
    hover: false,
    dragging: false,
  });
  const rafRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    setMounted(true);
    const mq = window.matchMedia("(pointer: fine)");
    const onChange = () => setFinePointer(mq.matches);
    onChange();
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  const read = React.useCallback(() => {
    const el = targetRef?.current ?? null;
    if (el) {
      const rect = el.getBoundingClientRect();
      return {
        el,
        scrollTop: el.scrollTop,
        clientH: el.clientHeight,
        scrollH: el.scrollHeight,
        regionTop: rect.top + (insetTop ?? ELEMENT_INSET_TOP),
        regionHeight: rect.height - (insetTop ?? ELEMENT_INSET_TOP) - ELEMENT_INSET_BOTTOM,
        // Sit just inside the container's right edge.
        right: Math.max(4, window.innerWidth - rect.right + 6),
        locked: false,
      };
    }
    const doc = document.documentElement;
    return {
      el: null as HTMLElement | null,
      scrollTop: window.scrollY || doc.scrollTop,
      clientH: window.innerHeight,
      scrollH: doc.scrollHeight,
      regionTop: insetTop ?? WINDOW_INSET_TOP,
      regionHeight: window.innerHeight - (insetTop ?? WINDOW_INSET_TOP) - WINDOW_INSET_BOTTOM,
      right: 5,
      // Hide the page bar while a modal has locked body scroll.
      locked: document.body.style.overflow === "hidden",
    };
  }, [targetRef, insetTop]);

  const recompute = React.useCallback(() => {
    const s = read();
    const max = s.scrollH - s.clientH;
    if (max <= 1 || s.locked || s.regionHeight <= 0) {
      setM((p) => (p.show ? { ...p, show: false } : p));
      return;
    }
    const thumbHeight = Math.max(MIN_THUMB, (s.clientH / s.scrollH) * s.regionHeight);
    const range = s.regionHeight - thumbHeight;
    const thumbTop = range > 0 ? (s.scrollTop / max) * range : 0;
    setM({
      trackTop: s.regionTop,
      trackHeight: s.regionHeight,
      thumbTop,
      thumbHeight,
      right: s.right,
      show: true,
    });
  }, [read]);

  const reveal = React.useCallback(() => {
    setVisible(true);
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    if (hideDelay > 0) {
      hideTimer.current = window.setTimeout(() => {
        if (!dragRef.current) setVisible(false);
      }, hideDelay);
    }
  }, [hideDelay]);

  React.useEffect(() => {
    if (!mounted || !finePointer) return;
    const el = targetRef?.current ?? null;
    const source: Window | HTMLElement = el ?? window;

    const onScroll = () => {
      reveal();
      if (rafRef.current != null) return;
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        recompute();
      });
    };
    const onResize = () => recompute();

    recompute();
    reveal(); // flash once on mount so the bar is discoverable
    source.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);

    // When attached to an element (e.g. a panel that slides in), follow its
    // position for a moment while the entrance animation settles.
    let settleRaf = 0;
    if (el) {
      const start = performance.now();
      const settle = (now: number) => {
        recompute();
        if (now - start < 700) settleRaf = requestAnimationFrame(settle);
      };
      settleRaf = requestAnimationFrame(settle);
    }

    const ro = new ResizeObserver(() => recompute());
    ro.observe(el ?? document.body);

    // Re-check when body scroll is locked/unlocked (e.g. a modal opens),
    // since that doesn't fire scroll/resize events.
    const mo = new MutationObserver(() => recompute());
    if (!el) {
      mo.observe(document.body, { attributes: true, attributeFilter: ["style"] });
    }

    return () => {
      source.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      ro.disconnect();
      mo.disconnect();
      if (settleRaf) cancelAnimationFrame(settleRaf);
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
    };
  }, [mounted, finePointer, recompute, reveal, targetRef]);

  // Hand the latest geometry to the canvas loop without re-running it.
  React.useLayoutEffect(() => {
    railRef.current = {
      thumbTop: m.thumbTop,
      thumbHeight: m.thumbHeight,
      height: m.trackHeight,
      hover,
      dragging,
    };
  }, [m.thumbTop, m.thumbHeight, m.trackHeight, hover, dragging]);

  const scrollTo = React.useCallback(
    (top: number, smooth = false) => {
      const el = targetRef?.current ?? null;
      const behavior: ScrollBehavior = smooth ? "smooth" : "auto";
      if (el) el.scrollTo({ top, behavior });
      else window.scrollTo({ top, behavior });
    },
    [targetRef]
  );

  const onThumbPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const s = read();
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    dragRef.current = {
      pointerY: e.clientY,
      scrollTop: s.scrollTop,
      range: m.trackHeight - m.thumbHeight,
      max: s.scrollH - s.clientH,
    };
    setDragging(true);
    reveal();
  };

  const onThumbPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const deltaPx = e.clientY - d.pointerY;
    const deltaScroll = d.range > 0 ? (deltaPx / d.range) * d.max : 0;
    scrollTo(Math.max(0, Math.min(d.max, d.scrollTop + deltaScroll)));
    reveal();
  };

  const onThumbPointerUp = (e: React.PointerEvent) => {
    dragRef.current = null;
    setDragging(false);
    (e.currentTarget as Element).releasePointerCapture?.(e.pointerId);
    reveal();
  };

  // Click on the empty track: page towards the click.
  const onTrackPointerDown = (e: React.PointerEvent) => {
    const s = read();
    const max = s.scrollH - s.clientH;
    const localY = e.clientY - m.trackTop;
    const thumbCenter = m.thumbTop + m.thumbHeight / 2;
    const dir = localY < thumbCenter ? -1 : 1;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    scrollTo(Math.max(0, Math.min(max, s.scrollTop + dir * s.clientH * 0.9)), !reduce);
    reveal();
  };

  if (!mounted || !finePointer) return null;

  const scrollProgress = (() => {
    const range = m.trackHeight - m.thumbHeight;
    return range > 0 ? m.thumbTop / range : 0;
  })();

  // Stay mounted even when not shown, so opacity/translate animate out
  // smoothly instead of being cut off by an unmount.
  const shown = m.show && visible;

  return createPortal(
    <div
      aria-hidden
      onPointerDown={shown ? onTrackPointerDown : undefined}
      onPointerEnter={() => {
        setHover(true);
        if (shown) reveal();
      }}
      onPointerLeave={() => setHover(false)}
      style={{ top: m.trackTop, height: m.trackHeight, right: m.right, zIndex }}
      className={`group fixed w-4 transition-[opacity,transform] duration-450 ease-out ${
        shown
          ? "opacity-100 translate-x-0 pointer-events-auto"
          : "opacity-0 translate-x-2 pointer-events-none"
      }`}
    >
      <GlyphRail stateRef={railRef} active={m.show && (visible || dragging)} />

      {/* thumb hit area (the glyphs above draw it) */}
      <button
        type="button"
        aria-label="Scroll"
        onPointerDown={onThumbPointerDown}
        onPointerMove={onThumbPointerMove}
        onPointerUp={onThumbPointerUp}
        style={{ transform: `translateY(${m.thumbTop}px)`, height: m.thumbHeight }}
        className="absolute inset-x-0 top-0 cursor-grab active:cursor-grabbing"
      >
        {/* scroll readout, terminal style */}
        <span
          className={`pointer-events-none absolute right-full top-1/2 mr-1.5 -translate-y-1/2 whitespace-nowrap rounded-md border border-white/10 bg-black/80 px-1.5 py-0.5 text-[10px] leading-none text-white/75 transition-opacity duration-200 ${
            hover || dragging ? "opacity-100" : "opacity-0"
          }`}
          style={{ fontFamily: "var(--font-mono)" }}
        >
          {String(Math.round(scrollProgress * 100)).padStart(3, "0")}%
        </span>
      </button>
    </div>,
    document.body
  );
}
