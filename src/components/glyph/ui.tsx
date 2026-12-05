"use client";

import * as React from "react";
import { Icon } from "../site/Icon";
import { ScrambleText } from "./ScrambleText";
import { prefersReducedMotion } from "./core";

/**
 * Small pieces of the glyph UI: bracket buttons, box-drawing rules, corner
 * ticks and a braille spinner. Everything is mono and square-cornered; the
 * only fills are hard inverse video, swept in cell by cell.
 */

const btnBase =
  "group/btn relative inline-flex h-9 items-center gap-2 overflow-hidden border px-3 font-mono text-[12px] uppercase tracking-[0.14em] leading-none transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-white";

/**
 * `[ label ]`. Hover sweeps an inverse fill across it and the label re-decodes.
 */
export function GlyphButton({
  href,
  onClick,
  children,
  label,
  icon,
  primary,
  download,
  external,
  className = "",
  title,
}: {
  href?: string;
  onClick?: (e: React.MouseEvent) => void;
  children?: React.ReactNode;
  label: string;
  /** A Lucide icon name or image path (as in products.json), or a node. */
  icon?: React.ReactNode;
  primary?: boolean;
  download?: boolean | string;
  external?: boolean;
  className?: string;
  title?: string;
}) {
  const ext = external ?? (href ? /^https?:/.test(href) : false);
  const cls = `${btnBase} ${
    primary ? "border-white bg-white text-black" : "border-white/30 text-white/85 hover:border-white"
  } ${className}`;
  const inner = (
    <>
      <span
        aria-hidden
        className={`absolute inset-0 origin-left scale-x-0 transition-transform duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] group-hover/btn:scale-x-100 ${
          primary ? "bg-black" : "bg-white"
        }`}
      />
      <span className="relative z-10 inline-flex items-center gap-2 mix-blend-difference text-white">
        <span aria-hidden className="text-white/60">[</span>
        {icon ? (
          <span aria-hidden className="inline-flex shrink-0">
            {typeof icon === "string" ? <Icon name={icon} size={14} className="h-3.5 w-3.5" /> : icon}
          </span>
        ) : null}
        <ScrambleText text={label} trigger="none" duration={0.4} />
        {children}
        {ext ? <span aria-hidden>↗</span> : null}
        <span aria-hidden className="text-white/60">]</span>
      </span>
    </>
  );
  if (href) {
    return (
      <a
        href={href}
        onClick={onClick}
        title={title}
        className={cls}
        {...(ext ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        {...(download ? { download: download === true ? "" : download } : {})}
      >
        {inner}
      </a>
    );
  }
  return (
    <button type="button" onClick={onClick} title={title} className={cls}>
      {inner}
    </button>
  );
}

/** A horizontal rule drawn in box characters, with an optional label set into it. */
export function Rule({
  label,
  right,
  className = "",
  char = "─",
}: {
  label?: React.ReactNode;
  right?: React.ReactNode;
  className?: string;
  char?: string;
}) {
  return (
    <div className={`flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-white/40 ${className}`}>
      {label ? (
        <>
          <span aria-hidden>{char}{char}</span>
          <span className="shrink-0 text-white/70">{label}</span>
        </>
      ) : null}
      <span aria-hidden className="min-w-0 flex-1 overflow-hidden whitespace-nowrap text-white/20">
        {char.repeat(400)}
      </span>
      {right ? <span className="shrink-0">{right}</span> : null}
    </div>
  );
}

/**
 * Box-drawing corners on a hovered card. They sit just outside the card and
 * slide in to its corners when the `group` around them is hovered.
 */
export function Corners({ className = "" }: { className?: string }) {
  const c = `pointer-events-none absolute font-mono text-[13px] leading-none text-white opacity-0 transition-all duration-200 group-hover:opacity-100 ${className}`;
  return (
    <>
      <span aria-hidden className={`${c} -left-1.5 -top-2 group-hover:-left-1 group-hover:-top-1.5`}>┌</span>
      <span aria-hidden className={`${c} -right-1.5 -top-2 group-hover:-right-1 group-hover:-top-1.5`}>┐</span>
      <span aria-hidden className={`${c} -bottom-2 -left-1.5 group-hover:-bottom-1.5 group-hover:-left-1`}>└</span>
      <span aria-hidden className={`${c} -bottom-2 -right-1.5 group-hover:-bottom-1.5 group-hover:-right-1`}>┘</span>
    </>
  );
}

const SPIN = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

/** A braille spinner, the way a CLI says "still working". */
export function Spinner({ className = "", frames = SPIN, interval = 80 }: { className?: string; frames?: string[]; interval?: number }) {
  const ref = React.useRef<HTMLSpanElement | null>(null);
  React.useEffect(() => {
    if (prefersReducedMotion()) return;
    let i = 0;
    const id = window.setInterval(() => {
      i = (i + 1) % frames.length;
      if (ref.current) ref.current.textContent = frames[i];
    }, interval);
    return () => window.clearInterval(id);
  }, [frames, interval]);
  return (
    <span ref={ref} aria-hidden className={`inline-block font-mono ${className}`}>
      {frames[0]}
    </span>
  );
}

/** A block caret that blinks in hard steps. */
export function Caret({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`glyph-caret inline-block font-mono ${className}`}>█</span>;
}

/** "HH:MM TZ" in a time zone, refreshed every 20 s. Empty on the server. */
export function useClock(timeZone?: string): string {
  const [label, setLabel] = React.useState("");
  React.useEffect(() => {
    if (!timeZone) return;
    const tick = () => {
      try {
        const parts = new Intl.DateTimeFormat("en-GB", {
          timeZone,
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
          timeZoneName: "short",
        }).formatToParts(new Date());
        const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
        setLabel(`${get("hour")}:${get("minute")} ${get("timeZoneName")}`.trim());
      } catch {
        setLabel("");
      }
    };
    tick();
    const id = window.setInterval(tick, 20_000);
    return () => window.clearInterval(id);
  }, [timeZone]);
  return label;
}

/** Copy `text`, report back for a moment. */
export function useCopy(): [string | null, (key: string, text: string) => void] {
  const [copied, setCopied] = React.useState<string | null>(null);
  const timer = React.useRef(0);
  const copy = React.useCallback((key: string, text: string) => {
    navigator.clipboard?.writeText(text).then(
      () => {
        setCopied(key);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setCopied(null), 1600);
      },
      () => {}
    );
  }, []);
  return [copied, copy];
}
