"use client";

import * as React from "react";
import { motion } from "motion/react";
import { Calendar, MapPin } from "lucide-react";
import type { Announcement } from "../site/types";
import { bindRowWheel } from "../site/scroll-utils";
import { DISPLAY, hexToRgb, rgba } from "./core";
import { GlyphButton, Rule } from "./ui";

/** Announcement bodies carry a little HTML (<b>, <br>); keep only that. */
function safeBody(html: string): string {
  return html
    .replace(/<(?!\/?(b|strong|i|em|br)\s*\/?>)[^>]*>/gi, "")
    .replace(/<br\s*\/?>/gi, "<br/>");
}

const DEFAULT_ACCENT = "#34d399";
const accentOf = (a: Announcement) => hexToRgb(a.accent || DEFAULT_ACCENT);

/**
 * The picture fills the column it is given (a fixed-height banner when
 * stacked, the full card height side by side). With a fixed ratio it keeps
 * that ratio and is shown whole over a blurred copy of itself.
 */
function NewsImage({ a }: { a: Announcement }) {
  const src = a.image?.trim();
  if (!src) return null;
  const contain = Boolean(a.imageAspect) || a.imageFit === "contain";
  return (
    <div
      className={`relative overflow-hidden border border-white/10 bg-black max-[639px]:h-52 min-[640px]:max-[899px]:h-64 min-[900px]:min-h-[18rem] ${
        a.imageAspect
          ? "mx-auto max-w-full min-[900px]:mx-0 min-[900px]:max-w-[45%] min-[900px]:shrink-0 min-[900px]:self-stretch"
          : "w-full"
      }`}
      style={a.imageAspect ? { aspectRatio: a.imageAspect } : undefined}
    >
      {contain ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-125 object-cover opacity-40 blur-2xl" />
      ) : null}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={a.imageAlt?.trim() || a.title || ""}
        loading="lazy"
        className={`absolute inset-0 h-full w-full ${contain ? "object-contain" : "object-cover"}`}
        style={a.imagePosition ? { objectPosition: a.imagePosition } : undefined}
      />
    </div>
  );
}

/** One slide: picture on the left, label / title / body / meta / buttons on the right. */
function NewsCard({ a }: { a: Announcement }) {
  const accent = a.accent || DEFAULT_ACCENT;
  const actions = a.actions?.filter((x) => x.href) ?? [];
  const hasImage = Boolean(a.image?.trim());
  const buttons = actions.length ? (
    <div className={`flex flex-wrap gap-2 ${hasImage ? "" : "md:justify-end"}`}>
      {actions.map((x, k) => (
        <GlyphButton key={k} label={(x.label ?? "open").toLowerCase()} href={x.href} icon={x.icon} primary={k === 0} />
      ))}
    </div>
  ) : null;

  return (
    <article className="relative flex h-full min-h-[280px] w-full flex-col border border-white/12 bg-black sm:min-h-[320px] min-[900px]:min-h-[22rem]">
      <div
        className={`relative grid flex-1 grid-cols-[minmax(0,1fr)] gap-5 p-5 sm:p-6 ${
          hasImage
            ? a.imageAspect
              ? "grid-rows-[auto_1fr] min-[900px]:flex min-[900px]:gap-8"
              : "grid-rows-[auto_1fr] min-[900px]:grid-cols-[minmax(0,0.75fr)_minmax(0,1fr)] min-[900px]:grid-rows-1 min-[900px]:items-stretch min-[900px]:gap-8 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)]"
            : actions.length
              ? "md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] md:items-center"
              : ""
        }`}
      >
        <NewsImage a={a} />
        <div className={`min-w-0 ${hasImage ? "flex flex-col items-start" : ""} ${hasImage && a.imageAspect ? "min-[900px]:flex-1" : ""}`}>
          {a.label ? (
            <p className="inline-flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.22em] text-white/80">
              <span aria-hidden className="glyph-pulse" style={{ color: accent }}>
                ●
              </span>
              {a.label}
            </p>
          ) : null}
          {a.title ? (
            <h3
              className="mt-3 text-balance text-[clamp(26px,2.6vw,38px)] uppercase leading-[0.95] tracking-[0.02em] text-white"
              style={{ fontFamily: DISPLAY }}
            >
              {a.title.replace(/-/g, "‑")}
            </h3>
          ) : null}
          {a.body ? (
            <p
              className="mt-3 max-w-3xl font-mono text-[12.5px] leading-[1.75] text-white/70 [&_b]:font-normal [&_b]:text-white [&_b]:underline [&_b]:decoration-white/30 [&_b]:underline-offset-4"
              dangerouslySetInnerHTML={{ __html: safeBody(a.body) }}
            />
          ) : null}
          {a.dates || a.location ? (
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[11px] text-white/55">
              {a.dates ? (
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" aria-hidden /> {a.dates}
                </span>
              ) : null}
              {a.location ? (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" aria-hidden /> {a.location}
                </span>
              ) : null}
            </div>
          ) : null}
          {hasImage && buttons ? <div className="mt-auto pt-5">{buttons}</div> : null}
        </div>
        {!hasImage && buttons ? <div className="flex flex-col gap-4">{buttons}</div> : null}
      </div>
    </article>
  );
}

