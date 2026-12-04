import raw from "@/data/products.json";
import type {
  Announcement,
  Collaborator,
  ContactAction,
  ContactChannel,
  ContactLink,
  ContactSection,
  DetailBlock,
  DetailSection,
  GlyphConfig,
  GlyphWord,
  HeroConfig,
  Institution,
  Product,
  ProductAction,
  ProductDetails,
  ProductMedia,
  Rgb,
  SectionConfig,
  SectionId,
  SiteData,
  TerminalLine,
} from "./types";
import { DEFAULT_GLYPH_CONFIG } from "./glyph-words";

const VALID: SectionId[] = [
  "research",
  "workshop",
  "resources",
  "designs",
];

function isSectionId(value: unknown): value is SectionId {
  return typeof value === "string" && (VALID as string[]).includes(value);
}

function parseActions(raw: unknown): ProductAction[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return (raw as Array<Record<string, unknown>>)
    .map((a) => ({
      label: typeof a.label === "string" ? a.label : undefined,
      href: typeof a.href === "string" ? a.href : undefined,
      copy: typeof a.copy === "string" ? a.copy : undefined,
      doi: typeof a.doi === "string" ? a.doi : undefined,
      pdf: typeof a.pdf === "string" ? a.pdf : undefined,
      icon: typeof a.icon === "string" ? a.icon : undefined,
      ariaLabel: typeof a.ariaLabel === "string" ? a.ariaLabel : undefined,
    }))
    .filter((a) => a.label || a.href || a.copy || a.icon);
}

function parseCollaborators(raw: unknown): Collaborator[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list = (raw as Array<Record<string, unknown>>)
    .map((c) => ({
      name: typeof c.name === "string" ? c.name : "",
      href: typeof c.href === "string" ? c.href : undefined,
      role: typeof c.role === "string" ? c.role : undefined,
      affiliation: typeof c.affiliation === "string" ? c.affiliation : undefined,
    }))
    .filter((c) => c.name);
  return list.length ? list : undefined;
}

function parseInstitutions(raw: unknown): Institution[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list = (raw as Array<Record<string, unknown>>)
    .map((i) => ({
      name: typeof i.name === "string" ? i.name : "",
      href: typeof i.href === "string" ? i.href : undefined,
      logo: typeof i.logo === "string" ? i.logo : undefined,
    }))
    .filter((i) => i.name);
  return list.length ? list : undefined;
}

/** `{ cols, rows }` bento tile size, clamped to the 6-column grid. */
function parseBento(raw: unknown): Product["bento"] {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const int = (v: unknown, max: number) =>
    typeof v === "number" && Number.isFinite(v)
      ? Math.min(max, Math.max(1, Math.round(v)))
      : undefined;
  const cols = int(r.cols, 6);
  const rows = int(r.rows, 4);
  return cols || rows ? { cols, rows } : undefined;
}

function parseAnnouncementItem(raw: unknown): Announcement | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  if (r.enabled === false) return undefined;
  return {
    enabled: r.enabled !== false,
    accent: typeof r.accent === "string" ? r.accent : undefined,
    label: typeof r.label === "string" ? r.label : undefined,
    title: typeof r.title === "string" ? r.title : undefined,
    body: typeof r.body === "string" ? r.body : undefined,
    dates: typeof r.dates === "string" ? r.dates : undefined,
    location: typeof r.location === "string" ? r.location : undefined,
    actions: parseActions(r.actions),
    image: typeof r.image === "string" ? r.image : undefined,
    imageAlt: typeof r.imageAlt === "string" ? r.imageAlt : undefined,
    imageFit: r.imageFit === "contain" || r.imageFit === "cover" ? r.imageFit : undefined,
    imagePosition: typeof r.imagePosition === "string" ? r.imagePosition : undefined,
    imageAspect: parseAspect(r.imageAspect),
  };
}

/**
 * Normalise "1x1" / "1:1" / "1/1" into a CSS aspect-ratio ("1 / 1").
 * "auto" is kept as-is: the image's own ratio, read once it loads.
 */
