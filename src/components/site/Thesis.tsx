"use client";

import * as React from "react";
import NextImage from "next/image";
import Link from "next/link";
import { motion } from "motion/react";
import { ProductActions } from "./ProductCard";
import type { Product } from "./types";
import { productPath } from "@/lib/site";
import { shouldBypassImageOptimization } from "@/lib/utils";

const body = { fontFamily: "var(--font-body)" } as const;

/** Resting and hover poses for the sheets behind the cover, back to front. */
const SHEET_POSES = [
  { rest: "-rotate-[7deg] -translate-x-4", hover: "group-hover:-rotate-[13deg] group-hover:-translate-x-12" },
  { rest: "rotate-[6deg] translate-x-4", hover: "group-hover:rotate-[12deg] group-hover:translate-x-12" },
  { rest: "-rotate-[2deg] -translate-x-1", hover: "group-hover:-rotate-[4deg] group-hover:-translate-x-5" },
];

function Sheet({
  src,
  className,
  priority,
}: {
  src: string;
  className?: string;
  priority?: boolean;
}) {
  return (
    <div
      className={`absolute inset-0 overflow-hidden rounded-[6px] bg-white shadow-[0_18px_40px_rgba(0,0,0,0.55)] ring-1 ring-black/10 transition-transform duration-500 ease-out ${className ?? ""}`}
    >
      <NextImage
        src={src}
        alt=""
        fill
        sizes="220px"
        priority={priority}
        className="object-cover object-top"
        unoptimized={shouldBypassImageOptimization(src)}
      />
    </div>
  );
}

/**
 * The PhD thesis as a wide research card under the carousel. It reads like
 * the paper cards (white first page, display title, venue pill, ↗ / +), and
 * what makes it special is the stack: the papers it is built on sit behind
 * its title page like bound sheets and fan out on hover.
 *
 * It is a regular research product (`"thesis": true` in products.json), so it
 * opens the same detail panel and has its own /research/<slug> page.
 * `chapters` lists the slugs of the papers drawn in the stack and linked as
 * "Built on".
 */
/**
 * Width of the first three research cards plus their gaps, so the thesis lines
 * up with them exactly at any viewport. Capped so the card never runs past the
 * viewport (it keeps the page's side padding on the right).
 */
