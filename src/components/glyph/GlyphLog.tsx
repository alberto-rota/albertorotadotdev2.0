"use client";

import * as React from "react";
import type { Announcement } from "../site/types";
import { AnimatePresence, motion } from "motion/react";
import { ScrambleText } from "./ScrambleText";
import { GlyphButton, Rule } from "./ui";
import { DISPLAY } from "./core";

/** Announcement bodies carry a little HTML (<b>, <br>); keep only that. */
function safeBody(html: string): string {
  return html
    .replace(/<(?!\/?(b|strong|i|em|br)\s*\/?>)[^>]*>/gi, "")
    .replace(/<br\s*\/?>/gi, "<br/>");
}

const MONTHS: Record<string, string> = {
  january: "01",
  february: "02",
  march: "03",
  april: "04",
  may: "05",
  june: "06",
  july: "07",
  august: "08",
  september: "09",
  october: "10",
  november: "11",
  december: "12",
};

/** "November 25th 2026" → "2026-11-25"; anything else is shown as written. */
function isoDate(s?: string): string {
  if (!s) return "";
  const m = s
    .toLowerCase()
    .match(/([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/);
  if (!m || !MONTHS[m[1]]) return s;
  return `${m[3]}-${MONTHS[m[1]]}-${m[2].padStart(2, "0")}`;
}

/**
 * News as a log: one dated line per announcement, newest first, that unfolds
 * in place into the full entry with its picture.
 */
export function GlyphLog({ items }: { items: Announcement[] }) {
  const list = items.filter((a) => a.enabled !== false);
  const [closed, setClosed] = React.useState<Set<number>>(() => new Set());
  if (!list.length) return null;

  return (
    <section
      id="log"
      aria-label="News"
      className="relative scroll-mt-14 pb-14 pt-4 sm:pb-16 sm:pt-6"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Rule
          label="00 / news"
          right={<span className="text-white/40">tail -n {list.length}</span>}
        />
        <h2
          className="mt-5 text-[clamp(40px,5.2vw,68px)] uppercase leading-[0.9] tracking-[0.01em] text-white"
          style={{ fontFamily: DISPLAY }}
        >
          News
        </h2>
        <ol className="mt-5 border-y border-white/10 font-mono">
          {list.map((a, i) => {
            const on = !closed.has(i);
            const accent = a.accent || "#ffffff";
            return (
              <li key={i} className="border-b border-white/10 last:border-b-0">
                <button
                  type="button"
                  aria-expanded={on}
                  onClick={() =>
                    setClosed((prev) => {
                      const next = new Set(prev);
                      if (next.has(i)) next.delete(i);
                      else next.add(i);
                      return next;
                    })
                  }
                  className={`group flex w-full items-baseline gap-3 px-2 py-2.5 text-left text-[12.5px] transition-colors duration-300 sm:gap-5 ${
                    on
                      ? "bg-white text-black"
                      : "text-white/80 hover:bg-white/[0.06]"
                  }`}
                >
                  <span
                    className={`shrink-0 tabular-nums ${on ? "text-black/55" : "text-white/35"}`}
                  >
                    {isoDate(a.dates)}
                  </span>
                  <span
                    aria-hidden
                    className="shrink-0"
                    style={{ color: on ? "#000" : accent }}
                  >
                    ●
                  </span>
                  <ScrambleText
                    text={a.title ?? a.label ?? ""}
                    className="min-w-0 flex-1 truncate"
                  />
                  {a.location ? (
                    <span
                      className={`hidden max-w-[38%] shrink truncate sm:inline ${on ? "text-black/55" : "text-white/35"}`}
                    >
                      @{a.location.toLowerCase()}
                    </span>
                  ) : null}
                  <span aria-hidden className="shrink-0 w-4 text-right">
                    {on ? "−" : "+"}
                  </span>
                </button>
                <AnimatePresence initial={false}>
                  {on ? (
                    <motion.div
                      key="body"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
                      className="overflow-hidden"
                    >
                      <div
                        className={`grid gap-5 px-2 pb-6 pt-5 md:gap-8 ${
                          a.image
                            ? a.imageAspect
                              ? "md:grid-cols-[minmax(0,16rem)_1fr]"
                              : "md:grid-cols-[minmax(0,26rem)_1fr]"
                            : ""
                        }`}
                      >
                        {a.image ? (
                          <div
                            className={`overflow-hidden border border-white/10 ${a.imageAspect ? "w-full max-w-[16rem]" : "w-full"}`}
                            style={
                              a.imageAspect
                                ? { aspectRatio: a.imageAspect }
                                : undefined
                            }
                          >
                            {/* Shown whole, at the picture's own proportions. */}
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={a.image}
                              alt={a.imageAlt ?? ""}
                              loading="lazy"
                              className={
                                a.imageAspect
                                  ? "h-full w-full object-cover"
                                  : "block h-auto w-full"
                              }
                              style={
                                a.imagePosition
                                  ? { objectPosition: a.imagePosition }
                                  : undefined
                              }
                            />
                          </div>
                        ) : null}
                        <div className="min-w-0">
                          {a.label ? (
                            <p
                              className="text-[10.5px] uppercase tracking-[0.2em]"
                              style={{ color: accent }}
                            >
                              {a.label}
                            </p>
                          ) : null}
                          {a.body ? (
                            <p
                              className="mt-2 max-w-2xl text-[13px] leading-[1.75] text-white/70 [&_b]:font-normal [&_b]:text-white [&_b]:underline [&_b]:decoration-white/30 [&_b]:underline-offset-4"
                              dangerouslySetInnerHTML={{
                                __html: safeBody(a.body),
                              }}
                            />
                          ) : null}
                          {a.actions?.length ? (
                            <div className="mt-4 flex flex-wrap gap-2">
                              {a.actions
                                .filter((x) => x.href)
                                .map((x, k) => (
                                  <GlyphButton
                                    key={k}
                                    label={(x.label ?? "open").toLowerCase()}
                                    href={x.href}
                                    icon={x.icon}
                                  />
                                ))}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