/** "1/1", "1x1", "1:1", "16 / 9" → CSS aspect-ratio. Anything else is ignored. */
function parseAspect(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const m = /^\s*(\d+(?:\.\d+)?)\s*[x:/×]\s*(\d+(?:\.\d+)?)\s*$/i.exec(raw);
  if (!m || !Number(m[1]) || !Number(m[2])) return undefined;
  return `${m[1]} / ${m[2]}`;
}

function parseAnnouncements(raw: {
  announcement?: unknown;
  announcements?: unknown;
}): Announcement[] {
  if (Array.isArray(raw.announcements)) {
    return raw.announcements
      .map(parseAnnouncementItem)
      .filter((a): a is Announcement => a !== undefined);
  }
  const single = parseAnnouncementItem(raw.announcement);
  return single ? [single] : [];
}

function parseContacts(raw: unknown): ContactLink[] {
  if (!Array.isArray(raw)) return [];
  return (raw as Array<Record<string, unknown>>)
    .map((c) => ({
      id: typeof c.id === "string" ? c.id : undefined,
      label: typeof c.label === "string" ? c.label : undefined,
      href: typeof c.href === "string" ? c.href : undefined,
      icon: typeof c.icon === "string" ? c.icon : undefined,
      pinned: c.pinned === true,
    }))
    .filter((c) => c.href);
}

function parseDetailBlocks(raw: unknown): DetailBlock[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const blocks = (raw as Array<Record<string, unknown>>)
    .map((b): DetailBlock | null => {
      const type = b.type;
      if (type === "paragraph" && typeof b.text === "string" && b.text.trim()) {
        return { type: "paragraph", text: b.text };
      }
      if (type === "list" && Array.isArray(b.items)) {
        const items = b.items.filter(
          (item): item is string => typeof item === "string" && item.trim().length > 0
        );
        if (items.length === 0) return null;
        return { type: "list", items };
      }
      if (type === "image" && typeof b.src === "string" && b.src) {
        const width = typeof b.width === "number" && b.width > 0 ? b.width : undefined;
        const height = typeof b.height === "number" && b.height > 0 ? b.height : undefined;
        return {
          type: "image",
          src: b.src,
          alt: typeof b.alt === "string" ? b.alt : undefined,
          caption: typeof b.caption === "string" ? b.caption : undefined,
          width,
          height,
        };
      }
      if (type === "table" && Array.isArray(b.columns) && Array.isArray(b.rows)) {
        const columns = b.columns.map((c) => String(c));
        const rows = (b.rows as unknown[])
          .filter((r): r is unknown[] => Array.isArray(r))
          .map((r) => r.map((cell) => String(cell)));
        if (!columns.length || !rows.length) return null;
        return {
          type: "table",
          columns,
          rows,
          caption: typeof b.caption === "string" ? b.caption : undefined,
          highlightRow: typeof b.highlightRow === "number" ? b.highlightRow : undefined,
        };
      }
      return null;
    })
    .filter((b): b is DetailBlock => b !== null);
  return blocks.length ? blocks : undefined;
}

function parseDetailSections(raw: unknown): DetailSection[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const sections = (raw as Array<Record<string, unknown>>)
    .map((s): DetailSection | null => {
      const title = typeof s.title === "string" ? s.title.trim() : "";
      const blocks = parseDetailBlocks(s.blocks);
      if (!title || !blocks?.length) return null;
      return { title, blocks };
    })
    .filter((s): s is DetailSection => s !== null);
  return sections.length ? sections : undefined;
}

function parseTerminal(raw: unknown): ProductDetails["terminal"] {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.lines)) return undefined;
  const lines = (r.lines as Array<Record<string, unknown>>)
    .map((l): TerminalLine | null => {
      const text = typeof l.text === "string" ? l.text : "";
      if (!text) return null;
      const tone = l.tone;
      return {
        text,
        prompt: typeof l.prompt === "string" ? l.prompt : undefined,
        tone: tone === "cmd" || tone === "out" || tone === "note" ? tone : undefined,
      };
    })
    .filter((l): l is TerminalLine => l !== null);
  if (!lines.length) return undefined;
  return { title: typeof r.title === "string" ? r.title : undefined, lines };
}

