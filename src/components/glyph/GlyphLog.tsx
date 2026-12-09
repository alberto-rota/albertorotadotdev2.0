"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { Calendar, MapPin } from "lucide-react";
import type { Announcement } from "../site/types";
import { DISPLAY } from "./core";
import { Corners, GlyphButton, Rule } from "./ui";

/** Announcement bodies carry a little HTML (<b>, <br>); keep only that. */
function safeBody(html: string): string {
  return html
    .replace(/<(?!\/?(b|strong|i|em|br)\s*\/?>)[^>]*>/gi, "")
    .replace(/<br\s*\/?>/gi, "<br/>");
}

const DEFAULT_ACCENT = "#34d399";

/** "16/9", "1/1", "1.5" → width / height. */
function parseAspect(v?: string): number | null {
  if (!v) return null;
  const [w, h] = v.split("/").map(Number);
  const r = h ? w / h : w;
  return Number.isFinite(r) && r > 0 ? r : null;
}

/**
 * The real shape of every announcement picture, read as soon as the page is
 * up so each slot already has the right shape when its entry is opened.
 */
function useImageRatios(list: Announcement[]): Record<string, number> {
  const [ratios, setRatios] = React.useState<Record<string, number>>({});
  React.useEffect(() => {
    let alive = true;
    for (const a of list) {
      const src = a.image?.trim();
      if (!src) continue;
      const img = new Image();
      img.onload = () => {
        if (alive && img.naturalWidth && img.naturalHeight)
          setRatios((r) => ({ ...r, [src]: img.naturalWidth / img.naturalHeight }));
      };
      img.src = src;
    }
    return () => {
      alive = false;
    };
  }, [list]);
  return ratios;
}

/**
 * The picture at its own shape, never cropped. On wide screens it is as tall
 * as the panel and as wide as its ratio asks, up to half the card; past that
 * it is shown whole over a blurred copy of itself. Stacked, it spans the width.
 */
