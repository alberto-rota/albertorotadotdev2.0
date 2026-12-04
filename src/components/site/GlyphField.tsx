"use client";

import * as React from "react";
import { DEFAULT_GLYPH_CONFIG } from "./glyph-words";
import type { GlyphConfig, Rgb } from "./types";

/**
 * The hero title, spelled out of terminal characters.
 *
 * The field is black. Every cell holds a glyph, but nothing is painted until
 * the pointer moves over it — a torch that wipes characters into view and lets
 * them fade behind it. Cells falling inside the silhouette of the name are
 * painted white, everything else dark grey. Nothing draws the letterforms
 * directly: the name emerges purely from which characters are bright, so you
 * read it out of the noise.
 *
 * Three details do the heavy lifting:
 *
 *   - only pointer *motion* paints. A still mouse adds nothing but the ambient
 *     flicker, which is weighted heavily towards the name's own cells: enough
 *     of them are alight at any moment to keep the word half-legible, never
 *     enough to spell it out without a sweep;
 *   - the name's cells fade far slower than the grey ones, so a sweep leaves the
 *     word standing while its halo of noise drains away;
 *   - each colour (letters, noise, decode) is one ramp of alpha buckets, so a
 *     frame costs a few dozen `fillStyle` switches instead of thousands.
 *
 * Colours, timings and the word sequence come from `hero.glyph` in
 * products.json (`GlyphConfig`, defaults in `glyph-words.ts`).
 *
 * Glyphs churn slowly wherever they are already lit, and churn hard under a
 * moving pointer, in proportion to how fast it is travelling.
 *
 * The mask is rasterised from the DOM box of the `<h1>` handed in via
 * `targetRef`, so the art tracks the layout at any viewport instead of carrying
 * its own duplicate idea of where the title sits.
 *
 * Touch screens run exactly the same animation, words and decodes; they only
 * have no torch, since there is no pointer to hover with. Reduced motion gets
 * one composed still frame with the name already legible, and no decodes.
 *
 * Every few seconds the name *decodes* into something else and back — the
 * surname, then what the name is attached to (robotics, vision, the PhD). A
 * front sweeps left to right across every cell the two words touch; each one
 * scrambles through dense "computing" characters in the decode colour before it
 * settles into the new letterform or drops out to noise, with a spray of
 * flicker thrown off around the edit. The new word lands fully lit and then
 * drains at the name's slow rate, so the torch is still what makes it solid.
 */

/**
 * Deliberately even in weight. Solid fills would out-shout a white full stop
 * and the name would stop reading, so the heaviest blocks are left out and the
 * pool sticks to mid-weight punctuation, box drawing, braille and letterforms.
 */
export const GLYPHS = [
  ..."─│┌┐└┘├┤┬┴┼━┃┏┓┗┛╭╮╯╰╱╲╳═║╔╗╚╝╠╣╦╩╬",
  ..."░▒◆◇◈○●◐◑◒◓△▷▽◁▲▶▼◀",
  ..."⠿⡿⣿⣷⣯⣟⢿⡻⠫⠟⠏⠇⣤⣶⣀",
  ..."$>_~/\\|;:!?*+-=<>[]{}()#%&@^",
  ..."0123456789",
  ..."abcdefghijklmnopqrstuvwxyz",
  ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  ..."←↑→↓↔↕",
];

/**
 * Nerd Font icons, sprinkled in sparsely — the punchline of the typeface.
 * Written as escapes: these live in the Private Use Area, where a literal paste
 * is at the mercy of whatever moves the file around.
 */
const NERD = [
  "\uE0A0", // git branch
  "\uE0B0", // powerline separator
  "\uE0B2", // powerline separator, left
  "\uE702", // git
  "\uE718", // node
  "\uE73C", // python
  "\uE795", // shell
  "\uE7A8", // rust
  "\uE62B", // vs code
  "\uF002", // search
  "\uF005", // star
  "\uF00C", // check
  "\uF00D", // cross
  "\uF013", // cog
  "\uF021", // refresh
  "\uF07B", // folder
  "\uF085", // cogs
  "\uF09B", // github
  "\uF0E7", // bolt
  "\uF120", // terminal
  "\uF121", // code
  "\uF126", // fork
  "\uF15B", // file
  "\uF17C", // linux
  "\uF179", // apple
  "\uF1C0", // database
  "\uF489", // terminal, octicon
];
const NERD_CHANCE = 0.05;