/**
 * A glyph word is either `"TEXT"` or `{ "text": "TEXT", "hold": seconds }`.
 * Text is upper-cased: the band is cut from a caps-only face.
 */
function parseGlyphWord(raw: unknown, fallbackHold: number): GlyphWord | undefined {
  if (typeof raw === "string" && raw.trim()) {
    return { text: raw.trim().toUpperCase(), hold: fallbackHold };
  }
  if (raw && typeof raw === "object") {
    const r = raw as Record<string, unknown>;
    if (typeof r.text !== "string" || !r.text.trim()) return undefined;
    const hold = typeof r.hold === "number" && r.hold > 0 ? r.hold : fallbackHold;
    return { text: r.text.trim().toUpperCase(), hold };
  }
  return undefined;
}

function parseGlyphWords(raw: unknown, fallbackHold: number): GlyphWord[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const words = raw
    .map((w) => parseGlyphWord(w, fallbackHold))
    .filter((w): w is GlyphWord => w !== undefined);
  return words.length ? words : undefined;
}

/** "#fff", "#ff0000" or "255, 0, 0" → RGB triple; anything else is ignored. */
function parseColor(raw: unknown): Rgb | undefined {
  if (typeof raw !== "string") return undefined;
  const v = raw.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v);
  if (hex) {
    const h = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join("") : hex[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
  }
  const parts = v.replace(/^rgb\(|\)$/gi, "").split(/[\s,]+/).filter(Boolean).map(Number);
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n) && n >= 0 && n <= 255)) {
    return parts as Rgb;
  }
  return undefined;
}

/** A positive number, or the fallback. */
function positive(raw: unknown, fallback: number): number {
  return typeof raw === "number" && Number.isFinite(raw) && raw > 0 ? raw : fallback;
}

function parseGlyph(raw: unknown): GlyphConfig | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const d = DEFAULT_GLYPH_CONFIG;
  const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
  const loop = obj(r.loop);
  const colors = obj(r.colors);
  const timing = obj(r.timing);
  const t = d.timing;

  // Any part left out keeps its default.
  return {
    name: parseGlyphWord(r.name, d.name.hold) ?? d.name,
    intro: parseGlyphWords(r.intro, 2) ?? d.intro,
    topics: parseGlyphWords(r.topics, 3.2) ?? d.topics,
    loop: {
      order: loop.order === "ordered" || loop.order === "random" ? loop.order : d.loop.order,
      nameBetween:
        typeof loop.nameBetween === "boolean" ? loop.nameBetween : d.loop.nameBetween,
    },
    colors: {
      word: parseColor(colors.word) ?? d.colors.word,
      noise: parseColor(colors.noise) ?? d.colors.noise,
      decode: parseColor(colors.decode) ?? d.colors.decode,
    },
    noiseBrightness:
      typeof r.noiseBrightness === "number" && r.noiseBrightness >= 0 && r.noiseBrightness <= 1
        ? r.noiseBrightness
        : d.noiseBrightness,
    timing: {
      decodeSweep: positive(timing.decodeSweep, t.decodeSweep),
      decodeJitter:
        typeof timing.decodeJitter === "number" && timing.decodeJitter >= 0
          ? timing.decodeJitter
          : t.decodeJitter,
      decodeScramble: positive(timing.decodeScramble, t.decodeScramble),
      wordFadeHalfLife: positive(timing.wordFadeHalfLife, t.wordFadeHalfLife),
      noiseFadeHalfLife: positive(timing.noiseFadeHalfLife, t.noiseFadeHalfLife),
      noiseFlickerRate:
        typeof timing.noiseFlickerRate === "number" && timing.noiseFlickerRate >= 0
          ? timing.noiseFlickerRate
          : t.noiseFlickerRate,
      noiseFlickerLife: positive(timing.noiseFlickerLife, t.noiseFlickerLife),
      wordFlickerRate:
        typeof timing.wordFlickerRate === "number" && timing.wordFlickerRate >= 0
          ? timing.wordFlickerRate
          : t.wordFlickerRate,
      wordFlickerLife: positive(timing.wordFlickerLife, t.wordFlickerLife),
    },
  };
}

