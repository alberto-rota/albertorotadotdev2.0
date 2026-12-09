"use client";

import * as React from "react";
import { GlyphField } from "../site/GlyphField";
import type { ContactLink, GlyphConfig, Product } from "../site/types";
import { ScrambleText } from "./ScrambleText";
import { GlyphButton, useCopy } from "./ui";
import { scrollToId } from "./core";

const CURL = "curl -L albertorota.dev";

/**
 * The hero is the original glyph field behind the name, kept short so the
 * news log shows on the first screen. Every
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
    ...contacts.map((c) => ({ key: c.id ?? c.href ?? "", label: (c.label ?? c.id ?? "").toLowerCase(), href: c.href as string, icon: c.icon })),
    ...pinned.map((p) => ({ key: p.slug ?? p.title, label: p.title.toLowerCase(), href: p.link as string, icon: p.icon ?? p.thumbnail })),
  ];

  return (
    <section id="top" aria-label="Introduction" className="relative isolate flex flex-col overflow-hidden">
      <GlyphField className="pointer-events-none absolute inset-0 -z-10" targetRef={nameRef} config={glyph} />

      <div className="relative mx-auto flex w-full max-w-6xl flex-col items-center justify-center px-4 pb-6 pt-20 text-center sm:px-6 sm:pt-24">
        <h1 ref={nameRef} className="h-[clamp(70px,8vw,110px)] w-full">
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
            icon="ArrowDown"
            href="#research"
            onClick={(e) => {
              e.preventDefault();
              scrollToId("research");
            }}
          />
          <GlyphButton label="cv.pdf" icon="FileDown" href="/pdfs/CV_Alberto_Rota.pdf" download />
          {links.map((l) => (
            <GlyphButton key={l.key} label={l.label} href={l.href} icon={l.icon} />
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

    </section>
  );
}