const MONO_FAMILY = '"Cascadia Code NF", "JetBrains Mono", ui-monospace, monospace';
/** The name is cut from the site's display face: uppercase, condensed, solid. */
const NAME_FAMILY = '"Bebas Neue", ui-sans-serif, system-ui, sans-serif';
/**
 * What the band spells. It opens on a question and answers it once (`INTRO`,
 * in order), then settles into a loop: the name, a topic picked at random from
 * `TOPICS`, the name again, and so on. The name is home and holds longest, so
 * a visitor who glances up at any moment is most likely to catch "ALBERTO".
 *
 * `hold` is seconds the word stays fully up, not counting the decode into it.
 *
 * Every viewport spells the same words; a long one is scaled down to fit the
 * band's width, and narrow screens get finer cells to keep it legible.
 */
type Word = { text: string; hold: number };
/** A little tracking, matching the display type elsewhere on the site. */
const NAME_TRACKING = 0.04;
/** Bebas Neue's caps sit about this fraction of an em tall. */
const CAP_RATIO = 0.73;

/**
 * Font size in px; the grid is measured from it. It tracks the height of the
 * title band: the name is only as legible as the number of rows its
 * letterforms span, so a shorter band needs proportionally smaller cells.
 */
const CELL_SIZE = 7;
/**
 * Below `NARROW` px of field width the cells shrink, so that the longest word,
 * squeezed to a phone's width, still spans enough cells to read.
 */
const CELL_SIZE_NARROW = 4.5;
const NARROW = 640;
const LINE_RATIO = 1.22; // cell height as a multiple of the font size

const LEVELS = 10; // alpha buckets → one fillStyle switch each
const MIN_ALPHA = 0.03; // below this a cell isn't worth drawing
const WHITE = 1; // alpha of a fully lit cell inside the name (noise: `noiseBrightness`)

/**
 * Coverage below `MASK_LO` counts as background, above `MASK_HI` as name. The
 * band between is the anti-aliased rim of the letterforms; squeezing it keeps
 * edge cells off an ambiguous half-brightness, which is what makes the
 * silhouette mushy at this resolution.
 */
const MASK_LO = 0.22;
const MASK_HI = 0.62;

/*
 * Fade rates (`timing.*FadeHalfLife`) are the whole trick of the piece. Noise
 * dies in a fraction of a second, so it never reads as more than a glow
 * travelling with the pointer. The name holds for seconds, so every pass adds
 * to it and the word accumulates out of the noise instead of being buried by
 * it. Closing this gap is the fastest way to make the name illegible.
 */

const TORCH_RADIUS = 150; // px
/**
 * Glyphs are re-rolled over a far wider disc than the torch lights. The two
 * were the same radius and the churn read as a hard edge on the brush; pulling
 * them apart lets the name's own characters keep scrambling while the pointer
 * is somewhere else on the band, which is what makes the field feel like a
 * terminal rather than a spotlight.
 */
const CHURN_RADIUS = TORCH_RADIUS * 3;
/**
 * Fraction of the brush that is soft edge; the rest paints at full strength.
 * A plain radial falloff looks right but only ever lights the cells the brush
 * passes dead-centre over, so the top and bottom of the letterforms come out at
 * a third of the brightness and the name reads as a smudge.
 */
const TORCH_EDGE = 0.4;
/**
 * A gesture counts as continuous while its events keep arriving inside this
 * window. Within one, the brush is dragged along the segment between frames
 * rather than stamped at each position: a quick flick covers several hundred
 * pixels in a frame and would otherwise reveal a dotted line.
 */
const STROKE_GAP = 0.12; // seconds

/** Per-cell chance/frame of a new glyph, at rest and under a moving pointer. */
const CHURN_IDLE = 0.004;
const CHURN_MOVING = 0.32;
/** Pointer speed, px/s, at which the churn runs flat out. */
const CHURN_SPEED_REF = 900;
/** How quickly the remembered speed bleeds away once the pointer stops. */
const SPEED_DECAY = 6;

