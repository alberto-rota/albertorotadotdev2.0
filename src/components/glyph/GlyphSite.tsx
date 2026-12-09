"use client";

import * as React from "react";
import { AnimatePresence } from "motion/react";
import { GlyphBurst, type BurstHandle } from "./GlyphBurst";
import {
  loadSiteData,
  bySection,
  orderedSections,
  SECTION_FALLBACK_TITLES,
} from "../site/data";
import { CustomScrollbar } from "../site/CustomScrollbar";
import type { Product, SectionId } from "../site/types";
import { DecodeColor, DECODE_RGB } from "./core";
import { GlyphBackdrop } from "./GlyphBackdrop";
import { StatusBar, type Tab } from "./StatusBar";
import { GlyphHero } from "./GlyphHero";
import { GlyphLog } from "./GlyphLog";
import { GlyphSection, GlyphProfiles, type OpenDetail } from "./GlyphSection";
import { GlyphContact, GlyphFooter } from "./GlyphContact";
import { GlyphDetail } from "./GlyphDetail";
import { GlyphThesis } from "./GlyphThesis";

const data = loadSiteData();
// The thesis renders as its own panel under the research row, not as a card.
const thesis =
  data.products.find((p) => p.thesis && p.tag === "research") ?? null;
const chapters = (thesis?.chapters ?? [])
  .map((slug) => data.products.find((p) => p.slug === slug))
  .filter((p): p is Product => !!p);
const grouped = bySection(data.products.filter((p) => p !== thesis));
const order = orderedSections(data.sections).filter(
  (id): id is Exclude<SectionId, "resources"> =>
    id !== "resources" && grouped[id].length > 0,
);
const pinned = data.products.filter(
  (p) => p.pinned && p.link && p.link !== "#",
);
const pinnedContacts = data.contacts.filter((c) => c.pinned && c.href);
/** Products that open a detail view, in page order, for prev / next. */
/** Marks the history entry `open` pushes for a detail view. */
const DETAIL_STATE = { glyphDetail: true };
const browsable = order.flatMap((id) => [
  ...grouped[id].filter((p) => !p.linkOnly),
  ...(id === "research" && thesis ? [thesis] : []),
]);

const glyph = data.hero?.glyph;
const decodeRgb = glyph?.colors.decode ?? DECODE_RGB;
const email = data.contact.card.channels.find((c) =>
  c.href?.startsWith("mailto:"),
)?.value;
const location = data.contact.card.channels.find((c) => c.showClock)?.value;

/**
 * The whole site, made of characters: every heading is cut from glyphs,
 * every picture is drawn in them, the cursor is a caret on their grid, and
 * opening anything decodes the screen into it. Same data as the regular
 * page (`products.json`), different medium.
 */
export function GlyphSite() {
  const [active, setActive] = React.useState<Product | null>(null);

  const tabs: Tab[] = React.useMemo(
    () => [
      { id: "log", label: "news" },
      ...order.map((id) => ({
        id,
        label: (id === "workshop" ? "workshop" : id).toLowerCase(),
      })),
      { id: "contact", label: "contact" },
    ],
    [],
  );

  const burst = React.useRef<BurstHandle | null>(null);

  const open: OpenDetail = React.useCallback((p, origin) => {
    burst.current?.run(origin);
    setActive(p);
    // Its own history entry, so the browser's back button (and swipe-back)
    // closes the detail instead of leaving the site.
    if (p.slug) history.pushState(DETAIL_STATE, "", `#${p.slug}`);
  }, []);

  const finishClose = React.useCallback(() => {
    setActive((cur) => {
      // Land back on the card that was open.
      if (cur?.slug) {
        requestAnimationFrame(() => {
          const el = document.getElementById(cur.slug as string);
          if (el) {
            const r = el.getBoundingClientRect();
            if (r.top < 60 || r.bottom > window.innerHeight) {
              window.scrollTo({ top: window.scrollY + r.top - 96 });
            }
          }
        });
      }
      return null;
    });
  }, []);

  const close = React.useCallback(() => {
    // Opened from the page: step back over the entry `open` pushed; the
    // popstate listener below then closes. Opened by a deep link: there is
    // no entry of ours to go back to, so just drop the hash.
    if (history.state?.glyphDetail) {
      history.back();
      return;
    }
    finishClose();
    history.replaceState(null, "", window.location.pathname + window.location.search);
  }, [finishClose]);

  React.useEffect(() => {
    const onPop = () => {
      if (!history.state?.glyphDetail) finishClose();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [finishClose]);

  const step = React.useCallback(
    (dir: -1 | 1) => {
      if (!active) return;
      const i = browsable.indexOf(active);
      const next = browsable[(i + dir + browsable.length) % browsable.length];
      burst.current?.run({ x: dir > 0 ? window.innerWidth : 0, y: window.innerHeight / 2 });
      setActive(next);
      if (next.slug) history.replaceState(history.state, "", `#${next.slug}`);
    },
    [active],
  );

  // Deep links: #slug opens that product.
  React.useEffect(() => {
    const apply = () => {
      const slug = window.location.hash.replace(/^#/, "");
      if (!slug) return;
      const p = browsable.find((x) => x.slug === slug);
      if (p) setActive(p);
    };
    apply();
    window.addEventListener("hashchange", apply);
    return () => window.removeEventListener("hashchange", apply);
  }, []);

  const position = active
    ? { index: Math.max(0, browsable.indexOf(active)), total: browsable.length }
    : { index: 0, total: 0 };

  const n = order.length;
  return (
    <DecodeColor.Provider value={decodeRgb}>
      <GlyphBackdrop />
      <CustomScrollbar insetTop={48} />
      <StatusBar tabs={tabs} />

      <div className="relative z-10">
        <GlyphHero
          tagline={data.hero?.tagline ?? ""}
          glyph={glyph}
          pinned={pinned}
          contacts={pinnedContacts}
          email={email}
          location={location}
        />

        <main>
          <GlyphLog items={data.announcements} />
          {order.map((id, i) => {
            const cfg = data.sections[id] ?? {};
            return (
              <GlyphSection
                key={id}
                id={id}
                index={i + 1}
                title={cfg.title ?? SECTION_FALLBACK_TITLES[id]}
                subtitle={cfg.subtitle}
                products={grouped[id]}
                onOpen={open}
                after={
                  id === "research" && thesis ? (
                    <GlyphThesis product={thesis} chapters={chapters} onOpen={open} />
                  ) : undefined
                }
              />
            );
          })}
          <div className="py-6">
            <GlyphProfiles products={grouped.resources} index={n + 1} />
          </div>
          <GlyphContact contact={data.contact} index={n + 2} />
        </main>
        <GlyphFooter />
      </div>

      <AnimatePresence>
        {active ? (
          <GlyphDetail
            key="detail"
            product={active}
            position={position}
            onClose={close}
            onStep={step}
          />
        ) : null}
      </AnimatePresence>
      <GlyphBurst ref={burst} />
    </DecodeColor.Provider>
  );
}