function parseHero(raw: unknown): HeroConfig | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const tagline = typeof r.tagline === "string" ? r.tagline : undefined;
  const glyph = parseGlyph(r.glyph);
  if (!tagline && !glyph) return undefined;
  return { tagline, glyph };
}

const str = (v: unknown): string | undefined =>
  typeof v === "string" && v.trim() ? v : undefined;

function parseContactChannel(raw: unknown): ContactChannel | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const value = str(r.value);
  if (!value) return undefined;
  return {
    label: str(r.label) ?? "",
    value,
    href: str(r.href),
    icon: str(r.icon),
    copy: r.copy === true,
    showClock: r.showClock === true,
  };
}

function parseContactAction(raw: unknown): ContactAction | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const label = str(r.label);
  const href = str(r.href);
  if (!label || !href) return undefined;
  return {
    label,
    href,
    icon: str(r.icon),
    primary: r.primary === true,
    download: r.download === true ? true : str(r.download),
  };
}

function parseContactSection(raw: unknown): ContactSection {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const c = (r.card && typeof r.card === "object" ? r.card : {}) as Record<string, unknown>;
  const clock = (r.clock && typeof r.clock === "object" ? r.clock : undefined) as
    | Record<string, unknown>
    | undefined;
  const list = <T,>(v: unknown, parse: (x: unknown) => T | undefined): T[] =>
    Array.isArray(v) ? v.map(parse).filter((x): x is T => x !== undefined) : [];

  return {
    title: str(r.title) ?? "Get in touch",
    subtitle: str(r.subtitle),
    status: str(r.status),
    clock:
      clock && str(clock.timeZone)
        ? { city: str(clock.city) ?? "", timeZone: clock.timeZone as string }
        : undefined,
    card: {
      firstName: str(c.firstName) ?? "",
      lastName: str(c.lastName) ?? "",
      role: str(c.role),
      affiliation: list(c.affiliation, str),
      website: str(c.website),
      channels: list(c.channels, parseContactChannel),
      alsoOnLabel: str(c.alsoOnLabel) ?? "Also on",
      qrLabel: str(c.qrLabel) ?? "Scan to save contact",
      saveContactLabel: str(c.saveContactLabel) ?? "Save contact · .vcf",
    },
    actions: list(r.actions, parseContactAction),
  };
}

