"use client";

import * as React from "react";
import { GlyphField } from "../site/GlyphField";
import type { ContactLink, GlyphConfig, Product } from "../site/types";
import { ScrambleText } from "./ScrambleText";
import { GlyphButton, Spinner, useCopy } from "./ui";
import { scrollToId } from "./core";

const CURL = "curl -L albertorota.dev";

/**
 * The hero is the original glyph field, given the whole first screen. Every
 * line under the name types itself in, and the links are bracket buttons.
 */
export function GlyphHero({
  tagline,
  glyph,
  pinned,
  contacts,
  email,
  location,
}: {
  tagline: string;
  glyph?: GlyphConfig;
  pinned: Product[];
  contacts: ContactLink[];
  email?: string;
  location?: string;
}) {
  const nameRef = React.useRef<HTMLHeadingElement | null>(null);
  const [copied, copy] = useCopy();

  const links = [
    ...contacts.map((c) => ({ key: c.id ?? c.href ?? "", label: (c.label ?? c.id ?? "").toLowerCase(), href: c.href as string })),
    ...pinned.map((p) => ({ key: p.slug ?? p.title, label: p.title.toLowerCase(), href: p.link as string })),
  ];

  return (
    <section id="top" aria-label="Introduction" className="relative isolate flex min-h-[100svh] flex-col overflow-hidden">
      <GlyphField className="pointer-events-none absolute inset-0 -z-10" targetRef={nameRef} config={glyph} />

      <div className="relative mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center px-4 pb-16 pt-24 text-center sm:px-6">
        <h1 ref={nameRef} className="h-[clamp(84px,11vw,150px)] w-full">
          <span className="sr-only">Alberto Rota</span>
        </h1>

        <ScrambleText
          as="p"
          text={tagline}
          trigger="mount"
          delay={0.5}
          duration={1.4}
          hover={false}
          className="mt-6 max-w-2xl font-mono text-[13px] leading-relaxed text-white/70 sm:text-sm"
        />

        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 font-mono text-[11.5px] text-white/45">
          {location ? (
            <span>
              <span className="text-white/25">loc </span>
              <ScrambleText text={location} trigger="mount" delay={0.9} />
            </span>
          ) : null}
          {email ? (
            <a href={`mailto:${email}`} className="hover:text-white">
              <span className="text-white/25">mail </span>
              <ScrambleText text={email} trigger="mount" delay={1.0} />
            </a>
          ) : null}
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
          <GlyphButton
            primary
            label="view work"
            icon={<span>↓</span>}
            href="#research"
            onClick={(e) => {
              e.preventDefault();
              scrollToId("research");
            }}
          />
          <GlyphButton label="cv.pdf" icon={<span>↓</span>} href="/pdfs/CV_Alberto_Rota.pdf" download />
          {links.map((l) => (
            <GlyphButton key={l.key} label={l.label} href={l.href} />
          ))}
        </div>

        <button
          type="button"
          onClick={() => copy("curl", CURL)}
          className="group mt-5 inline-flex items-center gap-2 border border-dashed border-white/20 px-3 py-1.5 font-mono text-[12px] text-white/70 transition-colors hover:border-white/60 hover:text-white"
          aria-label="Copy the curl command"
        >
          <span className="text-white/35">$</span>
          <span>{CURL}</span>
          <span className="ml-1 text-white/40 group-hover:text-white">{copied === "curl" ? "■ copied" : "◫"}</span>
        </button>
      </div>

      <button
        type="button"
        onClick={() => scrollToId("log")}
        className="mx-auto mb-6 flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.24em] text-white/35 transition-colors hover:text-white"
      >
        <Spinner frames={["⠁", "⠂", "⠄", "⡀", "⢀", "⠠", "⠐", "⠈"]} interval={110} />
        scroll
        <span aria-hidden>↓</span>
      </button>
    </section>
  );
}
