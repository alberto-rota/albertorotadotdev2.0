"use client";

import * as React from "react";
import type { Product, SectionId } from "../site/types";
import { productExternalHref } from "@/lib/site";
import { GlyphTitle } from "./GlyphTitle";
import { GlyphImage } from "./GlyphImage";
import { ScrambleText } from "./ScrambleText";
import { Corners, Rule } from "./ui";
import { pad } from "./core";

export type OpenDetail = (p: Product, origin?: { x: number; y: number }) => void;

type Look = {
  grid: string;
  aspect: string;
  fit: "cover" | "contain";
  invert: boolean;
  fontSize: number;
  imgClassName?: string;
  matte?: string;
  inset?: number;
  screen?: boolean;
};

/** How each section's pictures turn into glyphs. */
const LOOKS: Record<Exclude<SectionId, "resources">, Look> = {
  // First pages of papers: white paper, so the ink becomes the glyphs.
  research: { grid: "sm:grid-cols-2 lg:grid-cols-3", aspect: "aspect-[4/5]", fit: "cover", invert: true, fontSize: 7 },
  // Screen recordings, mostly dark terminals: drawn as they are, and they play.
  workshop: { grid: "sm:grid-cols-2 lg:grid-cols-3", aspect: "aspect-[16/10]", fit: "cover", invert: false, fontSize: 7, screen: true },
  // Logos with transparent backgrounds, ink on white.
  designs: {
    grid: "sm:grid-cols-2 lg:grid-cols-4",
    aspect: "aspect-square",
    fit: "contain",
    invert: true,
    fontSize: 7,
    imgClassName: "p-6",
    matte: "auto",
    inset: 24,
  },
};

function metaLine(p: Product): string {
  const venue = p.meta?.venue;
  if (venue) return venue;
  return (p.tech ?? []).slice(0, 1).join("");
}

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
  const [hover, setHover] = React.useState(false);
  const ext = productExternalHref(product);
  const linkOnly = product.linkOnly && ext;
  const accent = product.accent || "#ffffff";

  return (
    <article
      id={product.slug || undefined}
      data-scramble-host
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      className="group relative scroll-mt-20"
    >
      <Corners />
      <div className="border border-white/12 bg-black transition-colors duration-200 group-hover:border-white/45">
        <div className="flex h-7 items-center justify-between gap-3 border-b border-white/10 px-2.5 font-mono text-[10.5px] text-white/40">
          <span className="flex min-w-0 items-center gap-2">
            <span aria-hidden style={{ color: accent }}>■</span>
            <span className="text-white/60">{pad(index + 1)}</span>
            <span className="truncate">{product.slug}</span>
          </span>
          <span className="shrink-0 truncate text-right">{product.meta?.year ?? ""}</span>
        </div>

        <GlyphImage
          src={product.thumbnail}
          alt={product.title}
          fit={look.fit}
          invert={look.invert}
          fontSize={look.fontSize}
          active={hover}
          className={`w-full ${look.aspect}`}
          imgClassName={look.imgClassName}
          matte={look.matte}
          inset={look.inset}
          screen={look.screen}
        />

        <div className="border-t border-white/10 p-3">
          <h3 className="flex items-baseline gap-2 font-mono text-[14.5px] uppercase tracking-[0.06em] text-white">
            <span aria-hidden className="text-white/30 transition-colors group-hover:text-white">❯</span>
            <ScrambleText text={product.title} className="min-w-0 truncate" />
          </h3>
          {product.subtitle || product.description ? (
            <p className="mt-1.5 line-clamp-2 font-mono text-[11.5px] leading-relaxed text-white/50">
              {product.subtitle || product.description}
            </p>
          ) : null}
          <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[10.5px] text-white/35">
            {metaLine(product) && section === "research" ? (
              <span className="text-white/70">{metaLine(product)}</span>
            ) : null}
            {(product.tech ?? []).slice(0, 3).map((t) => (
              <span key={t}>#{t.toLowerCase().replace(/\s+/g, "-")}</span>
            ))}
          </div>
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
    </article>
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
  const look = LOOKS[id];
  return (
    <section id={id} aria-label={title} className="relative scroll-mt-14 py-14 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Rule
          label={`${pad(index)} / ${id}`}
          right={<span className="text-white/40">{pad(products.length)} entries</span>}
        />
        <div className="mt-5 grid items-end gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] md:gap-10">
          <GlyphTitle text={title.toUpperCase()} />
          {subtitle ? (
            <p className="font-mono text-[12px] leading-relaxed text-white/50 md:pb-2">
              <span className="text-white/25">{"// "}</span>
              {subtitle.trim()}
            </p>
          ) : null}
        </div>
        <div className={`mt-8 grid gap-4 sm:gap-5 ${look.grid}`}>
          {products.map((p, i) => (
            <GlyphCard key={p.slug ?? p.title} product={p} index={i} section={id} onOpen={onOpen} />
          ))}
        </div>
      </div>
    </section>
  );
}

/** Profiles as a dotted table of contents: name, leader dots, address. */
export function GlyphProfiles({ products, index }: { products: Product[]; index: number }) {
  const items = products.filter((p) => p.link && p.link !== "#");
  if (!items.length) return null;
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6">
      <Rule label={`${pad(index)} / elsewhere`} />
      <ul className="mt-5 font-mono text-[12.5px]">
        {items.map((p) => {
          const host = (p.link as string).replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
          return (
            <li key={p.slug ?? p.title}>
              <a
                href={p.link}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-baseline gap-3 py-1.5 text-white/75 transition-colors hover:bg-white hover:text-black"
              >
                <span className="w-5 shrink-0 text-white/30 group-hover:text-black/50">❯</span>
                <ScrambleText text={p.title.toLowerCase()} className="shrink-0" />
                <span aria-hidden className="min-w-0 flex-1 overflow-hidden whitespace-nowrap text-white/15 group-hover:text-black/30">
                  {"·".repeat(300)}
                </span>
                <span className="hidden max-w-[45%] truncate text-white/45 group-hover:text-black/70 sm:inline">{host}</span>
                <span aria-hidden className="pr-2">↗</span>
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
