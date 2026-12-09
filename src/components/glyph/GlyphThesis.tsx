"use client";

import * as React from "react";
import { motion, useInView } from "motion/react";
import type { Product } from "../site/types";
import { productExternalHref } from "@/lib/site";
import { ScrambleText } from "./ScrambleText";
import { Corners, GlyphButton, Spinner } from "./ui";
import {
  DISPLAY,
  fitCanvas,
  pad,
  prefersReducedMotion,
  randomDecode,
  rgba,
  useDecodeColor,
} from "./core";
import type { OpenDetail } from "./GlyphSection";

/** Resting and fanned poses for the papers behind the title page, back to front. */
const POSES = [
  { rest: "-rotate-[6deg] -translate-x-3", fan: "group-hover:-rotate-[14deg] group-hover:-translate-x-[3.25rem]" },
  { rest: "rotate-[5deg] translate-x-3", fan: "group-hover:rotate-[12deg] group-hover:translate-x-[3.25rem]" },
  { rest: "-rotate-[2deg] -translate-x-1", fan: "group-hover:-rotate-[5deg] group-hover:-translate-x-6" },
];

const BAR_CELLS = 28;

/** Share of the way from the first year in `year` to the end of the last, 0–1. */
function progressOf(year: string | undefined): number | null {
  const ys = (year?.match(/\d{4}/g) ?? []).map(Number);
  if (ys.length < 2) return null;
  const start = new Date(ys[0], 0, 1).getTime();
  const end = new Date(ys[ys.length - 1], 11, 31).getTime();
  return Math.max(0, Math.min(1, (Date.now() - start) / (end - start)));
}

/**
 * A build bar drawn in blocks that fills, cell by cell, the first time it
 * scrolls into view. Computed on the client only (it depends on today).
 */
function BuildBar({ year, done }: { year?: string; done: boolean }) {
  const ref = React.useRef<HTMLDivElement | null>(null);
  const inView = useInView(ref, { once: true, margin: "-10%" });
  const [shown, setShown] = React.useState(0);

  React.useEffect(() => {
    if (!inView) return;
    const target = done ? 1 : progressOf(year);
    if (target == null) return;
    if (prefersReducedMotion()) {
      setShown(target);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const DUR = 1.4;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / 1000 / DUR);
      const e = 1 - Math.pow(1 - p, 3);
      setShown(target * e);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, year, done]);

  const filled = Math.floor(shown * BAR_CELLS);
  const bar =
    "█".repeat(filled) +
    (filled < BAR_CELLS && shown > 0 ? "▓" : "") +
    "░".repeat(Math.max(0, BAR_CELLS - filled - (filled < BAR_CELLS && shown > 0 ? 1 : 0)));

  return (
    <div
      ref={ref}
      className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11.5px] text-white/45"
    >
      <span className="w-12 shrink-0 text-white/30">build</span>
      <span aria-hidden className="whitespace-pre tracking-[-0.04em] text-white/85">
        [{bar}]
      </span>
      <span className="tabular-nums text-white">{Math.round(shown * 100)}%</span>
      {year ? <span className="text-white/35">{year.replace(/\s*[—–-]\s*/, " → ")}</span> : null}
    </div>
  );
}

/**
 * A band of decode characters that sweeps down a picture, like a scanner
 * reading the page. `run()` it on hover.
 */
function useScan(
  hostRef: React.RefObject<HTMLElement | null>,
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
) {
  const decode = useDecodeColor();
  const raf = React.useRef(0);
  React.useEffect(() => () => cancelAnimationFrame(raf.current), []);
  return React.useCallback(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas || prefersReducedMotion()) return;
    cancelAnimationFrame(raf.current);
    const c = fitCanvas(host, canvas, 10);
    if (!c) return;
    const { ctx, cols, rows, cellW, cellH, width, height } = c;
    const DUR = 0.95;
    const BAND = 6; // rows of trail behind the scan line
    const t0 = performance.now();
    const frame = (now: number) => {
      const p = (now - t0) / 1000 / DUR;
      ctx.clearRect(0, 0, width, height);
      const head = p * (rows + BAND) - 1;
      for (let r = Math.max(0, Math.floor(head - BAND)); r <= Math.min(rows - 1, Math.floor(head)); r++) {
        const a = 1 - (head - r) / BAND;
        if (a <= 0) continue;
        ctx.fillStyle = rgba(decode, a * 0.95);
        for (let k = 0; k < cols; k++) {
          if (Math.random() > 0.1 + 0.6 * a) continue;
          ctx.fillText(randomDecode(), k * cellW, r * cellH + cellH / 2);
        }
      }
      if (head >= 0 && head < rows) {
        ctx.fillStyle = rgba(decode, 0.95);
        ctx.fillRect(0, (head + 1) * cellH, width, 1.5);
      }
      if (p < 1) raf.current = requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, width, height);
    };
    raf.current = requestAnimationFrame(frame);
  }, [hostRef, canvasRef, decode]);
}