function activeIndexOf(el: HTMLElement): number {
  const center = el.scrollLeft + el.clientWidth / 2;
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < el.children.length; i++) {
    const s = el.children[i] as HTMLElement;
    const d = Math.abs(center - (s.offsetLeft + s.offsetWidth / 2));
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

/**
 * News, laid out like the original: a vertical rail of labels on the left and
 * a pager of full-width slides on the right, the neighbours dimmed and blurred.
 * Restyled in the glyph language: square frames, mono type, a hard accent bar.
 */
export function GlyphLog({ items }: { items: Announcement[] }) {
  const list = items.filter((a) => a.enabled !== false && (a.title || a.body));
  const scrollerRef = React.useRef<HTMLDivElement | null>(null);
  const navRef = React.useRef<HTMLDivElement | null>(null);
  const [active, setActive] = React.useState(0);
  const [progress, setProgress] = React.useState(0);
  const [marker, setMarker] = React.useState<{ top: number; height: number } | null>(null);

  const scrollToIndex = React.useCallback((i: number, behavior: ScrollBehavior = "smooth") => {
    const el = scrollerRef.current;
    const s = el?.children[i] as HTMLElement | undefined;
    if (!el || !s) return;
    const left = Math.min(el.scrollWidth - el.clientWidth, Math.max(0, s.offsetLeft + s.offsetWidth / 2 - el.clientWidth / 2));
    if (Math.abs(el.scrollLeft - left) > 4) el.scrollTo({ left, behavior });
  }, []);

  React.useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    // Re-centre only once the gesture has gone quiet, so momentum is never cut.
    let settle = 0;
    const update = () => {
      setActive(activeIndexOf(el));
      setProgress(el.clientWidth > 0 ? el.scrollLeft / el.clientWidth : 0);
      window.clearTimeout(settle);
      settle = window.setTimeout(() => scrollToIndex(activeIndexOf(el)), 160);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(() => {
      update();
      scrollToIndex(activeIndexOf(el), "instant");
    });
    ro.observe(el);
    const unbind = bindRowWheel(el);
    return () => {
      window.clearTimeout(settle);
      el.removeEventListener("scroll", update);
      ro.disconnect();
      unbind();
    };
  }, [list.length, scrollToIndex]);

  // The rail's accent bar follows the pager continuously.
  React.useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const rows = Array.from(nav.querySelectorAll<HTMLElement>("[data-nav-index]"));
    if (!rows.length) return;
    const p = Math.max(0, Math.min(rows.length - 1, progress));
    const i = Math.floor(p);
    const t = p - i;
    const a = rows[i];
    const b = rows[Math.min(rows.length - 1, i + 1)];
    setMarker({ top: a.offsetTop + (b.offsetTop - a.offsetTop) * t, height: a.offsetHeight + (b.offsetHeight - a.offsetHeight) * t });
  }, [progress, list.length]);

  if (!list.length) return null;
  const p = Math.max(0, Math.min(list.length - 1, progress));
  const i0 = Math.floor(p);
  const ca = accentOf(list[i0]);
  const cb = accentOf(list[Math.min(list.length - 1, i0 + 1)]);
  const accent: [number, number, number] = [
    Math.round(ca[0] + (cb[0] - ca[0]) * (p - i0)),
    Math.round(ca[1] + (cb[1] - ca[1]) * (p - i0)),
    Math.round(ca[2] + (cb[2] - ca[2]) * (p - i0)),
  ];

  return (
    <section id="log" aria-label="News" className="relative scroll-mt-14 pb-14 pt-4 sm:pb-16 sm:pt-6">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Rule label="00 / news" right={<span className="text-white/40">{String(list.length).padStart(2, "0")} entries</span>} />
        <motion.h2
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-15%" }}
          transition={{ duration: 0.5 }}
          className="mb-6 mt-5 text-[clamp(40px,5.2vw,68px)] uppercase leading-[0.9] tracking-[0.01em] text-white sm:mb-8"
          style={{ fontFamily: DISPLAY }}
        >
          News
        </motion.h2>

        <div className="grid gap-4 lg:grid-cols-[minmax(10rem,13rem)_minmax(0,1fr)] lg:gap-6">
          {/* Rail: desktop */}
          <div ref={navRef} role="tablist" aria-label="All announcements" aria-orientation="vertical" className="relative hidden lg:flex lg:flex-col lg:self-center">
            <div aria-hidden className="pointer-events-none absolute bottom-0 left-0 top-0 w-px bg-white/10" />
            <div
              aria-hidden
              className="pointer-events-none absolute left-0 w-[2px]"
              style={{ top: marker?.top ?? 0, height: marker?.height ?? 0, background: rgba(accent, 1), opacity: marker ? 1 : 0 }}
            />
            {list.map((a, i) => {
              const w = Math.max(0, 1 - Math.abs(progress - i));
              return (
                <button
                  key={i}
                  type="button"
                  role="tab"
                  aria-selected={i === active}
                  data-nav-index={i}
                  onClick={() => scrollToIndex(i)}
                  className="relative block w-full py-2.5 pl-4 pr-2 text-left font-mono text-[11px] uppercase leading-snug tracking-[0.14em] transition-colors hover:bg-white/[0.04]"
                  style={{
                    color: `rgba(255,255,255,${0.4 + 0.6 * w})`,
                    background: w > 0 ? rgba(accentOf(a), 0.06 * w) : undefined,
                  }}
                >
                  {a.label || a.title}
                </button>
              );
            })}
          </div>

          {/* Rail: mobile */}
          <div className="flex items-center gap-3 lg:hidden" role="tablist" aria-label="All announcements">
            <div className="flex items-center gap-1.5">
              {list.map((a, i) => {
                const w = Math.max(0, 1 - Math.abs(progress - i));
                return (
                  <button
                    key={i}
                    type="button"
                    role="tab"
                    aria-selected={i === active}
                    aria-label={a.label || a.title}
                    onClick={() => scrollToIndex(i)}
                    className="h-1.5 transition-all duration-300"
                    style={{ width: `${8 + 20 * w}px`, background: rgba(accentOf(a), 0.3 + 0.7 * w) }}
                  />
                );
              })}
            </div>
            <span className="truncate font-mono text-[10px] uppercase tracking-[0.2em] text-white/45">{list[active]?.label || list[active]?.title}</span>
          </div>

          <div className="min-w-0">
            <div ref={scrollerRef} className="snap-pager no-scrollbar relative flex overflow-x-auto overflow-y-hidden">
              {list.map((a, i) => {
                const d = Math.abs(i - active);
                return (
                  <div
                    key={i}
                    role="group"
                    aria-hidden={d !== 0}
                    onClick={() => d !== 0 && scrollToIndex(i)}
                    className={`flex w-full min-w-full shrink-0 snap-center justify-center transition-[opacity,filter] duration-300 ease-out ${
                      d === 0 ? "z-10 opacity-100" : d === 1 ? "cursor-pointer opacity-[0.14] blur-[3px] hover:opacity-[0.22]" : "cursor-pointer opacity-[0.06] blur-[4px]"
                    }`}
                  >
                    <NewsCard a={a} />
                  </div>
                );
              })}
            </div>
            <div className="mt-3 font-mono text-[10px] uppercase tracking-[0.22em] text-white/30 md:hidden">swipe →</div>
          </div>
        </div>
      </div>
    </section>
  );
}
