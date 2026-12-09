"use client";

import * as React from "react";
import type { DetailBlock, DetailSection, Product, ProductMedia, TerminalLine } from "../site/types";
import { getDetailComponent } from "../site/detail-components/registry";
import { getPaperLinks, getResearchSections } from "../site/paper-utils";
import { resolveCitationPath } from "../site/citation-utils";
import { InlineText } from "../site/rich-text";
import { CustomScrollbar } from "../site/CustomScrollbar";
import { productPath } from "@/lib/site";
import { motion } from "motion/react";
import { Picture } from "./Picture";
import { ScrambleText } from "./ScrambleText";
import { GlyphButton, Rule, useCopy } from "./ui";
import { pad, prefersReducedMotion, DISPLAY } from "./core";

const MAX_GLYPH_TITLE = 20;

function Paragraph({ text }: { text: string }) {
  return (
    <p className="font-mono text-[13px] leading-[1.8] text-white/72">
      <InlineText text={text} />
    </p>
  );
}

function List({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2 font-mono text-[13px] leading-[1.7] text-white/72">
      {items.map((it, i) => (
        <li key={i} className="flex gap-3">
          <span aria-hidden className="shrink-0 text-white/35">{pad(i + 1)}</span>
          <span className="min-w-0">
            <InlineText text={it} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** A table ruled with box characters' worth of hairlines, figures right-aligned. */
function Table({ block, accent }: { block: Extract<DetailBlock, { type: "table" }>; accent: string }) {
  const numeric = (v: string) => /^[\s±+\-–−.,%\d()×x]+$/.test(v) && /\d/.test(v);
  const numCol = block.columns.map((_, c) => block.rows.length > 0 && block.rows.every((r) => !r[c] || numeric(r[c])));
  return (
    <figure className="border border-white/15">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse font-mono text-[12px]">
          <thead>
            <tr className="border-b border-white/25">
              {block.columns.map((col, c) => (
                <th
                  key={c}
                  scope="col"
                  className={`whitespace-nowrap px-3 py-2 text-[10.5px] font-normal uppercase tracking-[0.14em] text-white/45 ${numCol[c] ? "text-right" : "text-left"} ${c ? "border-l border-white/10" : ""}`}
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, r) => {
              const hi = r === block.highlightRow;
              return (
                <tr key={r} className={`border-b border-white/[0.07] last:border-b-0 ${hi ? "bg-white/[0.06] text-white" : "text-white/70"}`}>
                  {block.columns.map((_, c) => (
                    <td
                      key={c}
                      className={`px-3 py-2 ${numCol[c] ? "whitespace-nowrap text-right tabular-nums" : ""} ${c === 0 ? "whitespace-nowrap" : "border-l border-white/10"}`}
                    >
                      {c === 0 && hi ? (
                        <span aria-hidden className="mr-2" style={{ color: accent }}>
                          ▶
                        </span>
                      ) : null}
                      {row[c] ?? ""}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {block.caption ? (
        <figcaption className="border-t border-white/10 px-3 py-2 font-mono text-[11px] leading-relaxed text-white/45">
          <InlineText text={block.caption} />
        </figcaption>
      ) : null}
    </figure>
  );
}

/** A figure at its own ratio: no fixed frame, so nothing to fill around it. */
function Figure({ src, alt, caption }: { src: string; alt?: string; caption?: string }) {
  return (
    <figure>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt ?? caption ?? ""}
        loading="lazy"
        decoding="async"
        className="mx-auto block h-auto max-h-[75vh] w-auto max-w-full border border-white/10"
      />
      {caption ? (
        <figcaption className="mt-2 font-mono text-[11px] leading-relaxed text-white/45">
          {/^fig(ure)?\.?\s/i.test(caption) ? null : <span className="text-white/25">fig. </span>}
          <InlineText text={caption} />
        </figcaption>
      ) : null}
    </figure>
  );
}

function Block({ block, accent }: { block: DetailBlock; accent: string }) {
  switch (block.type) {
    case "paragraph":
      return <Paragraph text={block.text} />;
    case "list":
      return <List items={block.items} />;
    case "table":
      return <Table block={block} accent={accent} />;
    case "image":
      return <Figure src={block.src} alt={block.alt} caption={block.caption} />;
    default:
      return null;
  }
}

function Media({ item }: { item: ProductMedia }) {
  if (item.type === "image") return <Figure src={item.src} alt={item.alt} caption={item.caption} />;
  if (item.type === "video") {
    return (
      <figure>
        <video src={item.src} poster={item.poster} controls playsInline className="w-full border border-white/10 bg-black" />
        {item.caption ? <figcaption className="mt-2 font-mono text-[11px] text-white/45">{item.caption}</figcaption> : null}
      </figure>
    );
  }
  return (
    <figure>
      <div className="aspect-video w-full border border-white/10">
        <iframe
          src={item.src}
          title={item.caption ?? "Embedded media"}
          className="h-full w-full"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
        />
      </div>
      {item.caption ? <figcaption className="mt-2 font-mono text-[11px] text-white/45">{item.caption}</figcaption> : null}
    </figure>
  );
}

/** A terminal session that types itself out, one line after another. */
function Session({ title, lines }: { title?: string; lines: TerminalLine[] }) {
  const [shown, setShown] = React.useState(prefersReducedMotion() ? lines.length : 0);
  const ref = React.useRef<HTMLDivElement | null>(null);
  React.useEffect(() => {
    const el = ref.current;
    if (!el || shown >= lines.length) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      let k = 0;
      const id = window.setInterval(() => {
        k += 1;
        setShown(k);
        if (k >= lines.length) window.clearInterval(id);
      }, 220);
    });
    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines]);
  const tone = { cmd: "text-white", out: "text-white/60", note: "text-white/35" } as const;
  return (
    <div ref={ref} className="border border-white/15 font-mono text-[12.5px]">
      <div className="flex items-center justify-between border-b border-white/15 px-3 py-1.5 text-[10.5px] text-white/40">
        <span>{title ?? "zsh"}</span>
        <span aria-hidden>─ □ ×</span>
      </div>
      <div className="space-y-1 overflow-x-auto p-3">
        {lines.slice(0, shown).map((l, i) => (
          <div key={i} className="flex gap-2 whitespace-pre">
            {l.prompt ? <span className="text-white/35">{l.prompt}</span> : null}
            {l.tone === "cmd" || !l.tone ? (
              <ScrambleText text={l.text} trigger="mount" duration={0.35} hover={false} className={tone[l.tone ?? "cmd"]} />
            ) : (
              <span className={tone[l.tone]}>{l.text}</span>
            )}
          </div>
        ))}
        <span className="glyph-caret inline-block text-white/80">█</span>
      </div>
    </div>
  );
}

function sectionsOf(product: Product): DetailSection[] {
  const d = product.details;
  if (product.tag === "research") return getResearchSections(d, product.description);
  const out: DetailSection[] = [];
  if (d?.body) {
    out.push({
      title: "About",
      blocks: d.body
        .split(/\n\s*\n/)
        .map((t) => t.trim())
        .filter(Boolean)
        .map((text) => ({ type: "paragraph" as const, text })),
    });
  }
  if (d?.highlights?.length) out.push({ title: "Highlights", blocks: [{ type: "list", items: d.highlights }] });
  return [...out, ...(d?.sections ?? [])];
}

/**
 * A product opened full screen: one window, title bar along the top with
 * its position in the section and prev/next keys, the picture settling out
 * of glyphs on the left, and the write-up on the right in mono.
 */
export function GlyphDetail({
  product,
  position,
  onClose,
  onStep,
}: {
  product: Product;
  position: { index: number; total: number };
  onClose: () => void;
  onStep: (dir: -1 | 1) => void;
}) {
  const scrollRef = React.useRef<HTMLDivElement | null>(null);
  const [copied, copy] = useCopy();
  const [citeState, setCiteState] = React.useState<string | null>(null);
  const accent = product.accent || "#ffffff";
  const details = product.details;
  const sections = sectionsOf(product);
  const { doi, pdf } = getPaperLinks(product, details);
  const citation = details?.citation ? resolveCitationPath(details.citation) : null;
  const Custom = details?.terminal ? null : getDetailComponent(product.detailComponent);
  const page = productPath(product);
  const [reduced] = React.useState(prefersReducedMotion);

  React.useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
    setCiteState(null);
  }, [product]);

  // The tab names the subpage too, and goes back to the site's title on close.
  React.useEffect(() => {
    const prev = document.title;
    document.title = `${product.title} · ${product.tag} · alberto.rota`;
    return () => {
      document.title = prev;
    };
  }, [product]);

  React.useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.dataset.glyphDetail = "open";
    return () => {
      document.body.style.overflow = prevOverflow;
      delete document.body.dataset.glyphDetail;
    };
  }, []);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") onStep(1);
      else if (e.key === "ArrowLeft") onStep(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onStep]);

  const cite = async () => {
    if (!citation) return;
    try {
      const res = await fetch(citation);
      if (!res.ok) throw new Error();
      await navigator.clipboard.writeText((await res.text()).trim());
      setCiteState("bibtex copied");
    } catch {
      setCiteState("copy failed");
    }
  };

  const metaRows: [string, string][] = Object.entries(product.meta ?? {});
  if (product.tech?.length) metaRows.push(["tags", product.tech.join(", ").toLowerCase()]);

  const links = (product.actions ?? []).filter((a) => a.href);
  const copies = (product.actions ?? []).filter((a) => a.copy);
  const linkHrefs = new Set(links.map((a) => a.href));

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center px-0 pt-10 sm:px-4 sm:pt-14">
      {/* The main page stays in view, dimmed, above and beside the panel, so
          the detail reads as a page opened on top of it. Clicking it closes. */}
      <motion.div
        aria-hidden
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="absolute inset-0 cursor-pointer bg-black/65 backdrop-blur-[2px]"
      />

      <motion.div
        // Rises from the bottom edge and sinks back on close.
        initial={{ opacity: reduced ? 0 : 1, y: reduced ? 0 : "100%" }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: reduced ? 0 : 1, y: reduced ? 0 : "100%" }}
        transition={reduced ? { duration: 0.2 } : { type: "spring", stiffness: 300, damping: 36 }}
        role="dialog"
        aria-modal="true"
        aria-label={product.title}
        className="relative h-full w-full max-w-6xl border-t border-white/20 bg-black shadow-[0_-30px_80px_-20px_rgba(0,0,0,0.9)] sm:border-x"
      >
        <div
          ref={scrollRef}
          className="no-scrollbar h-full overflow-y-auto overscroll-contain"
        >
          <CustomScrollbar targetRef={scrollRef} zIndex={90} insetTop={44} />

          {/* Title bar: the main page's status bar one level deeper. Same height,
              same white brand block, then the path to this page, so it reads as
              a page inside the site rather than a separate screen. */}
          <div className="sticky top-0 z-20 flex h-9 items-stretch border-b border-white/15 bg-black/90 font-mono text-[11.5px] tracking-[0.06em] backdrop-blur-sm">
            {/* Back: first thing in the bar, where a way out is expected. */}
            <button
              type="button"
              onClick={onClose}
              className="group flex shrink-0 items-center gap-2 bg-white px-3 text-black transition-colors hover:bg-white/80"
              aria-label={`Back to ${product.tag ?? "home"}`}
            >
              <span aria-hidden className="transition-transform group-hover:-translate-x-0.5">←</span>
              <span aria-hidden>◆</span>
              <span className="max-sm:hidden">alberto.rota</span>
            </button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center">
              <ol className="flex min-w-0 items-center">
                <li aria-hidden className="px-2 text-white/30">/</li>
                <li className="flex shrink-0">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-1 text-white/60 underline decoration-white/25 underline-offset-4 transition-colors hover:bg-white hover:text-black hover:no-underline"
                  >
                    {product.tag}
                  </button>
                </li>
                <li aria-hidden className="px-2 text-white/30">/</li>
                <li aria-current="page" className="min-w-0 truncate text-white">
                  {product.slug}
                </li>
              </ol>
            </nav>
            <span aria-hidden className="mx-3 hidden min-w-0 flex-1 items-center overflow-hidden whitespace-nowrap text-white/15 sm:flex">
              {"─".repeat(300)}
            </span>
            <span className="min-w-3 flex-1 sm:hidden" />
            <span className="hidden items-center px-3 tabular-nums text-white/45 sm:flex">
              {pad(position.index + 1)}/{pad(position.total)}
            </span>
            <button type="button" onClick={() => onStep(-1)} className="px-3 text-white/60 transition-colors hover:bg-white hover:text-black" aria-label="Previous">
              ← <span className="hidden sm:inline">prev</span>
            </button>
            <button type="button" onClick={() => onStep(1)} className="px-3 text-white/60 transition-colors hover:bg-white hover:text-black" aria-label="Next">
              <span className="hidden sm:inline">next</span> →
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-2 border-l border-white/15 px-3 text-white transition-colors hover:bg-white hover:text-black"
              aria-label="Close"
            >
              <span className="hidden text-white/40 sm:inline">esc</span>×
            </button>
          </div>

          <motion.div
            key={product.slug ?? product.title}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }}
            className="mx-auto grid max-w-6xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14 lg:py-14"
          >
            {/* Left: picture, links, facts */}
            <aside className="space-y-6 lg:sticky lg:top-16 lg:self-start">
              <Picture
                key={product.thumbnail}
                src={product.thumbnail}
                alt={product.title}
                fit={product.tag === "designs" ? "contain" : "cover"}
                top={product.tag === "research"}
                pad={product.tag === "designs"}
                className={`w-full border border-white/15 ${product.tag === "research" ? "aspect-[4/5]" : product.tag === "designs" ? "aspect-square" : "aspect-[16/10]"}`}
              />

              <div className="flex flex-wrap gap-2">
                {pdf && !linkHrefs.has(pdf) ? <GlyphButton primary label="pdf" href={pdf} icon="FileText" /> : null}
                {doi && !linkHrefs.has(doi) ? <GlyphButton label="doi" href={doi} icon="ExternalLink" /> : null}
                {links.map((a, i) => (
                  <GlyphButton key={i} label={(a.label ?? "link").toLowerCase()} href={a.href} icon={a.icon} primary={i === 0 && !pdf} />
                ))}
                {citation ? <GlyphButton label={citeState ?? "cite"} onClick={cite} icon="Quote" /> : null}
              </div>

              {copies.length ? (
                <div className="space-y-1.5">
                  {copies.map((a, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => copy(`c${i}`, a.copy as string)}
                      className="group flex w-full items-center gap-2 border border-dashed border-white/20 px-3 py-2 text-left font-mono text-[12px] text-white/80 transition-colors hover:border-white/60"
                    >
                      <span className="text-white/35">$</span>
                      <span className="min-w-0 flex-1 truncate">{a.copy}</span>
                      <span className="shrink-0 text-[10.5px] uppercase tracking-[0.14em] text-white/40 group-hover:text-white">
                        {copied === `c${i}` ? "copied" : "copy"}
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}

              {metaRows.length ? (
                <dl className="border-t border-white/10 font-mono text-[11.5px]">
                  {metaRows.map(([k, v]) => (
                    <div key={k} className="flex gap-3 border-b border-white/10 py-2">
                      <dt className="w-20 shrink-0 uppercase tracking-[0.14em] text-white/35">{k}</dt>
                      <dd className="min-w-0 text-white/80">{v}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}

              {product.collaborators?.length ? (
                <div className="font-mono text-[11.5px]">
                  <p className="mb-2 uppercase tracking-[0.18em] text-white/35">with</p>
                  <ul className="space-y-1">
                    {product.collaborators.map((c, i) => (
                      <li key={i} className="text-white/70">
                        <span className="text-white/25">· </span>
                        {c.href ? (
                          <a href={c.href} target="_blank" rel="noopener noreferrer" className="underline decoration-white/25 underline-offset-4 hover:text-white">
                            {c.name}
                          </a>
                        ) : (
                          c.name
                        )}
                        {c.role || c.affiliation ? <span className="text-white/35"> — {c.role ?? c.affiliation}</span> : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {product.institutions?.length ? (
                <div className="font-mono text-[11.5px]">
                  <p className="mb-2 uppercase tracking-[0.18em] text-white/35">at</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    {product.institutions.map((inst, i) =>
                      inst.href ? (
                        <a key={i} href={inst.href} target="_blank" rel="noopener noreferrer" className="text-white/70 hover:text-white">
                          {inst.name} ↗
                        </a>
                      ) : (
                        <span key={i} className="text-white/70">
                          {inst.name}
                        </span>
                      )
                    )}
                  </div>
                </div>
              ) : null}
            </aside>

            {/* Right: the write-up */}
            <article className="min-w-0">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em]" style={{ color: accent }}>
                <span aria-hidden>■ </span>
                {product.meta?.venue ?? product.subtitle ?? product.tag}
              </p>
              <div className="mt-3">
                {product.title.length <= MAX_GLYPH_TITLE ? (
                  <h2 className="text-[clamp(44px,5.6vw,76px)] uppercase leading-[0.9] tracking-[0.01em] text-white" style={{ fontFamily: DISPLAY }}>
                    {product.title}
                  </h2>
                ) : (
                  <h2 className="font-mono text-[26px] uppercase leading-tight tracking-[0.04em] text-white sm:text-[32px]">
                    <ScrambleText text={product.title} trigger="mount" duration={1} />
                  </h2>
                )}
              </div>
              {product.description ? (
                <p className="mt-5 max-w-2xl font-mono text-[14px] leading-[1.7] text-white/85">{product.description}</p>
              ) : null}

              {details?.terminal?.lines?.length ? (
                <div className="mt-8">
                  <Session title={details.terminal.title} lines={details.terminal.lines} />
                </div>
              ) : null}

              {Custom ? (
                <div className="mt-8 border border-white/15">
                  <Custom product={product} />
                </div>
              ) : null}

              {sections.map((s, k) => (
                <section key={`${product.slug}-${k}`} className="mt-10">
                  <Rule label={<ScrambleText text={`${pad(k + 1)} ${s.title}`} />} />
                  <div className="mt-5 space-y-5">
                    {s.blocks.map((b, j) => (
                      <Block key={j} block={b} accent={accent} />
                    ))}
                  </div>
                </section>
              ))}

              {details?.media?.length ? (
                <section className="mt-10">
                  <Rule label="media" />
                  <div className="mt-5 space-y-6">
                    {details.media.map((m, i) => (
                      <Media key={i} item={m} />
                    ))}
                  </div>
                </section>
              ) : null}

              <button
                type="button"
                onClick={onClose}
                className="group mt-12 flex items-center gap-2 border border-white/25 px-4 py-2.5 font-mono text-[12px] uppercase tracking-[0.14em] text-white/80 transition-colors hover:border-white hover:bg-white hover:text-black"
              >
                <span aria-hidden className="transition-transform group-hover:-translate-x-0.5">←</span>
                back to {product.tag}
              </button>

              {page ? (
                <p className="mt-8 font-mono text-[11px] text-white/35">
                  permalink{" "}
                  <a href={page} className="text-white/60 underline decoration-white/20 underline-offset-4 hover:text-white">
                    {page}
                  </a>
                </p>
              ) : null}
            </article>
          </motion.div>
        </div>
      </motion.div>
    </div>
  );
}
