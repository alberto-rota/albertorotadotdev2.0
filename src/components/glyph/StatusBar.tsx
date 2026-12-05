"use client";

import * as React from "react";
import { motion } from "motion/react";
import { ScrambleText } from "./ScrambleText";
import { Caret, useClock } from "./ui";
import { pad, scrollToId } from "./core";

export type Tab = { id: string; label: string };

/**
 * The navigation, as a terminal multiplexer's status line: numbered windows
 * on the left, the one in view in inverse video, and a scroll readout and a
 * clock on the right. Number keys jump between windows.
 */
export function StatusBar({
  tabs,
  clockZone,
  clockCity,
}: {
  tabs: Tab[];
  clockZone?: string;
  clockCity?: string;
}) {
  const [active, setActive] = React.useState<string | null>(null);
  const pctRef = React.useRef<HTMLSpanElement | null>(null);
  const barRef = React.useRef<HTMLSpanElement | null>(null);
  const clock = useClock(clockZone);

  // Scroll spy: the section crossing the upper middle of the viewport.
  React.useEffect(() => {
    const els = tabs.map((t) => document.getElementById(t.id)).filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target.id);
      },
      { rootMargin: "-35% 0px -60% 0px" }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [tabs]);

  // Scroll readout and a progress bar of block characters.
  React.useEffect(() => {
    const BAR = 10;
    const on = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      if (pctRef.current) pctRef.current.textContent = `${pad(Math.round(p * 100), 3)}%`;
      if (barRef.current) {
        const full = p * BAR;
        const n = Math.floor(full);
        const part = full - n;
        const partial = part > 0.66 ? "▓" : part > 0.33 ? "▒" : part > 0.05 ? "░" : "";
        barRef.current.textContent = ("█".repeat(n) + partial).padEnd(BAR, "·");
      }
      if (window.scrollY < 80) setActive(null);
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => {
      window.removeEventListener("scroll", on);
      window.removeEventListener("resize", on);
    };
  }, []);

  // 1…n jump to a window, 0 back to the top.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName))) return;
      if (document.body.dataset.glyphDetail === "open") return;
      if (e.key === "0") window.scrollTo({ top: 0, behavior: "smooth" });
      const n = Number(e.key);
      if (n >= 1 && n <= tabs.length) scrollToId(tabs[n - 1].id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tabs]);

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-white/10 bg-black/85 backdrop-blur-sm">
      <nav
        aria-label="Sections"
        className="mx-auto flex h-9 max-w-[1400px] items-stretch font-mono text-[11.5px] tracking-[0.06em] text-white/60"
      >
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          className="flex shrink-0 items-center gap-2 bg-white px-3 text-black"
        >
          <span aria-hidden>◆</span>
          <ScrambleText text="alberto.rota" trigger="mount" duration={0.9} />
        </a>
        <span aria-hidden className="mr-2 w-[10px] shrink-0 self-stretch bg-white [clip-path:polygon(0_0,100%_50%,0_100%)]" />

        <ul className="no-scrollbar flex min-w-0 flex-1 items-stretch overflow-x-auto">
          {tabs.map((t, i) => {
            const on = active === t.id;
            return (
              <li key={t.id} className="flex">
                <a
                  href={`#${t.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToId(t.id);
                  }}
                  aria-current={on ? "true" : undefined}
                  className={`relative flex items-center gap-1.5 whitespace-nowrap px-2.5 transition-colors duration-300 sm:px-3 ${
                    on ? "text-black" : "hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {on ? (
                    <motion.span
                      layoutId="status-tab"
                      aria-hidden
                      className="absolute inset-0 bg-white/90"
                      transition={{ type: "spring", stiffness: 380, damping: 34 }}
                    />
                  ) : null}
                  <span className={`relative ${on ? "text-black/50" : "text-white/40"}`}>
                    {i + 1}
                    <span className={on ? "" : "max-sm:hidden"}>:</span>
                  </span>
                  {/* On phones only the current tab spells its name; the rest show their number. */}
                  <ScrambleText text={t.label} trigger="mount" delay={0.15 + i * 0.08} className={`relative ${on ? "" : "max-sm:hidden"}`} />
                  <span aria-hidden className={`relative ${on ? "" : "opacity-0 max-sm:hidden"}`}>*</span>
                </a>
              </li>
            );
          })}
        </ul>

        <div className="hidden shrink-0 items-center gap-3 pl-3 md:flex">
          <span className="flex items-center gap-2" title="Scrolled">
            <span ref={barRef} aria-hidden className="text-white/45">··········</span>
            <span ref={pctRef} className="tabular-nums text-white/80">000%</span>
          </span>
          {clock ? (
            <>
              <span aria-hidden className="-mr-3 w-[10px] shrink-0 self-stretch bg-white/10 [clip-path:polygon(100%_0,0_50%,100%_100%)]" />
              <span className="flex h-full items-center gap-1.5 bg-white/10 px-3 text-white/85">
                {clockCity ? <span className="text-white/45">{clockCity.toLowerCase()}</span> : null}
                {clock}
              </span>
            </>
          ) : null}
        </div>
        <span className="flex items-center px-2 md:hidden">
          <Caret className="text-[10px] text-white/80" />
        </span>
      </nav>
    </header>
  );
}