function Sheet({
  src,
  label,
  className = "",
  children,
}: {
  src: string;
  label?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={`absolute inset-0 transition-transform duration-500 ease-[cubic-bezier(0.2,0.8,0.2,1)] ${className}`}
    >
      {label ? (
        <span className="absolute -top-5 left-0 font-mono text-[9.5px] uppercase tracking-[0.14em] text-white/0 transition-colors duration-300 group-hover:text-white/60">
          {label}
        </span>
      ) : null}
      <div className="absolute inset-0 overflow-hidden border border-white/25 bg-white shadow-[0_18px_40px_rgba(0,0,0,0.6)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-top"
        />
        {children}
      </div>
    </div>
  );
}

/**
 * The PhD thesis, under the research row: a wide panel drawn like a build in
 * a terminal. On the left the volume itself, its title page on top of the
 * papers it is built on, which fan out on hover while a scan line of decode
 * characters reads down the page. On the right the title, a build bar that
 * fills from the years it spans, and `tree --built-on` listing those papers,
 * each of which opens its own detail.
 *
 * It is a regular research product (`"thesis": true`, `chapters: [slug…]`
 * in products.json), so the whole panel opens the same detail view.
 */
export function GlyphThesis({
  product,
  chapters,
  onOpen,
}: {
  product: Product;
  chapters: Product[];
  onOpen: OpenDetail;
}) {
  const accent = product.accent || "#ffffff";
  const venue = product.meta?.venue;
  const year = product.meta?.year;
  const inProgress = !venue || /progress|ongoing|writing/i.test(venue);
  const institution = product.institutions?.[0]?.name;
  const ext = productExternalHref(product);
  const sheets = chapters.slice(0, POSES.length).reverse();

  const coverRef = React.useRef<HTMLDivElement | null>(null);
  const scanRef = React.useRef<HTMLCanvasElement | null>(null);
  const scan = useScan(coverRef, scanRef);

  const openSelf = (e: React.MouseEvent) =>
    onOpen(product, { x: e.clientX, y: e.clientY });

  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-10%" }}
      transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
      id={product.slug || undefined}
      data-scramble-host
      onPointerEnter={scan}
      className="group relative mt-10 scroll-mt-20"
    >
      <Corners />
      <div className="border border-white/12 bg-black transition-colors duration-300 group-hover:border-white/45">
        {/* Title bar */}
        <div className="flex h-7 items-center justify-between gap-3 border-b border-white/10 px-2.5 font-mono text-[10.5px] text-white/40">
          <span className="flex min-w-0 items-center gap-2">
            <span aria-hidden style={{ color: accent }}>
              ■
            </span>
            <span className="text-white/60">00</span>
            <span className="truncate">{product.slug}.pdf</span>
          </span>
          <span className="flex shrink-0 items-center gap-2">
            {inProgress ? (
              <>
                <Spinner className="text-white/70" />
                <span>compiling</span>
              </>
            ) : (
              <>
                <span aria-hidden className="text-white/70">
                  ✓
                </span>
                <span>{venue}</span>
              </>
            )}
          </span>
        </div>

        <div className="grid md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
          {/* The volume */}
          <div
            className="relative flex h-56 items-center justify-center overflow-hidden border-b border-white/10 md:h-auto md:min-h-[16rem] md:border-b-0 md:border-r"
            style={{
              backgroundImage:
                "radial-gradient(rgba(255,255,255,0.13) 1px, transparent 1px)",
              backgroundSize: "12px 12px",
            }}
          >
            <span className="absolute left-2.5 top-2 font-mono text-[9.5px] uppercase tracking-[0.18em] text-white/30">
              fig.00 / volume
            </span>
            <span className="absolute bottom-2 right-2.5 font-mono text-[9.5px] uppercase tracking-[0.18em] text-white/30">
              {pad(chapters.length + 1)} sheets
            </span>
            <div className="relative aspect-[4/5] w-28 sm:w-32 md:w-[8.5rem]">
              {sheets.map((c, i) => {
                const pose = POSES[POSES.length - sheets.length + i];
                const n = chapters.indexOf(c) + 1;
                return (
                  <Sheet
                    key={c.slug ?? c.title}
                    src={c.thumbnail}
                    label={`ch.${pad(n)}`}
                    className={`${pose.rest} ${pose.fan}`}
                  />
                );
              })}
              <Sheet
                src={product.thumbnail}
                className="group-hover:-translate-y-2 group-hover:scale-[1.03]"
              >
                <div ref={coverRef} className="pointer-events-none absolute inset-0">
                  <canvas ref={scanRef} aria-hidden className="absolute inset-0 h-full w-full" />
                </div>
              </Sheet>
            </div>
          </div>

          {/* The build */}
          <div className="flex min-w-0 flex-col gap-3.5 p-4 sm:p-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-white/45">
              <span className="text-white/25">{"// "}</span>
              {product.subtitle ?? "PhD thesis"}
              {institution ? <span className="text-white/30"> · {institution}</span> : null}
            </p>

            <h3
              className="max-w-3xl text-[clamp(24px,2.6vw,36px)] uppercase leading-[0.95] tracking-[0.01em] text-white"
              style={{ fontFamily: DISPLAY }}
            >
              {product.title}
            </h3>

            <BuildBar year={year} done={!inProgress} />

            {chapters.length ? (
              <div className="font-mono text-[12px]">
                <p className="text-white/35">
                  <span className="text-white/60">$</span> tree --built-on {product.slug}
                </p>
                <ul className="mt-1">
                  {chapters.map((c, i) => {
                    const last = i === chapters.length - 1;
                    const a = c.accent || "#ffffff";
                    return (
                      <li key={c.slug ?? c.title}>
                        <button
                          type="button"
                          onClick={(e) => onOpen(c, { x: e.clientX, y: e.clientY })}
                          className="group/row relative z-20 flex w-full items-baseline gap-2.5 py-0.5 pr-2 text-left text-white/75 transition-colors hover:bg-white hover:text-black"
                        >
                          <span aria-hidden className="shrink-0 text-white/25 group-hover/row:text-black/40">
                            {last ? "└──" : "├──"}
                          </span>
                          <span aria-hidden className="shrink-0" style={{ color: a }}>
                            ■
                          </span>
                          <span className="shrink-0 text-white/40 group-hover/row:text-black/50">
                            ch.{pad(i + 1)}
                          </span>
                          <ScrambleText text={c.slug ?? c.title.toLowerCase()} className="min-w-0 truncate" />
                          <span
                            aria-hidden
                            className="hidden min-w-4 flex-1 overflow-hidden whitespace-nowrap text-white/15 group-hover/row:text-black/30 sm:block"
                          >
                            {"·".repeat(200)}
                          </span>
                          <span className="ml-auto hidden shrink-0 text-white/45 group-hover/row:text-black/70 sm:inline sm:ml-0">
                            {c.meta?.venue && c.meta?.year && c.meta.venue.includes(c.meta.year)
                              ? c.meta.venue
                              : [c.meta?.venue, c.meta?.year].filter(Boolean).join(" ")}
                          </span>
                          <span aria-hidden className="shrink-0">
                            +
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}

            <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-white/10 pt-3.5">
              <div className="relative z-20 flex gap-2">
                <GlyphButton label="Open" icon="BookOpen" primary onClick={openSelf} />
                {ext ? <GlyphButton label="PDF" href={ext} /> : null}
              </div>
              <p className="flex min-w-0 flex-1 items-center gap-x-2.5 overflow-hidden whitespace-nowrap font-mono text-[10.5px] text-white/35 [mask-image:linear-gradient(90deg,#000_85%,transparent)]">
                {(product.tech ?? []).map((t) => (
                  <span key={t} className="shrink-0">
                    #{t.toLowerCase().replace(/\s+/g, "-")}
                  </span>
                ))}
              </p>
            </div>
          </div>
        </div>
      </div>

      <button
        type="button"
        aria-label={`Open ${product.title}`}
        onClick={openSelf}
        className="absolute inset-0 z-10 focus:outline-none focus-visible:outline-1 focus-visible:outline-white"
      />
    </motion.article>
  );
}
