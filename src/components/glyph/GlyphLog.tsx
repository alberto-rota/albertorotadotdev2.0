"use client";

import * as React from "react";
import { motion } from "motion/react";
import { Calendar, MapPin } from "lucide-react";
import type { Announcement } from "../site/types";
import { bindRowWheel } from "../site/scroll-utils";
import { DISPLAY } from "./core";
import { GlyphButton, Rule } from "./ui";

/** Announcement bodies carry a little HTML (<b>, <br>); keep only that. */
function safeBody(html: string): string {
  return html
    .replace(/<(?!\/?(b|strong|i|em|br)\s*\/?>)[^>]*>/gi, "")
    .replace(/<br\s*\/?>/gi, "<br/>");
}

const DEFAULT_ACCENT = "#34d399";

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
      className={`relative overflow-hidden border border-white/10 bg-black max-[639px]:h-52 min-[640px]:max-[899px]:h-64 min-[900px]:min-h-[22rem] ${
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
    <article className="relative flex h-full min-h-[280px] w-full flex-col border border-white/12 bg-black sm:min-h-[320px] min-[900px]:min-h-[26rem]">
      <div
        className={`relative grid flex-1 grid-cols-[minmax(0,1fr)] gap-5 p-5 sm:p-7 ${
          hasImage
            ? a.imageAspect
              ? "grid-rows-[auto_1fr] min-[900px]:flex min-[900px]:gap-8"
              : "grid-rows-[auto_1fr] min-[900px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] min-[900px]:grid-rows-1 min-[900px]:items-stretch min-[900px]:gap-10"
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
              className="mt-3 text-balance text-[clamp(28px,3vw,46px)] uppercase leading-[0.95] tracking-[0.02em] text-white"
              style={{ fontFamily: DISPLAY }}
            >
              {a.title.replace(/-/g, "‑")}
            </h3>
          ) : null}
          {a.body ? (
            <p
              className="mt-3 max-w-2xl font-mono text-[13px] leading-[1.75] text-white/70 [&_b]:font-normal [&_b]:text-white [&_b]:underline [&_b]:decoration-white/30 [&_b]:underline-offset-4"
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

  // Keep the current tab in view when the strip scrolls (mobile).
  React.useEffect(() => {
    const nav = navRef.current;
    const cur = nav?.querySelector<HTMLElement>(`[data-nav-index="${active}"]`);
    if (!nav || !cur || nav.scrollWidth <= nav.clientWidth) return;
    if (cur.offsetLeft < nav.scrollLeft || cur.offsetLeft + cur.offsetWidth > nav.scrollLeft + nav.clientWidth) {
      nav.scrollTo({ left: cur.offsetLeft - 16, behavior: "smooth" });
    }
  }, [active]);

  if (!list.length) return null;
  return (
    <section id="log" aria-label="News" className="relative scroll-mt-14 pb-14 pt-4 sm:pb-16 sm:pt-6">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Rule label="00 / news" right={<span className="text-white/40">{String(list.length).padStart(2, "0")} entries</span>} />
        <div className="mb-6 mt-5 flex items-end justify-between gap-4 sm:mb-7">
          <motion.h2
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-15%" }}
            transition={{ duration: 0.5 }}
            className="text-[clamp(40px,5.2vw,68px)] uppercase leading-[0.9] tracking-[0.01em] text-white"
            style={{ fontFamily: DISPLAY }}
          >
            News
          </motion.h2>
          <div className="flex shrink-0 items-center gap-1 pb-1 font-mono text-[13px]">
            <button
              type="button"
              aria-label="Previous announcement"
              onClick={() => scrollToIndex(Math.max(0, active - 1))}
              disabled={active === 0}
              className="border border-white/25 px-2.5 py-1 text-white/80 transition-colors hover:bg-white hover:text-black disabled:pointer-events-none disabled:opacity-25"
            >
              ←
            </button>
            <span className="px-2 tabular-nums text-[11px] text-white/45">
              {String(active + 1).padStart(2, "0")} / {String(list.length).padStart(2, "0")}
            </span>
            <button
              type="button"
              aria-label="Next announcement"
              onClick={() => scrollToIndex(Math.min(list.length - 1, active + 1))}
              disabled={active === list.length - 1}
              className="border border-white/25 px-2.5 py-1 text-white/80 transition-colors hover:bg-white hover:text-black disabled:pointer-events-none disabled:opacity-25"
            >
              →
            </button>
          </div>
        </div>

        {/* Tabs: one boxed cell per entry, the current one in inverse video
            with its accent along the bottom. */}
        <div
          ref={navRef}
          role="tablist"
          aria-label="All announcements"
          className="no-scrollbar relative -mx-4 flex overflow-x-auto px-4 sm:mx-0 sm:px-0 lg:grid lg:overflow-visible"
          style={{ gridTemplateColumns: `repeat(${list.length}, minmax(0, 1fr))` }}
        >
          {list.map((a, i) => {
            const on = i === active;
            return (
              <button
                key={i}
                type="button"
                role="tab"
                aria-selected={on}
                data-nav-index={i}
                onClick={() => scrollToIndex(i)}
                title={a.label || a.title}
                className={`relative -ml-px flex h-10 max-w-[16rem] shrink-0 items-center gap-2.5 border px-3 text-left font-mono text-[11px] uppercase tracking-[0.12em] transition-colors duration-300 first:ml-0 lg:max-w-none lg:min-w-0 ${
                  on ? "z-10 border-white bg-white text-black" : "border-white/15 text-white/55 hover:bg-white/[0.06] hover:text-white"
                }`}
              >
                <span className={`shrink-0 tabular-nums ${on ? "text-black/45" : "text-white/30"}`}>{String(i + 1).padStart(2, "0")}</span>
                <span className="min-w-0 truncate">{a.label || a.title}</span>
                <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] transition-opacity duration-300" style={{ background: a.accent || DEFAULT_ACCENT, opacity: on ? 1 : 0.35 }} />
              </button>
            );
          })}
        </div>
      </div>

      {/* Slides are as wide as the text column above, centred, with the
          neighbouring slides peeking in at the sides. */}
      <div className="mx-auto mt-5 sm:mt-6">
        <div
          ref={scrollerRef}
          className="snap-pager no-scrollbar relative flex gap-4 overflow-x-auto overflow-y-hidden sm:gap-6"
        >
          {list.map((a, i) => {
            const d = Math.abs(i - active);
            return (
              <div
                key={i}
                role="group"
                aria-hidden={d !== 0}
                onClick={() => d !== 0 && scrollToIndex(i)}
                className={`flex w-[calc(100%-2rem)] shrink-0 snap-center transition-[opacity,filter] duration-300 ease-out first:ml-4 last:mr-4 sm:w-[calc(100%-3rem)] sm:first:ml-6 sm:last:mr-6 lg:w-[min(69rem,calc(100%-6rem))] lg:first:ml-[calc((100%-min(69rem,calc(100%-6rem)))/2)] lg:last:mr-[calc((100%-min(69rem,calc(100%-6rem)))/2)] ${
                  d === 0 ? "z-10 opacity-100" : d === 1 ? "cursor-pointer opacity-[0.18] blur-[2px] hover:opacity-[0.3]" : "cursor-pointer opacity-[0.06] blur-[4px]"
                }`}
              >
                <NewsCard a={a} />
              </div>
            );
          })}
        </div>
        <div className="mt-3 px-4 font-mono text-[10px] uppercase tracking-[0.22em] text-white/30 sm:hidden">swipe →</div>
      </div>
    </section>
  );
}
