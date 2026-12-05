"use client";

import * as React from "react";
import type { Product, SectionId } from "../site/types";
import { productExternalHref } from "@/lib/site";
import { motion } from "motion/react";
import { Picture } from "./Picture";
import { bindRowWheel } from "../site/scroll-utils";
import { ScrambleText } from "./ScrambleText";
import { Corners, Rule, HScrollbar } from "./ui";
import { pad, DISPLAY } from "./core";

export type OpenDetail = (
  p: Product,
  origin?: { x: number; y: number },
) => void;

type Look = {
  aspect: string;
  fit: "cover" | "contain";
  top?: boolean;
  pad?: boolean;
};

/** How each section frames its pictures (the original site's layouts). */
const LOOKS: Record<Exclude<SectionId, "resources">, Look> = {
  research: { aspect: "aspect-[4/5]", fit: "cover", top: true },
  workshop: { aspect: "aspect-[16/9]", fit: "cover" },
  designs: { aspect: "", fit: "contain", pad: true },
};

export function GlyphCard({
  product,
  index,
  section,
  onOpen,
}: {
  product: Product;
  index: number;
  section: Exclude<SectionId, "resources">;
  onOpen: OpenDetail;
}) {
  const look = LOOKS[section];
  const fill = section === "designs";
  const ext = productExternalHref(product);
  const linkOnly = product.linkOnly && ext;
  const accent = product.accent || "#ffffff";

  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-10%" }}
      transition={{
        duration: 0.5,
        delay: Math.min(index * 0.04, 0.3),
        ease: [0.2, 0.8, 0.2, 1],
      }}
      id={product.slug || undefined}
      data-scramble-host
      className="group relative h-full min-w-0 scroll-mt-20"
    >
      <Corners />
      <div className="flex h-full flex-col border border-white/12 bg-black transition-colors duration-300 group-hover:border-white/45">
        <div className="flex h-7 items-center justify-between gap-3 border-b border-white/10 px-2.5 font-mono text-[10.5px] text-white/40">
          <span className="flex min-w-0 items-center gap-2">
            <span aria-hidden style={{ color: accent }}>
              ■
            </span>
            <span className="text-white/60">{pad(index + 1)}</span>
            <span className="truncate">{product.slug}</span>
          </span>
          <span className="shrink-0 truncate text-right">
            {product.meta?.year ?? ""}
          </span>
        </div>

        <Picture
          src={product.thumbnail}
          alt={product.title}
          fit={look.fit}
          top={look.top}
          pad={look.pad}
          className={`w-full ${fill ? "min-h-0 flex-1" : `${look.aspect} shrink-0`}`}
        />

        <div className="flex shrink-0 flex-col border-t border-white/10 p-3">
          <h3 className="flex items-baseline gap-2 font-mono text-[14.5px] uppercase tracking-[0.06em] text-white">
            <span
              aria-hidden
              className="text-white/30 transition-colors group-hover:text-white"
            >
              ❯
            </span>
            <ScrambleText text={product.title} className="min-w-0 truncate" />
          </h3>
          {/* Always two lines tall, so every card in a row has the same length. */}
          <p className="mt-1.5 line-clamp-2 min-h-[2lh] font-mono text-[11.5px] leading-relaxed text-white/50">
            {product.subtitle || product.description || ""}
          </p>
          {product.meta?.venue || product.tech?.length ? (
            <>
              {/* One line, always in the same order: the main tag in the product's
              accent (venue for research, else the first tech tag), then the
              other tech tags as hashtags, clipped with a fade if they run long. */}
              <div className="mt-2.5 flex h-4 items-center gap-x-2.5 overflow-hidden whitespace-nowrap font-mono text-[10.5px] text-white/35 [mask-image:linear-gradient(90deg,#000_80%,transparent)]">
                {(() => {
                  const tech = product.tech ?? [];
                  const venue =
                    section === "research" ? product.meta?.venue : undefined;
                  const main = venue ?? tech[0];
                  const rest = (venue ? tech : tech.slice(1)).slice(0, 3);
                  return (
                    <>
                      {main ? (
                        <span
                          className="inline-flex shrink-0 items-center gap-1.5 uppercase tracking-[0.12em]"
                          style={{ color: accent }}
                        >
                          <span aria-hidden>■</span>
                          {main}
                        </span>
                      ) : null}
                      {rest.map((t) => (
                        <span key={t} className="shrink-0">
                          #{t.toLowerCase().replace(/\s+/g, "-")}
                        </span>
                      ))}
                    </>
                  );
                })()}
              </div>
            </>
          ) : null}
        </div>
      </div>

      {linkOnly ? (
        <a
          href={ext as string}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${product.title} (opens in a new tab)`}
          className="absolute inset-0 z-10"
        />
      ) : (
        <button
          type="button"
          aria-label={`Open ${product.title}`}
          onClick={(e) => onOpen(product, { x: e.clientX, y: e.clientY })}
          className="absolute inset-0 z-10 focus:outline-none focus-visible:outline-1 focus-visible:outline-white"
        />
      )}
    </motion.article>
  );
}

/**
 * The research row: cards side by side that scroll horizontally, snapping to
 * each card, with ← / → keys and a draggable glyph scrollbar under it.
 * A vertical wheel over it still scrolls the page.
 */
function Row({
  products,
  onOpen,
}: {
  products: Product[];
  onOpen: OpenDetail;
}) {
  const ref = React.useRef<HTMLDivElement | null>(null);
  const [edges, setEdges] = React.useState({ left: false, right: true });

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      setEdges({ left: el.scrollLeft > 4, right: el.scrollLeft < max - 4 });
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    const unbind = bindRowWheel(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
      unbind();
    };
  }, [products.length]);

  const step = (dir: -1 | 1) => {
    const el = ref.current;
    if (el)
      el.scrollBy({
        left: dir * Math.max(280, el.clientWidth * 0.8),
        behavior: "smooth",
      });
  };
  const key =
    "border border-white/25 px-2.5 py-1 font-mono text-[12px] text-white/80 transition-colors hover:bg-white hover:text-black disabled:pointer-events-none disabled:opacity-25";

  return (
    <div className="mt-8">
      <div
        ref={ref}
        className="snap-row no-scrollbar fade-x -mx-4 flex gap-4 overflow-x-auto px-4 pb-2 pt-2 sm:-mx-6 sm:gap-5 sm:px-6"
      >
        {products.map((p, i) => (
          <div
            key={p.slug ?? p.title}
            className="w-[78vw] max-w-[340px] shrink-0 snap-start sm:w-[44vw] lg:w-[calc((100%-2.5rem)/3)] lg:max-w-none"
          >
            <GlyphCard
              product={p}
              index={i}
              section="research"
              onOpen={onOpen}
            />
          </div>
        ))}
      </div>
      <div className="mt-4 flex items-center justify-between gap-4 font-mono text-[11px] text-white/35">
        <HScrollbar targetRef={ref} label="Research" />
        <span className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={() => step(-1)}
            disabled={!edges.left}
            className={key}
            aria-label="Scroll research left"
          >
            ←
          </button>
          <button
            type="button"
            onClick={() => step(1)}
            disabled={!edges.right}
            className={key}
            aria-label="Scroll research right"
          >
            →
          </button>
        </span>
      </div>
    </div>
  );
}

export function GlyphSection({
  id,
  index,
  title,
  subtitle,
  products,
  onOpen,
}: {
  id: Exclude<SectionId, "resources">;
  index: number;
  title: string;
  subtitle?: string;
  products: Product[];
  onOpen: OpenDetail;
}) {
  if (!products.length) return null;
  return (
    <section
      id={id}
      aria-label={title}
      className="relative scroll-mt-14 py-14 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Rule
          label={`${pad(index)} / ${id}`}
          right={
            <span className="text-white/40">
              {pad(products.length)} entries
            </span>
          }
        />
        <div className="mt-5 grid items-end gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] md:gap-10">
          <h2
            className="text-[clamp(40px,5.2vw,68px)] uppercase leading-[0.9] tracking-[0.01em] text-white"
            style={{ fontFamily: DISPLAY }}
          >
            {title}
          </h2>
          {subtitle ? (
            <p className="font-mono text-[12px] leading-relaxed text-white/50 md:pb-2">
              <span className="text-white/25">{"// "}</span>
              {subtitle.trim()}
            </p>
          ) : null}
        </div>
        {id === "research" ? (
          <Row products={products} onOpen={onOpen} />
        ) : id === "designs" ? (
          /* Bento: six columns on fixed-height rows, each tile sized by its
             product's `bento: { cols, rows }`, as on the original page. */
          <div className="mt-8 grid grid-flow-dense auto-rows-[260px] grid-cols-1 gap-4 sm:gap-5 md:auto-rows-[clamp(190px,19vw,250px)] md:grid-cols-6">
            {products.map((p, i) => (
              <div
                key={p.slug ?? p.title}
                className="min-h-0 min-w-0 md:[grid-column:span_var(--bento-cols)] md:[grid-row:span_var(--bento-rows)]"
                style={
                  {
                    "--bento-cols": p.bento?.cols ?? 1,
                    "--bento-rows": p.bento?.rows ?? 1,
                  } as React.CSSProperties
                }
              >
                <GlyphCard product={p} index={i} section={id} onOpen={onOpen} />
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2 [&>*]:min-w-0">
            {products.map((p, i) => (
              <GlyphCard
                key={p.slug ?? p.title}
                product={p}
                index={i}
                section={id}
                onOpen={onOpen}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/** Profiles as a dotted table of contents: name, leader dots, address. */
export function GlyphProfiles({
  products,
  index,
}: {
  products: Product[];
  index: number;
}) {
  const items = products.filter((p) => p.link && p.link !== "#");
  if (!items.length) return null;
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <Rule label={`${pad(index)} / elsewhere`} />
      <ul className="mt-5 font-mono text-[12.5px]">
        {items.map((p) => {
          const host = (p.link as string)
            .replace(/^https?:\/\/(www\.)?/, "")
            .replace(/\/$/, "");
          return (
            <li key={p.slug ?? p.title}>
              <a
                href={p.link}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-baseline gap-3 py-1.5 text-white/75 transition-colors hover:bg-white hover:text-black"
              >
                <span className="w-5 shrink-0 text-white/30 group-hover:text-black/50">
                  ❯
                </span>
                <ScrambleText
                  text={p.title.toLowerCase()}
                  className="shrink-0"
                />
                <span
                  aria-hidden
                  className="min-w-0 flex-1 overflow-hidden whitespace-nowrap text-white/15 group-hover:text-black/30"
                >
                  {"·".repeat(300)}
                </span>
                <span className="hidden max-w-[45%] truncate text-white/45 group-hover:text-black/70 sm:inline">
                  {host}
                </span>
                <span aria-hidden className="pr-2">
                  ↗
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