/**
 * Ambient flicker: single cells that blink in and fade out again with no
 * pointer involved. They keep their own clock, separate from the torch, so the
 * field is never entirely dead.
 *
 * Two populations draw from it. The scattered one lands anywhere and stays dim,
 * a sign of life in the terminal. The second is aimed: it only ever picks cells
 * inside the letterforms, and burns near-white. Never enough of them alight at
 * once to fill the name in, but enough that the shape of it is always half
 * there — the visitor should catch their own name being spelled before they
 * think to move the mouse, and sweeping the torch over it is still what makes
 * it solid.
 */
// Rates and lifetimes: `timing.noiseFlicker*` and `timing.wordFlicker*`.
const SPARK_PEAK = 0.34; // brightest a background flicker gets
const NAME_SPARK_PEAK = 0.9; // …and one in the name, scaled by coverage so rim cells stay softer
/** Coverage a cell needs before it counts as part of a letterform. */
const NAME_CELL_MIN = 0.5;

/*
 * The decode between words: the front takes `timing.decodeSweep` to cross the
 * changed columns; each cell then scrambles for about `timing.decodeScramble`.
 */
/** Coverage change that counts as a cell switching sides. */
const DECODE_DELTA = 0.25;
/** Chance a changed cell throws a flicker into a neighbouring noise cell. */
const SPRAY = 0.35;
/** Decoding cells cycle through denser, "computing" characters. */
const DECODE = [..."01#%&@$*+=<>/\\|⣿⡿⣷⣯⣟⢿░▒╳╬"];

/** Share of background cells shown in the still frame (touch, reduced motion). */
const STILL_SCATTER = 0.14;

function pickGlyph(): string {
  return Math.random() < NERD_CHANCE
    ? NERD[(Math.random() * NERD.length) | 0]
    : GLYPHS[(Math.random() * GLYPHS.length) | 0];
}

function pickDecode(): string {
  return DECODE[(Math.random() * DECODE.length) | 0];
}

/** `LEVELS` fill styles of one colour, from faint up to `max` alpha. */
function ramp([r, g, b]: Rgb, max: number): string[] {
  return Array.from({ length: LEVELS }, (_, i) => {
    const a = ((i + 1) / LEVELS) * max;
    return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
  });
}

/** Smoothstep, clamped to 0..1. */
function smooth(t: number): number {
  const u = t < 0 ? 0 : t > 1 ? 1 : t;
  return u * u * (3 - 2 * u);
}

type Box = { x: number; y: number; w: number; h: number };

type Grid = {
  cols: number;
  rows: number;
  cellW: number;
  cellH: number;
  chars: string[];
  /** How lit each cell is, 0..1. */
  lit: Float32Array;
  /** How much of each cell the name covers, 0..1 (anti-aliased). */
  mask: Float32Array;
  /** Indices of the cells solidly inside the letterforms, to spark from. */
  nameCells: number[];
  /** The mask being decoded away from; cells the front hasn't reached show it. */
  prevMask: Float32Array;
  /**
   * When each cell starts and stops scrambling, on the render clock. A zero
   * `decodeEnd` means the cell isn't decoding.
   */
  decodeStart: Float64Array;
  decodeEnd: Float64Array;
};


/**
 * Rasterise the name into one alpha value per cell.
 *
 * The offscreen canvas is only `cols × rows`, and the text is drawn through a
 * transform mapping CSS pixels onto cells — so the browser's own rasteriser
 * does the downsampling, and the anti-aliasing it produces along the strokes is
 * exactly the partial coverage we want per cell.
 */
function renderMask(
  cols: number,
  rows: number,
  cellW: number,
  cellH: number,
  box: Box,
  text: string
): Float32Array {
  const out = new Float32Array(cols * rows);
  if (box.w <= 0 || box.h <= 0) return out;
  const off = document.createElement("canvas");
  off.width = cols;
  off.height = rows;
  const octx = off.getContext("2d", { willReadFrequently: true });
  if (!octx) return out;

  octx.setTransform(1 / cellW, 0, 0, 1 / cellH, 0, 0);
  octx.textAlign = "center";
  octx.fillStyle = "#fff";

  // Fit to the reserved box on whichever axis binds first.
  let size = box.h / CAP_RATIO;
  const setSize = () => {
    octx.font = `${size}px ${NAME_FAMILY}`;
    if ("letterSpacing" in octx) octx.letterSpacing = `${size * NAME_TRACKING}px`;
  };
  setSize();
  const width = octx.measureText(text).width;
  if (width > box.w) {
    size *= box.w / width;
    setSize();
  }

  // Place the baseline by hand rather than trusting `textBaseline: middle`,
  // which centres the em box: the ascent and descent this string never uses
  // would push the caps up out of the band and under the floating nav.
  octx.textBaseline = "alphabetic";
  const capH = size * CAP_RATIO;
  octx.fillText(text, box.x + box.w / 2, box.y + box.h / 2 + capH / 2);

  const data = octx.getImageData(0, 0, cols, rows).data;
  for (let i = 0; i < out.length; i++) {
    out[i] = smooth((data[i * 4 + 3] / 255 - MASK_LO) / (MASK_HI - MASK_LO));
  }
  return out;
}