function useThreeCardWidth(ref: React.RefObject<HTMLElement | null>) {
  const [width, setWidth] = React.useState<number | null>(null);
  React.useLayoutEffect(() => {
    const row = document.querySelector<HTMLElement>("#research .snap-row > div");
    const el = ref.current;
    if (!row || !el) return;
    const measure = () => {
      const cards = Array.from(row.children) as HTMLElement[];
      if (!cards.length) return setWidth(null);
      const first = cards[0];
      const last = cards[Math.min(2, cards.length - 1)];
      const span = last.offsetLeft + last.offsetWidth - first.offsetLeft;
      // Never past the viewport: keep the page's side padding on the right.
      const parent = el.parentElement;
      const pad = parent ? parseFloat(getComputedStyle(parent).paddingLeft) || 0 : 0;
      const left = parent ? parent.getBoundingClientRect().left + pad : 0;
      const cap = document.documentElement.clientWidth - left - pad;
      setWidth(Math.round(Math.min(span, cap)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(row);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [ref]);
  return width;
}

export function ThesisBlock({
  product,
  chapters,
  onOpenDetail,
}: {
  product: Product;
  chapters: Product[];
  onOpenDetail: (p: Product) => void;
}) {
  const accent = product.accent || "#ffffff";
  const status = product.meta?.venue;
  const year = product.meta?.year;
  const internalHref = productPath(product);
  const sheets = chapters.slice(0, SHEET_POSES.length).reverse();
  const cardRef = React.useRef<HTMLElement | null>(null);
  const width = useThreeCardWidth(cardRef);

  return (
    <section
      aria-label={product.subtitle ?? "PhD thesis"}
      className="relative -mt-4 pb-12 sm:-mt-6 sm:pb-16 md:-mt-8 md:pb-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <motion.article
          ref={cardRef}
          id={product.slug || undefined}
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-10%" }}
          transition={{ duration: 0.5 }}
          className="group relative scroll-mt-24 overflow-hidden rounded-3xl border border-white/10 bg-black [clip-path:inset(0_round_var(--radius-3xl))]"
          style={
            {
              ["--accent" as string]: accent,
              width: width ?? undefined,
              maxWidth: width ? "none" : undefined,
            } as React.CSSProperties
          }
        >
          {internalHref ? (
            <Link href={internalHref} className="sr-only">
              {product.title}
            </Link>
          ) : null}

          {/* The whole card opens the detail panel */}
          <button
            type="button"
            onClick={() => onOpenDetail(product)}
            aria-label={`Open details for ${product.title}`}
            className="absolute inset-0 z-0 rounded-3xl focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
          />

          <div className="pointer-events-none relative grid md:grid-cols-[minmax(0,22rem)_1fr]">
            {/* The volume: title page over the papers it collects */}
            <div className="relative flex h-64 items-center justify-center overflow-hidden border-b border-white/10 bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.09),transparent_70%)] sm:h-72 md:h-auto md:min-h-[19rem] md:border-b-0 md:border-r">
              <div className="relative aspect-[4/5] w-36 sm:w-40 md:w-44">
                {sheets.map((c, i) => {
                  const pose = SHEET_POSES[SHEET_POSES.length - sheets.length + i];
                  return (
                    <Sheet
                      key={c.slug ?? c.title}
                      src={c.thumbnail}
                      className={`opacity-90 ${pose.rest} ${pose.hover}`}
                    />
                  );
                })}
                <Sheet
                  src={product.thumbnail}
                  priority
                  className="group-hover:-translate-y-1.5 group-hover:scale-[1.03]"
                />
              </div>
            </div>

            {/* Text, laid out like a paper card's caption */}
            <div className="flex flex-col justify-center gap-4 p-6 sm:p-8">
              <div className="flex items-start justify-between gap-4">
                <div
                  className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-2 text-[11px] uppercase tracking-[0.22em] text-white/50"
                  style={body}
                >
                  <span className="text-white/85">{product.subtitle ?? "PhD Thesis"}</span>
                  {year ? (
                    <>
                      <span aria-hidden className="text-white/25">·</span>
                      <span>{year}</span>
                    </>
                  ) : null}
                </div>
                <div className="pointer-events-auto relative shrink-0">
                  <ProductActions product={product} variant="research" onOpenDetail={onOpenDetail} />
                </div>
              </div>

              <h3 className="max-w-3xl text-3xl uppercase leading-[0.98] tracking-[0.03em] text-white sm:text-4xl">
                {product.title}
              </h3>

              <div className="flex flex-wrap gap-1.5">
                {status ? (
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-white"
                    style={{ ...body, borderColor: `${accent}99`, background: `${accent}26` }}
                  >
                    <span
                      aria-hidden
                      className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full"
                      style={{ background: accent, boxShadow: `0 0 8px ${accent}` }}
                    />
                    {status}
                  </span>
                ) : null}
                {(product.tech ?? []).map((t) => (
                  <span
                    key={t}
                    className="rounded-full border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[10px] uppercase tracking-[0.14em] text-white/80"
                    style={body}
                  >
                    {t}
                  </span>
                ))}
              </div>

              {chapters.length ? (
                <div
                  className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-4"
                  style={body}
                >
                  <span className="mr-1 text-[10px] uppercase tracking-[0.22em] text-white/40">
                    Built on
                  </span>
                  {chapters.map((c) => {
                    const a = c.accent || "#ffffff";
                    return (
                      <button
                        key={c.slug ?? c.title}
                        type="button"
                        onClick={() => onOpenDetail(c)}
                        className="pointer-events-auto relative inline-flex items-center gap-1.5 rounded-full border bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/85 transition-colors hover:bg-white/[0.1] hover:text-white"
                        style={{ borderColor: `${a}55` }}
                      >
                        <span
                          aria-hidden
                          className="h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ background: a, boxShadow: `0 0 8px ${a}` }}
                        />
                        {c.title}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </div>
        </motion.article>
      </div>
    </section>
  );
}