/** Parse the products.json blob into a strongly-typed `SiteData`. */
export function loadSiteData(): SiteData {
  const data = raw as {
    hero?: unknown;
    announcement?: unknown;
    announcements?: unknown;
    contacts?: unknown;
    contact?: unknown;
    sections?: Partial<Record<SectionId, SectionConfig>>;
    products?: Array<Record<string, unknown>>;
  };

  const hero = parseHero(data.hero);
  const announcements = parseAnnouncements(data);
  const contacts = parseContacts(data.contacts);
  const contact = parseContactSection(data.contact);

  const sections: Partial<Record<SectionId, SectionConfig>> = {};
  for (const id of VALID) {
    const raw = data.sections?.[id] ?? {};
    sections[id] = {
      ...raw,
      cardAspect: typeof raw.cardAspect === "string" ? raw.cardAspect : undefined,
      cardFit:
        raw.cardFit === "contain" || raw.cardFit === "cover" ? raw.cardFit : undefined,
    };
  }

  const products: Product[] = (data.products ?? [])
    .map((p): Product | null => {
      const tag = isSectionId(p.tag) ? p.tag : undefined;
      if (!tag) return null;
      if (typeof p.thumbnail !== "string" || !p.thumbnail) return null;

      return {
        slug: typeof p.slug === "string" ? p.slug : undefined,
        title: typeof p.title === "string" ? p.title : "",
        subtitle: typeof p.subtitle === "string" ? p.subtitle : undefined,
        description: typeof p.description === "string" ? p.description : undefined,
        link: typeof p.link === "string" ? p.link : undefined,
        thumbnail: p.thumbnail,
        icon: typeof p.icon === "string" ? p.icon : undefined,
        accent: typeof p.accent === "string" ? p.accent : undefined,
        tech: Array.isArray(p.tech) ? (p.tech.filter((t) => typeof t === "string") as string[]) : undefined,
        meta:
          p.meta && typeof p.meta === "object"
            ? (Object.fromEntries(
                Object.entries(p.meta as Record<string, unknown>).filter(
                  ([, v]) => typeof v === "string"
                )
              ) as Record<string, string>)
            : undefined,
        collaborators: parseCollaborators(p.collaborators),
        institutions: parseInstitutions(p.institutions),
        actions: parseActions(p.actions),
        tag,
        compact: p.compact === true,
        pinned: p.pinned === true,
        linkOnly: p.linkOnly === true,
        thesis: p.thesis === true,
        chapters: Array.isArray(p.chapters)
          ? (p.chapters.filter((c) => typeof c === "string") as string[])
          : undefined,
        cardAspect: typeof p.cardAspect === "string" ? p.cardAspect : undefined,
        bento: parseBento(p.bento),
        cardFit:
          p.cardFit === "contain" || p.cardFit === "cover" ? p.cardFit : undefined,
        details:
          p.details && typeof p.details === "object"
            ? {
                body:
                  typeof (p.details as Record<string, unknown>).body === "string"
                    ? ((p.details as Record<string, unknown>).body as string)
                    : undefined,
                highlights: Array.isArray((p.details as Record<string, unknown>).highlights)
                  ? (((p.details as Record<string, unknown>).highlights as unknown[]).filter(
                      (h) => typeof h === "string"
                    ) as string[])
                  : undefined,
                sections: parseDetailSections((p.details as Record<string, unknown>).sections),
                terminal: parseTerminal((p.details as Record<string, unknown>).terminal),
                doi:
                  typeof (p.details as Record<string, unknown>).doi === "string"
                    ? ((p.details as Record<string, unknown>).doi as string)
                    : undefined,
                pdf:
                  typeof (p.details as Record<string, unknown>).pdf === "string"
                    ? ((p.details as Record<string, unknown>).pdf as string)
                    : undefined,
                citation:
                  typeof (p.details as Record<string, unknown>).citation === "string"
                    ? ((p.details as Record<string, unknown>).citation as string)
                    : undefined,
                media: Array.isArray((p.details as Record<string, unknown>).media)
                  ? (((p.details as Record<string, unknown>).media as Array<Record<string, unknown>>)
                      .map((m): ProductMedia | null => {
                        const type = m.type;
                        const src = typeof m.src === "string" ? m.src : undefined;
                        if (!src) return null;
                        if (type !== "image" && type !== "video" && type !== "embed") return null;
                        return {
                          type,
                          src,
                          caption: typeof m.caption === "string" ? m.caption : undefined,
                          alt: typeof m.alt === "string" ? m.alt : undefined,
                          poster: typeof m.poster === "string" ? m.poster : undefined,
                        };
                      })
                      .filter((m): m is ProductMedia => m !== null))
                  : undefined,
              }
            : undefined,
        detailComponent:
          typeof p.detailComponent === "string" ? p.detailComponent : undefined,
      };
    })
    .filter((p): p is Product => p !== null);

  return { hero, announcements, sections, products, contacts, contact };
}

export function bySection(products: Product[]): Record<SectionId, Product[]> {
  const grouped: Record<SectionId, Product[]> = {
    research: [],
    workshop: [],
    resources: [],
    designs: [],
  };
  for (const p of products) {
    if (p.tag) grouped[p.tag].push(p);
  }
  return grouped;
}

export function orderedSections(
  sections: Partial<Record<SectionId, SectionConfig>>
): SectionId[] {
  return VALID.slice().sort((a, b) => {
    const oa = sections[a]?.order ?? 99;
    const ob = sections[b]?.order ?? 99;
    return oa - ob;
  });
}

export const SECTION_FALLBACK_TITLES: Record<SectionId, string> = {
  research: "Research",
  workshop: "The Workshop",
  resources: "Profiles & Links",
  designs: "Designs",
};