export function GlyphField({
  className,
  targetRef,
  config = DEFAULT_GLYPH_CONFIG,
}: {
  className?: string;
  /** Words, sequence, colours and timings; see `DEFAULT_GLYPH_CONFIG`. */
  config?: GlyphConfig;
  /** Element whose box the name is fitted to — the hero's `<h1>`. */
  targetRef?: React.RefObject<HTMLElement | null>;
}) {
  const hostRef = React.useRef<HTMLDivElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const [fontsReady, setFontsReady] = React.useState(false);

  // Both faces have to be in before anything is measured: the mono sets the
  // grid, the display face cuts the mask.
  React.useEffect(() => {
    let alive = true;
    const done = () => {
      if (alive) setFontsReady(true);
    };
    if (!document.fonts) {
      done();
      return;
    }
    Promise.all([
      document.fonts.load(`${CELL_SIZE}px "Cascadia Code NF"`),
      document.fonts.load('100px "Bebas Neue"'),
    ]).then(done, done);
    return () => {
      alive = false;
    };
  }, []);

  React.useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // No mouse means no torch, but the rest of the animation runs regardless.
    const noMouse = !window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const staticOnly = reduced;

    const NAME = config.name;
    const INTRO = config.intro.length ? config.intro : [NAME];
    const TOPICS = config.topics.length ? config.topics : [NAME];

    const { timing } = config;
    const GREY = config.noiseBrightness;
    const SWEEP = timing.decodeSweep;
    const JITTER = timing.decodeJitter;
    const SCRAMBLE = timing.decodeScramble;
    // Half-life → brightness lost per second: lit * exp(-rate * t) halves at t = halfLife.
    const FADE_GREY = Math.LN2 / timing.noiseFadeHalfLife;
    const FADE_NAME = Math.LN2 / timing.wordFadeHalfLife;
    const SPARK_RATE = timing.noiseFlickerRate;
    const SPARK_LIFE = timing.noiseFlickerLife;
    const NAME_SPARK_RATE = timing.wordFlickerRate;
    const NAME_SPARK_LIFE = timing.wordFlickerLife;

    const WORD_COLORS = ramp(config.colors.word, 0.98);
    const NOISE_COLORS = ramp(config.colors.noise, 0.98);
    const DECODE_COLORS = ramp(config.colors.decode, 0.95);

    let grid: Grid | null = null;
    let width = 0;
    let height = 0;
    /**
     * The word currently spelled. Reduced motion never decodes, so it would be
     * stuck on the opening question: it starts on the answer instead.
     */
    let word: Word = reduced ? NAME : INTRO[0];
    /** How far into `INTRO` we are; past its end, the loop has taken over. */
    let introAt = reduced ? INTRO.length : 0;
    /** The last topic shown, so the random pick never repeats it back to back. */
    let lastTopic: Word | null = null;
    /** Position in `TOPICS` for the "ordered" loop. */
    let topicAt = -1;
    /** The one render clock, in seconds; decodes are scheduled on it. */
    const t0 = performance.now();
    const clock = () => (performance.now() - t0) / 1000;

    /** The name's box in field-local px, taken from the `<h1>` when there is one. */
    const nameBox = (): Box => {
      const el = targetRef?.current;
      if (!el) {
        return { x: width * 0.06, y: height * 0.2, w: width * 0.88, h: height * 0.34 };
      }
      const hostRect = host.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      return {
        x: r.left - hostRect.left,
        y: r.top - hostRect.top,
        w: r.width,
        h: r.height,
      };
    };

    const resize = () => {
      const r = host.getBoundingClientRect();
      width = Math.max(1, r.width);
      height = Math.max(1, r.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cellSize = width < NARROW ? CELL_SIZE_NARROW : CELL_SIZE;
      ctx.font = `${cellSize}px ${MONO_FAMILY}`;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";

      const cellW = Math.max(cellSize * 0.7, ctx.measureText("M").width);
      const cellH = cellSize * LINE_RATIO;
      const cols = Math.max(1, Math.ceil(width / cellW) + 1);
      const rows = Math.max(1, Math.ceil(height / cellH) + 1);
      const chars = new Array<string>(cols * rows);
      for (let i = 0; i < chars.length; i++) chars[i] = pickGlyph();
      const box = nameBox();
      // A resize lands mid-word: cut whatever is up now. Any decode in flight
      // is dropped.
      const mask = renderMask(cols, rows, cellW, cellH, box, word.text);
      // The word starts fully lit, the way a decode lands one, so the opening
      // question reads before anyone moves the mouse. It then drains at the
      // name's slow rate like any other.
      const lit = new Float32Array(cols * rows);
      for (let i = 0; i < lit.length; i++) if (mask[i] > 0.02) lit[i] = 1;
      grid = {
        cols,
        rows,
        cellW,
        cellH,
        chars,
        lit,
        mask,
        nameCells: nameCellsOf(mask),
        prevMask: mask,
        decodeStart: new Float64Array(cols * rows),
        decodeEnd: new Float64Array(cols * rows),
      };
    };

    // Drawn from directly rather than rejection-sampled: the name is a small
    // fraction of the field, so rolling until a roll lands on it would spend
    // most of its rolls missing.
    function nameCellsOf(mask: Float32Array): number[] {
      const out: number[] = [];
      for (let i = 0; i < mask.length; i++) {
        if (mask[i] > NAME_CELL_MIN) out.push(i);
      }
      return out;
    }

    /**
     * Queue the decode into `text`: every cell either word covers takes part,
     * not just the ones that change sides. The name is only ever half lit, so
     * leaving shared cells alone would land the new word patchy.
     */
    const decodeTo = (text: string, now: number) => {
      const g = grid;
      if (!g) return;
      const next = renderMask(g.cols, g.rows, g.cellW, g.cellH, nameBox(), text);
      const { cols, mask, lit, chars, decodeStart, decodeEnd } = g;
      const touched: number[] = [];
      let c0 = Infinity;
      let c1 = -Infinity;
      for (let i = 0; i < next.length; i++) {
        if (next[i] <= 0.02 && Math.abs(next[i] - mask[i]) < DECODE_DELTA) continue;
        touched.push(i);
        const c = i % cols;
        if (c < c0) c0 = c;
        if (c > c1) c1 = c;
      }
      g.prevMask = mask;
      g.mask = next;
      g.nameCells = nameCellsOf(next);
      const span = Math.max(1, c1 - c0);
      for (const i of touched) {
        const start = now + (((i % cols) - c0) / span) * SWEEP + Math.random() * JITTER;
        decodeStart[i] = start;
        decodeEnd[i] = start + SCRAMBLE * (0.6 + Math.random() * 0.8);
        // Spray: wake a few noise cells around the edit so it reads as a burst.
        if (Math.random() < SPRAY) {
          const j = i + ((Math.random() * 7) | 0) - 3 + (((Math.random() * 5) | 0) - 2) * cols;
          if (j >= 0 && j < lit.length && next[j] <= 0.02 && !decodeEnd[j]) {
            lit[j] = Math.max(lit[j], 0.5 + Math.random() * 0.5);
            chars[j] = pickDecode();
          }
        }
      }
    };

    resize();

    /** The next position to paint, handed over by the pointer listener. */
    let queued: { x: number; y: number } | null = null;
    /** Where the current stroke left off, and when. */
    let strokeX = 0;
    let strokeY = 0;
    let strokeAt = -Infinity;
    /** Remembered pointer speed in px/s, driving how hard the glyphs churn. */
    let speed = 0;

    /** Cells currently flickering, and the fractional debt owed to each spawner. */
    const sparks: { i: number; life: number; peak: number; span: number; word: boolean }[] = [];
    let sparkDebt = 0;
    let nameSparkDebt = 0;

    const onPointerMove = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      // Outside the field, nothing appears at all.
      if (x < 0 || y < 0 || x > r.width || y > r.height) return;
      queued = { x, y };
    };

    if (!staticOnly && !noMouse) {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      window.addEventListener("pointerdown", onPointerMove, { passive: true });
    }

    // One set of alpha buckets per colour: letters, noise, mid-decode.
    const wordBuckets: number[][] = Array.from({ length: LEVELS }, () => []);
    const noiseBuckets: number[][] = Array.from({ length: LEVELS }, () => []);
    const redBuckets: number[][] = Array.from({ length: LEVELS }, () => []);

    /** Wipe a soft circle of light into the grid. */
    const torch = (g: Grid, cx: number, cy: number, radius: number) => {
      const c0 = Math.max(0, Math.floor((cx - radius) / g.cellW));
      const c1 = Math.min(g.cols - 1, Math.ceil((cx + radius) / g.cellW));
      const r0 = Math.max(0, Math.floor((cy - radius) / g.cellH));
      const r1 = Math.min(g.rows - 1, Math.ceil((cy + radius) / g.cellH));
      for (let r = r0; r <= r1; r++) {
        const dy = (r + 0.5) * g.cellH - cy;
        for (let c = c0; c <= c1; c++) {
          const dx = (c + 0.5) * g.cellW - cx;
          const d = Math.hypot(dx, dy) / radius;
          if (d >= 1) continue;
          const v = smooth((1 - d) / TORCH_EDGE);
          const i = r * g.cols + c;
          if (v > g.lit[i]) g.lit[i] = v;
        }
      }
    };

    /** Re-roll glyphs around the pointer, hardest at its centre. */
    const churn = (g: Grid, cx: number, cy: number, radius: number, rate: number) => {
      const c0 = Math.max(0, Math.floor((cx - radius) / g.cellW));
      const c1 = Math.min(g.cols - 1, Math.ceil((cx + radius) / g.cellW));
      const r0 = Math.max(0, Math.floor((cy - radius) / g.cellH));
      const r1 = Math.min(g.rows - 1, Math.ceil((cy + radius) / g.cellH));
      for (let r = r0; r <= r1; r++) {
        const dy = (r + 0.5) * g.cellH - cy;
        for (let c = c0; c <= c1; c++) {
          const dx = (c + 0.5) * g.cellW - cx;
          const d = Math.hypot(dx, dy) / radius;
          if (d >= 1) continue;
          if (Math.random() < rate * (1 - d)) g.chars[r * g.cols + c] = pickGlyph();
        }
      }
    };

    const render = (dt: number, t: number) => {
      const g = grid;
      if (!g) return;
      const { cols, cellW, cellH, lit, mask, prevMask, chars, decodeStart, decodeEnd } = g;
      /** Coverage a cell shows right now: the old word until the front reaches it. */
      const shown = (i: number) => (decodeEnd[i] && t < decodeStart[i] ? prevMask[i] : mask[i]);

      // Decodes: scramble while in flight, then settle. Arrivals flash fully lit
      // (or straight to coverage in the still frame, which has no fade to draw it
      // down); departures drop to noise that drains at the grey rate.
      let decoding = false;
      for (let i = 0; i < decodeEnd.length; i++) {
        if (!decodeEnd[i]) continue;
        if (t >= decodeEnd[i]) {
          decodeStart[i] = decodeEnd[i] = 0;
          chars[i] = pickGlyph();
          const m = mask[i];
          lit[i] = m > 0.02 ? 1 : 0.6;
          continue;
        }
        decoding = true;
        if (t >= decodeStart[i] && Math.random() < 0.6) chars[i] = pickDecode();
      }

      // Fade, and the slow background churn. The two fade rates are blended per
      // cell by mask coverage, so the name drains slowly while everything around
      // it goes quickly.
      const keepGrey = Math.exp(-FADE_GREY * dt);
      const keepName = Math.exp(-FADE_NAME * dt);
      for (let i = 0; i < lit.length; i++) {
        const v = lit[i];
        if (v === 0 || (decodeEnd[i] && t >= decodeStart[i])) continue;
        const next = v * (keepGrey + (keepName - keepGrey) * shown(i));
        lit[i] = next < 0.002 ? 0 : next;
        if (next > 0.05 && Math.random() < CHURN_IDLE) chars[i] = pickGlyph();
      }

      if (queued) {
        const { x, y } = queued;
        queued = null;
        const continuing = t - strokeAt < STROKE_GAP;
        const dist = continuing ? Math.hypot(x - strokeX, y - strokeY) : 0;
        speed = continuing ? dist / Math.max(1e-3, t - strokeAt) : 0;
        if (dist > cellW) {
          // Drag the brush along the segment so a fast flick paints a stroke
          // rather than a dotted line. The step follows the brush radius, not
          // the cell size — the brush is soft and far wider than a cell, so
          // stepping per cell would just re-walk the same cells many times.
          const steps = Math.min(24, Math.ceil(dist / (TORCH_RADIUS * 0.35)));
          for (let k = 1; k <= steps; k++) {
            const f = k / steps;
            torch(g, strokeX + (x - strokeX) * f, strokeY + (y - strokeY) * f, TORCH_RADIUS);
          }
        } else {
          torch(g, x, y, TORCH_RADIUS);
        }
        strokeX = x;
        strokeY = y;
        strokeAt = t;
        churn(g, x, y, CHURN_RADIUS, CHURN_MOVING * Math.min(1, speed / CHURN_SPEED_REF));
      } else {
        speed *= Math.exp(-SPEED_DECAY * dt);
      }

      sparkDebt += SPARK_RATE * dt;
      while (sparkDebt >= 1) {
        sparkDebt -= 1;
        const i = (Math.random() * chars.length) | 0;
        if (decodeEnd[i]) continue;
        chars[i] = pickGlyph();
        sparks.push({ i, life: 1, peak: SPARK_PEAK, span: SPARK_LIFE, word: false });
      }

      nameSparkDebt += NAME_SPARK_RATE * dt;
      while (nameSparkDebt >= 1) {
        // Before the fonts land the mask is empty; drop the debt rather than
        // banking it, or the name detonates in one frame once it is cut.
        if (!g.nameCells.length) {
          nameSparkDebt = 0;
          break;
        }
        nameSparkDebt -= 1;
        const i = g.nameCells[(Math.random() * g.nameCells.length) | 0];
        if (decodeEnd[i]) continue;
        chars[i] = pickGlyph();
        sparks.push({
          i,
          life: 1,
          peak: NAME_SPARK_PEAK * mask[i],
          span: NAME_SPARK_LIFE,
          word: true,
        });
      }

      for (let k = sparks.length - 1; k >= 0; k--) {
        sparks[k].life -= dt / sparks[k].span;
        if (sparks[k].life <= 0) sparks.splice(k, 1);
      }

      ctx.clearRect(0, 0, width, height);
      for (const b of wordBuckets) b.length = 0;
      for (const b of noiseBuckets) b.length = 0;
      for (const b of redBuckets) b.length = 0;
      for (let i = 0; i < lit.length; i++) {
        if (decoding && decodeEnd[i] && t >= decodeStart[i]) {
          redBuckets[(LEVELS * (0.55 + Math.random() * 0.45) - 1e-6) | 0].push(i);
          continue;
        }
        const m = decoding ? shown(i) : mask[i];
        const v = lit[i] * (GREY + (WHITE - GREY) * m);
        if (v < MIN_ALPHA) continue;
        // Brightness still blends by coverage; the colour picks a side.
        (m >= 0.5 ? wordBuckets : noiseBuckets)[Math.min(LEVELS - 1, (v * LEVELS) | 0)].push(i);
      }
      const half = cellH / 2;
      const paint = (b: number[][], colors: string[]) => {
        for (let lv = 0; lv < LEVELS; lv++) {
          const bucket = b[lv];
          if (!bucket.length) continue;
          ctx.fillStyle = colors[lv];
          for (const i of bucket) {
            const c = i % cols;
            const r = (i - c) / cols;
            ctx.fillText(chars[i], c * cellW, r * cellH + half);
          }
        }
      };
      paint(noiseBuckets, NOISE_COLORS);
      paint(wordBuckets, WORD_COLORS);
      paint(redBuckets, DECODE_COLORS);

      // Flickers draw last, in their own pass, rising and falling over their
      // life. One landing on an already-drawn cell just composites a shade
      // brighter, which at a handful of cells out of tens of thousands is not
      // worth a lookup to avoid.
      for (const spark of sparks) {
        if (decodeEnd[spark.i] && t >= decodeStart[spark.i]) continue;
        const v = spark.peak * Math.sin((1 - spark.life) * Math.PI);
        if (v < MIN_ALPHA) continue;
        ctx.fillStyle = (spark.word ? WORD_COLORS : NOISE_COLORS)[
          Math.min(LEVELS - 1, (v * LEVELS) | 0)
        ];
        const c = spark.i % cols;
        const r = (spark.i - c) / cols;
        ctx.fillText(chars[spark.i], c * cellW, r * cellH + half);
      }
    };

    /**
     * One frame, name already up, for the cases with no mouse to move. The
     * background is a scatter rather than an even wash: a solid field of
     * characters reads as a wall and swallows the name when nothing moves.
     */
    const still = () => {
      const g = grid;
      if (!g) return;
      // Keep the scatter around the title. Spread over the whole field it ends
      // up sitting behind the tagline and buttons, which on a narrow viewport
      // are only a few rows down.
      const box = nameBox();
      // Room above the band, none below it: the tagline sits only a few pixels
      // under the title, with nothing to spare on a narrow viewport.
      const rTop = Math.floor((box.y - box.h * 0.15) / g.cellH);
      const rBot = Math.ceil((box.y + box.h) / g.cellH);
      for (let r = 0; r < g.rows; r++) {
        const near = r >= rTop && r <= rBot;
        for (let c = 0; c < g.cols; c++) {
          const i = r * g.cols + c;
          const m = g.mask[i];
          if (m > 0.02) g.lit[i] = m;
          else g.lit[i] = near && Math.random() < STILL_SCATTER ? 0.55 : 0;
        }
      }
      render(0, clock());
    };

    let raf = 0;
    let last = performance.now();
    let onScreen = true;

    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      render(dt, (now - t0) / 1000);
      if (onScreen && !document.hidden) raf = requestAnimationFrame(frame);
    };
    const play = () => {
      if (raf || staticOnly || !onScreen || document.hidden) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    const pause = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        onScreen = entry.isIntersecting;
        if (onScreen) play();
        else pause();
      },
      { rootMargin: "120px" }
    );
    io.observe(host);

    /** The word after `word`: the intro in order, then the loop (`config.loop`). */
    const pickNext = (): Word => {
      if (introAt < INTRO.length - 1) return INTRO[++introAt];
      introAt = INTRO.length;
      // With `nameBetween`: after the intro or a topic, back to the name.
      if (config.loop.nameBetween && word !== NAME) return NAME;
      if (config.loop.order === "ordered") {
        topicAt = (topicAt + 1) % TOPICS.length;
        return (lastTopic = TOPICS[topicAt]);
      }
      const pool = TOPICS.length > 1 ? TOPICS.filter((w) => w !== lastTopic) : TOPICS;
      return (lastTopic = pool[(Math.random() * pool.length) | 0]);
    };

    // Step through the words on a timer rather than the render clock. Off screen or in a background tab the word just
    // waits: there is no point decoding into a page nobody is looking at.
    /** Worst case for a decode to finish, so `hold` counts from a settled word. */
    const DECODE_TIME = SWEEP + JITTER + SCRAMBLE * 1.4;
    let wordTimer = 0;
    const scheduleWord = (decoding: boolean) => {
      const wait = word.hold + (decoding ? DECODE_TIME : 0);
      wordTimer = window.setTimeout(nextWord, wait * 1000);
    };
    const nextWord = () => {
      const g = grid;
      if (!g || !onScreen || document.hidden || reduced) {
        scheduleWord(false);
        return;
      }
      word = pickNext();
      decodeTo(word.text, clock());
      scheduleWord(true);
    };
    scheduleWord(false);

    const onVisibility = () => (document.hidden ? pause() : play());
    document.addEventListener("visibilitychange", onVisibility);

    // Watch the title box too: the mask is fitted to it, so a reflow that moves
    // it has to re-cut the mask even when the field itself hasn't changed size.
    const ro = new ResizeObserver(() => {
      resize();
      if (staticOnly) still();
    });
    ro.observe(host);
    if (targetRef?.current) ro.observe(targetRef.current);

    if (staticOnly) still();
    else play();

    return () => {
      pause();
      window.clearTimeout(wordTimer);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerMove);
    };
  }, [fontsReady, targetRef, config]);

  return (
    <div ref={hostRef} className={className} aria-hidden>
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
