"use client";

import * as React from "react";
import type { ContactSection } from "../site/types";
import { ScrambleText } from "./ScrambleText";
import { Caret, GlyphButton, Rule, useClock, useCopy } from "./ui";
import { pad, DISPLAY } from "./core";

/**
 * Contact as a business card drawn in box characters: name, role and
 * affiliation in the header, then one row per channel with its own copy
 * key. The frame is real text, so it reflows with the card's width.
 */
export function GlyphContact({ contact, index }: { contact: ContactSection; index: number }) {
  const [copied, copy] = useCopy();
  const time = useClock(contact.clock?.timeZone);
  const { card } = contact;

  return (
    <section id="contact" aria-label={contact.title} className="relative scroll-mt-14 py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Rule
          label={`${pad(index)} / contact`}
          right={
            contact.status ? (
              <span className="flex items-center gap-2 text-white/70">
                <span className="glyph-pulse text-[#3ddc84]">●</span>
                {contact.status.toLowerCase()}
              </span>
            ) : null
          }
        />
        <div className="mt-5 grid items-end gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] md:gap-10">
          <h2 className="text-[clamp(40px,5.2vw,68px)] uppercase leading-[0.9] tracking-[0.01em] text-white" style={{ fontFamily: DISPLAY }}>
            {contact.title}
          </h2>
          {contact.subtitle ? (
            <p className="font-mono text-[12px] text-white/50 md:pb-2">
              <span className="text-white/25">{"// "}</span>
              {contact.subtitle}
            </p>
          ) : null}
        </div>

        <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
          {/* The card */}
          <div className="relative max-w-3xl font-mono text-[12.5px]">
            <div className="border border-white/25">
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/25 p-4 sm:p-5">
                <div>
                  <p className="text-[22px] uppercase leading-none tracking-[0.08em] text-white sm:text-[28px]">
                    <ScrambleText text={`${card.firstName} ${card.lastName}`} duration={1} />
                    <Caret className="ml-1 text-[0.8em] text-white/80" />
                  </p>
                  {card.role ? <p className="mt-2 text-white/60">{card.role}</p> : null}
                  {card.affiliation.length ? (
                    <p className="text-white/40">{card.affiliation.join(" · ")}</p>
                  ) : null}
                </div>
                {time ? (
                  <div className="text-right text-[11px] text-white/45">
                    <p className="text-[18px] tabular-nums text-white/85">{time}</p>
                    <p>{contact.clock?.city?.toLowerCase()} · local</p>
                  </div>
                ) : null}
              </div>
              <ul>
                {card.channels.map((ch, i) => {
                  const key = `${ch.label}-${i}`;
                  return (
                    <li key={key} className="group flex items-stretch border-b border-white/10 last:border-b-0">
                      <span className="hidden w-36 shrink-0 items-center border-r border-white/10 px-4 text-[10.5px] uppercase tracking-[0.16em] text-white/35 sm:flex">
                        {ch.label}
                      </span>
                      {ch.href ? (
                        <a
                          href={ch.href}
                          target={ch.href.startsWith("http") ? "_blank" : undefined}
                          rel={ch.href.startsWith("http") ? "noopener noreferrer" : undefined}
                          className="flex min-w-0 flex-1 items-center gap-2 px-4 py-2.5 text-white/85 transition-colors hover:bg-white hover:text-black"
                        >
                          <span className="text-white/30 group-hover:text-inherit">❯</span>
                          <ScrambleText text={ch.value} className="truncate" />
                        </a>
                      ) : (
                        <span className="flex min-w-0 flex-1 items-center px-4 py-2.5 text-white/85">{ch.value}</span>
                      )}
                      {ch.copy ? (
                        <button
                          type="button"
                          onClick={() => copy(key, ch.value)}
                          className="shrink-0 border-l border-white/10 px-4 text-[10.5px] uppercase tracking-[0.16em] text-white/45 transition-colors hover:bg-white hover:text-black"
                          aria-label={`Copy ${ch.label}`}
                        >
                          {copied === key ? "copied" : "copy"}
                        </button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 lg:flex-col lg:items-stretch">
            {contact.actions.map((a) => (
              <GlyphButton
                key={a.label}
                label={a.label.toLowerCase()}
                href={a.href}
                icon={a.icon}
                primary={a.primary}
                download={a.download}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/** The last line of the page. */
export function GlyphFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="relative border-t border-white/10 py-6">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 font-mono text-[11px] text-white/35 sm:px-6">
        <span>© {year} alberto rota</span>
        <span className="flex items-center gap-2">
          drawn in characters · cascadia code nf
          <Caret className="text-[9px] text-white/50" />
        </span>
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          className="hover:text-white"
        >
          ↑ top
        </a>
      </div>
    </footer>
  );
}
