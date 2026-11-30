"use client";

import * as React from "react";
import { motion } from "motion/react";
import type { ContactSection, Product } from "./types";
import { glassBtn, glassBtnPrimary } from "./button-styles";
import { BusinessCard, canTilt } from "./BusinessCard";
import { Icon } from "./Icon";

/** Comparable form of a URL: no scheme, no "www.", no trailing slash. */
function normalizeUrl(href: string): string {
  return href
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/+$/, "");
}

/** "HH:MM TZ" in the given IANA time zone, refreshed every 30 s. */
function useLocalClock(timeZone?: string) {
  const [label, setLabel] = React.useState<string>("");

  React.useEffect(() => {
    if (!timeZone) return;
    const fmt = () => {
      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone,
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZoneName: "short",
      }).formatToParts(new Date());
      const hour = parts.find((p) => p.type === "hour")?.value ?? "";
      const minute = parts.find((p) => p.type === "minute")?.value ?? "";
      const tz = parts.find((p) => p.type === "timeZoneName")?.value ?? "";
      return `${hour}:${minute} ${tz}`.trim();
    };
    const tick = () => {
      try {
        setLabel(fmt());
      } catch {
        setLabel(""); // invalid time zone in products.json
      }
    };
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, [timeZone]);

  return label;
}

export function Contact({
  contact,
  profiles = [],
}: {
  contact: ContactSection;
  profiles?: Product[];
}) {
  const stageRef = React.useRef<HTMLElement | null>(null);
  const localTime = useLocalClock(contact.clock?.timeZone);

  // The back of the card lists the remaining profiles: drop any already on the front.
  const frontLinks = new Set(
    contact.card.channels.flatMap((c) => (c.href ? [normalizeUrl(c.href)] : []))
  );
  const profileLinks = profiles.filter(
    (p) => p.link && p.link !== "#" && !frontLinks.has(normalizeUrl(p.link))
  );

  React.useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    if (!canTilt()) return;

    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * 100;
      const y = ((e.clientY - r.top) / r.height) * 100;
      el.style.setProperty("--mx", `${x.toFixed(2)}%`);
      el.style.setProperty("--my", `${y.toFixed(2)}%`);
    };
    el.addEventListener("pointermove", onMove, { passive: true });
    return () => el.removeEventListener("pointermove", onMove);
  }, []);

  return (
    <section
      ref={stageRef}
      id="contact"
      aria-label={contact.title}
      className="contact-stage relative pt-16 sm:pt-24 scroll-mt-24"
    >
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute inset-0 bg-grid opacity-60" />
        <div className="contact-glow absolute inset-0" />
      </div>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent"
      />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <motion.p
              initial={{ opacity: 0, y: 8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-15%" }}
              transition={{ duration: 0.45 }}
              className="flex items-center gap-2 text-[10px] uppercase tracking-[0.28em] text-white/50"
              style={{ fontFamily: "var(--font-mono)" }}
            >
              {/* <span className="text-emerald-400/90">$</span>
              contact --open
              <span
                aria-hidden
                className="contact-cursor inline-block h-3 w-1.5 translate-y-px bg-white"
              /> */}
            </motion.p>

            <h2 className="mt-2 pl-[0.06em] font-display tracking-[0.04em] uppercase text-4xl sm:text-5xl md:text-7xl leading-[0.9]">
              {contact.title.split("").map((ch, i) => (
                <motion.span
                  key={`${ch}-${i}`}
                  initial={{ opacity: 0, y: 22 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-15%" }}
                  transition={{ duration: 0.45, delay: 0.04 + i * 0.028 }}
                  className="inline-block"
                >
                  {ch === " " ? "\u00a0" : ch}
                </motion.span>
              ))}
            </h2>

            {contact.subtitle ? (
              <motion.p
                initial={{ opacity: 0, y: 8 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-15%" }}
                transition={{ duration: 0.5, delay: 0.22 }}
                className="mt-3 text-sm sm:text-base text-white/60 max-w-xl"
                style={{ fontFamily: "var(--font-body)" }}
              >
                {contact.subtitle}
              </motion.p>
            ) : null}
          </div>

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-15%" }}
            transition={{ duration: 0.5, delay: 0.18 }}
            className="flex shrink-0 flex-col items-start sm:items-end gap-1.5"
          >
            {contact.status ? (
              <span
                className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 text-[10px] uppercase tracking-[0.22em] text-white/75"
                style={{ fontFamily: "var(--font-body)" }}
              >
                <span aria-hidden className="relative flex h-2 w-2">
                  <span className="contact-dot absolute inset-0 rounded-full bg-emerald-400" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                </span>
                {contact.status}
              </span>
            ) : null}
            {contact.clock ? (
              localTime ? (
                <span
                  className="text-[11px] text-white/45 tabular-nums"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  {contact.clock.city ? `${contact.clock.city} · ` : ""}
                  {localTime}
                </span>
              ) : (
                <span className="h-4" />
              )
            ) : null}
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 40, rotateX: 22 }}
          whileInView={{ opacity: 1, y: 0, rotateX: 0 }}
          viewport={{ once: true, margin: "-10%" }}
          transition={{ duration: 0.9, ease: [0.2, 0.7, 0.2, 1] }}
          style={{ transformPerspective: 1600 }}
          className="mt-10 sm:mt-14"
        >
          <BusinessCard card={contact.card} clockLabel={localTime} profiles={profileLinks} />
        </motion.div>

        {contact.actions.length > 0 ? (
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {contact.actions.map((a) => (
              <a
                key={`${a.label}-${a.href}`}
                href={a.href}
                download={a.download === true ? "" : a.download || undefined}
                target={/^https?:/.test(a.href) ? "_blank" : undefined}
                rel={/^https?:/.test(a.href) ? "noopener noreferrer" : undefined}
                data-cursor="hover"
                className={
                  a.primary
                    ? `inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium uppercase tracking-[0.14em] ${glassBtnPrimary}`
                    : `inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium uppercase tracking-[0.14em] text-white/85 hover:text-white hover:border-white/25 ${glassBtn}`
                }
              >
                {a.icon ? <Icon name={a.icon} size={16} className="h-4 w-4" /> : null}
                {a.label}
              </a>
            ))}
          </div>
        ) : null}
      </div>

      <Footer />
    </section>
  );
}

function Footer() {
  return (
    <footer className="mt-20 border-t border-white/8 pt-6 pb-6">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div
          className="text-xs text-white/40 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4"
          style={{ fontFamily: "var(--font-body)" }}
        >
          <span>© {new Date().getFullYear()} Alberto Rota</span>
          <nav aria-label="Footer" className="flex flex-wrap gap-3 text-white/55">
            <a href="/#research" className="hover:text-white">Research</a>
            <a href="/#workshop" className="hover:text-white">Workshop</a>
            <a href="/#contact" className="hover:text-white">Contact</a>
            <a href="/sitemap.xml" className="hover:text-white">Sitemap</a>
          </nav>
        </div>
        <div
          className="text-[10px] uppercase tracking-[0.24em] text-white/35"
          style={{ fontFamily: "var(--font-mono)" }}
        >
          $ curl -L albertorota.dev
        </div>
      </div>
    </footer>
  );
}