function NewsImage({ a, ratio }: { a: Announcement; ratio: number }) {
  const src = a.image?.trim();
  if (!src) return null;
  return (
    <div
      className="relative max-h-[24rem] w-full shrink-0 overflow-hidden border-b border-white/10 bg-black lg:order-2 lg:h-full lg:max-h-none lg:w-auto lg:max-w-[50%] lg:border-b-0 lg:border-l"
      style={{ aspectRatio: ratio }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-125 object-cover opacity-40 blur-2xl" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={a.imageAlt?.trim() || a.title || ""}
        className="absolute inset-0 h-full w-full object-contain transition-transform duration-700 ease-out group-hover:scale-[1.02]"
        style={a.imagePosition ? { objectPosition: a.imagePosition } : undefined}
      />
    </div>
  );
}

/**
 * The selected entry: text on the left, its picture on the right. The panel
 * has one fixed height on wide screens; a long body scrolls in place, fading
 * out at the bottom, rather than stretching it.
 */
function NewsCard({ a, ratio }: { a: Announcement; ratio: number }) {
  const accent = a.accent || DEFAULT_ACCENT;
  const actions = a.actions?.filter((x) => x.href) ?? [];

  return (
    <article className="flex h-full flex-col lg:flex-row">
      <NewsImage a={a} ratio={ratio} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col items-start p-5 sm:p-6 lg:order-1">
        {a.label ? (
          <p className="inline-flex shrink-0 items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.22em] text-white/80">
            <span aria-hidden className="glyph-pulse" style={{ color: accent }}>
              ●
            </span>
            {a.label}
          </p>
        ) : null}
        {a.title ? (
          <h3
            className="mt-3 shrink-0 text-balance text-[clamp(26px,2.4vw,36px)] uppercase leading-[0.95] tracking-[0.02em] text-white"
            style={{ fontFamily: DISPLAY }}
          >
            {a.title.replace(/-/g, "‑")}
          </h3>
        ) : null}
        <div className="no-scrollbar mt-2.5 min-h-0 w-full flex-1 overflow-y-auto pb-3 lg:[mask-image:linear-gradient(180deg,#000_calc(100%-1.5rem),transparent)]">
          {a.body ? (
            <p
              className="font-mono text-[12.5px] leading-[1.65] text-white/70 [&_b]:font-normal [&_b]:text-white [&_b]:underline [&_b]:decoration-white/30 [&_b]:underline-offset-4"
              dangerouslySetInnerHTML={{ __html: safeBody(a.body) }}
            />
          ) : null}
          {a.dates || a.location ? (
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 font-mono text-[11px] text-white/55">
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
        </div>
        {actions.length ? (
          <div className="flex shrink-0 flex-wrap gap-2 pt-2">
            {actions.map((x, k) => (
              <GlyphButton key={k} label={(x.label ?? "open").toLowerCase()} href={x.href} icon={x.icon} primary={k === 0} />
            ))}
          </div>
        ) : null}
      </div>
    </article>
  );
}

const p2 = (n: number) => String(n).padStart(2, "0");

/** A stable seven-character id for an entry (FNV-1a of its title and date). */
function shortHash(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0").slice(0, 7);
}

/**
 * The entries as a one-line `git log` across the top of the panel, like the
 * window list of a tmux status bar: a cell per entry with its hash in its
 * accent and its label over a bar in its accent; the current one in inverse
 * video with a thicker, full-strength bar. ← / → move along it; on narrow
 * screens it scrolls.
 */
function LogBar({ list, active, go }: { list: Announcement[]; active: number; go: (i: number) => void }) {
  const ref = React.useRef<HTMLDivElement | null>(null);

  // Keep the current cell in view when the bar scrolls (narrow screens).
  React.useEffect(() => {
    const bar = ref.current;
    const cell = bar?.querySelector<HTMLElement>(`[data-log-index="${active}"]`);
    if (!bar || !cell || bar.scrollWidth <= bar.clientWidth) return;
    const left = cell.offsetLeft - bar.offsetLeft;
    if (left < bar.scrollLeft || left + cell.offsetWidth > bar.scrollLeft + bar.clientWidth) {
      bar.scrollTo({ left: left - 24, behavior: "smooth" });
    }
  }, [active]);

  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = e.key === "ArrowRight" ? Math.min(list.length - 1, active + 1) : Math.max(0, active - 1);
    go(next);
    e.currentTarget.querySelector<HTMLElement>(`[data-log-index="${next}"]`)?.focus();
  };

  return (
    <div className="flex items-stretch border-b border-white/10 font-mono">
      <div
        ref={ref}
        role="tablist"
        aria-label="All announcements"
        onKeyDown={onKey}
        className="no-scrollbar flex min-w-0 flex-1 overflow-x-auto lg:grid lg:overflow-visible"
        style={{ gridTemplateColumns: `repeat(${list.length}, minmax(0, 1fr))` }}
      >
        {list.map((a, i) => {
          const on = i === active;
          const accent = a.accent || DEFAULT_ACCENT;
          return (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={on}
              tabIndex={on ? 0 : -1}
              data-log-index={i}
              onClick={() => go(i)}
              title={a.title}
              className={`relative flex h-9 w-[13.5rem] shrink-0 items-center gap-2 border-r border-white/10 px-2.5 text-left text-[11px] transition-colors last:border-r-0 focus:outline-none focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-white lg:w-auto lg:min-w-0 ${
                on ? "bg-white text-black" : "text-white/55 hover:bg-white/[0.06] hover:text-white"
              }`}
            >
              <span className="shrink-0" style={{ color: on ? "rgba(0,0,0,0.5)" : accent }}>
                {shortHash(`${a.title}${a.dates}`)}
              </span>
              <span className="min-w-0 flex-1 truncate lowercase">{a.label || a.title}</span>
              <span
                aria-hidden
                className={`absolute inset-x-0 bottom-0 transition-all duration-300 ${on ? "h-1" : "h-[2px]"}`}
                style={{ background: accent, opacity: on ? 1 : 0.45 }}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * News as one panel, framed like the cards and the thesis: the `git log` bar
 * across the top, the selected entry under it at the full width of the
 * page's column.
 */
export function GlyphLog({ items }: { items: Announcement[] }) {
  const list = React.useMemo(() => items.filter((a) => a.enabled !== false && (a.title || a.body)), [items]);
  const [active, setActive] = React.useState(0);
  const ratios = useImageRatios(list);
  if (!list.length) return null;
  const cur = Math.min(active, list.length - 1);

  return (
    <section id="log" aria-label="News" className="relative scroll-mt-14 pb-14 pt-4 sm:pb-16 sm:pt-6">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Rule label="00 / news" right={<span className="text-white/40">{p2(list.length)} entries</span>} />
        <motion.h2
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-15%" }}
          transition={{ duration: 0.5 }}
          className="mb-6 mt-5 text-[clamp(40px,5.2vw,68px)] uppercase leading-[0.9] tracking-[0.01em] text-white sm:mb-7"
          style={{ fontFamily: DISPLAY }}
        >
          News
        </motion.h2>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-10%" }}
          transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
          className="group relative"
        >
          <Corners />
          <div className="border border-white/12 bg-black transition-colors duration-300 group-hover:border-white/45">
            <LogBar list={list} active={cur} go={setActive} />
            <div className="min-w-0 lg:h-[20rem]">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={cur}
                    className="h-full"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
                  >
                    <NewsCard
                      a={list[cur]}
                      ratio={ratios[list[cur].image?.trim() ?? ""] ?? parseAspect(list[cur].imageAspect) ?? 16 / 10}
                    />
                  </motion.div>
                </AnimatePresence>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
