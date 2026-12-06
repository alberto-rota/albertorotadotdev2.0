"use client";

import * as React from "react";
import { DECODE, GLYPHS, pick, prefersReducedMotion, rgba, useDecodeColor } from "./core";

type Trigger = "view" | "mount" | "none";

function escape(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * Text that decodes into place: a front runs left to right, every character
 * ahead of it cycling through glyphs in the decode colour before it lands on
 * its letter. By default it only runs, quickly, when the pointer enters the
 * nearest link or button; "mount" (top of page) and "view" are opt-in so the
 * page doesn't flicker with glyphs on every scroll.
 *
 * The real text is server rendered and kept in `aria-label`, so the effect is
 * pure decoration: no layout jump in the mono face, nothing for a screen
 * reader to trip over.
 */
export function ScrambleText({
  text,
  as: Tag = "span",
  className,
  style,
  trigger = "none",
  hover = true,
  duration = 0.7,
  delay = 0,
  hidden = true,
}: {
  text: string;
  as?: React.ElementType;
  className?: string;
  style?: React.CSSProperties;
  trigger?: Trigger;
  /** Re-run on pointer enter of the closest interactive ancestor. */
  hover?: boolean;
  duration?: number;
  delay?: number;
  /** Characters the front hasn't reached yet are blank rather than shown. */
  hidden?: boolean;
}) {
  const ref = React.useRef<HTMLSpanElement | null>(null);
  const decode = useDecodeColor();

  React.useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;
    const color = rgba(decode, 0.95);
    const chars = Array.from(text);
    let raf = 0;
    let timer = 0;

    const run = (dur: number, blankAhead: boolean) => {
      cancelAnimationFrame(raf);
      const n = Math.max(1, chars.length);
      // Each character settles at its own time along the sweep, with jitter.
      const settle = chars.map((_, i) => (i / n) * dur * 0.75 + Math.random() * dur * 0.25);
      const window = Math.min(0.28, dur * 0.45);
      const t0 = performance.now();
      let lastSwap = 0;
      let glyphs = chars.map(() => pick(GLYPHS));
      const step = (now: number) => {
        const t = (now - t0) / 1000;
        if (now - lastSwap > 45) {
          glyphs = chars.map((c, i) => (Math.random() < 0.5 ? pick(DECODE) : glyphs[i] ?? c));
          lastSwap = now;
        }
        let html = "";
        let done = true;
        for (let i = 0; i < chars.length; i++) {
          const c = chars[i];
          if (t >= settle[i] || c === " ") {
            html += escape(c);
            continue;
          }
          done = false;
          if (blankAhead && t < settle[i] - window) html += c === "\n" ? c : " ";
          else html += `<span style="color:${color}">${escape(glyphs[i])}</span>`;
        }
        el.innerHTML = html;
        if (!done) raf = requestAnimationFrame(step);
        else el.textContent = text;
      };
      raf = requestAnimationFrame(step);
    };

    let io: IntersectionObserver | null = null;
    if (trigger === "mount") {
      if (hidden) el.textContent = text.replace(/[^\s]/g, " ");
      timer = window.setTimeout(() => run(duration, hidden), delay * 1000);
    } else if (trigger === "view") {
      if (hidden) el.textContent = text.replace(/[^\s]/g, " ");
      io = new IntersectionObserver(
        ([e]) => {
          if (!e.isIntersecting) return;
          io?.disconnect();
          timer = window.setTimeout(() => run(duration, hidden), delay * 1000);
        },
        { threshold: 0.2 }
      );
      io.observe(el);
    }

    const host = hover
      ? (el.closest("a, button, [data-scramble-host]") as HTMLElement | null)
      : null;
    const onEnter = () => run(Math.min(0.45, duration), false);
    host?.addEventListener("pointerenter", onEnter);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      io?.disconnect();
      host?.removeEventListener("pointerenter", onEnter);
      el.textContent = text;
    };
  }, [text, trigger, hover, duration, delay, hidden, decode]);

  return (
    <Tag className={className} style={style} aria-label={text}>
      <span ref={ref} aria-hidden>
        {text}
      </span>
    </Tag>
  );
}
