"use client";

import * as React from "react";
import NextImage from "next/image";
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "motion/react";
import { QRCodeSVG } from "qrcode.react";
import { ArrowUpRight, Check, Copy, RotateCw, UserPlus } from "lucide-react";
import type { ContactSection, Product } from "./types";
import { Icon } from "./Icon";
import { cn, shouldBypassImageOptimization } from "@/lib/utils";

type CardContent = ContactSection["card"];

/** Escape a vCard property value (RFC 6350 §3.4). */
function vEscape(v: string): string {
  return v.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
}

/**
 * vCard 3.0 built from the card's own fields: name, role + affiliation, every
 * mailto: channel and the website. Encoded in the QR code and served by the
 * "save contact" row, so it always matches what the card shows.
 */
function buildVCard(card: CardContent): string {
  const fullName = `${card.firstName} ${card.lastName}`.trim();
  const org = card.affiliation.at(-1);
  const title = [card.role, ...card.affiliation.slice(0, -1)].filter(Boolean).join(", ");
  const emails = card.channels
    .map((c) => c.href)
    .filter((h): h is string => !!h && h.startsWith("mailto:"))
    .map((h) => h.slice("mailto:".length).split("?")[0]);
  const url = card.website
    ? /^https?:\/\//.test(card.website)
      ? card.website
      : `https://${card.website}`
    : undefined;
  return [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${vEscape(card.lastName)};${vEscape(card.firstName)};;;`,
    `FN:${vEscape(fullName)}`,
    org ? `ORG:${vEscape(org)}` : null,
    title ? `TITLE:${vEscape(title)}` : null,
    ...emails.map((e) => `EMAIL;TYPE=INTERNET:${e}`),
    url ? `URL:${url}` : null,
    "END:VCARD",
  ]
    .filter(Boolean)
    .join("\r\n");
}

/** "https://www.example.com/x" → "example.com", for profile row labels. */
function hostLabel(href: string): string {
  try {
    return new URL(href).hostname.replace(/^www\./, "");
  } catch {
    return "Profile";
  }
}

/**
 * Landscape cards are laid out once on a fixed 85×55 canvas and scaled to the
 * card's width, so they read like a printed card at any size. Below 440px
 * (the `@min-[440px]:` container variant) the card stands upright, same ratio,
 * with a normal fluid layout.
 */
const CANVAS_W = 560;

/** Max tilt (deg) when the pointer is at the card's edge. */
const TILT_X = 9;
const TILT_Y = 12;

export function canTilt(): boolean {
  return (
    window.matchMedia("(pointer: fine)").matches &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

// Each face carries its own transform (translateZ) so WebKit composites it as
// one layer and honours backface-visibility for everything inside it.
const faceStyle: React.CSSProperties = {
  backfaceVisibility: "hidden",
  WebkitBackfaceVisibility: "hidden",
};

export function BusinessCard({
  card,
  clockLabel,
  profiles = [],
}: {
  card: CardContent;
  /** Live local time, appended to channels with `showClock`. */
  clockLabel?: string;
  profiles?: Product[];
}) {
  const vcard = React.useMemo(() => buildVCard(card), [card]);
  const vcardHref = `data:text/vcard;charset=utf-8,${encodeURIComponent(vcard)}`;
  const fileName = `${[card.firstName, card.lastName].filter(Boolean).join("_") || "contact"}.vcf`;
  const reduceMotion = useReducedMotion();
  const [flipped, setFlipped] = React.useState(false);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const tiltEnabled = React.useRef(false);
  const cardRef = React.useRef<HTMLDivElement | null>(null);

  React.useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const update = () => {
      el.style.setProperty("--card-scale", String(el.offsetWidth / CANVAS_W));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Pointer position over the card, 0..1 on each axis.
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const hover = useMotionValue(0);
  const spring = { stiffness: 160, damping: 20, mass: 0.6 };
  const rotateX = useSpring(useTransform(py, [0, 1], [TILT_X, -TILT_X]), spring);
  const rotateY = useSpring(useTransform(px, [0, 1], [-TILT_Y, TILT_Y]), spring);
  const glareOpacity = useSpring(hover, { stiffness: 120, damping: 20 });
  const gx = useTransform(px, (v) => `${(v * 100).toFixed(1)}%`);
  const gy = useTransform(py, (v) => `${(v * 100).toFixed(1)}%`);
  const glare = useMotionTemplate`radial-gradient(520px circle at ${gx} ${gy}, rgba(255,255,255,0.13), transparent 45%)`;
  // Ground shadow drifts opposite to the tilt so the card reads as lifted.
  const shadowX = useTransform(rotateY, [-TILT_Y, TILT_Y], [18, -18]);

  const onPointerEnter = () => {
    tiltEnabled.current = canTilt();
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!tiltEnabled.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width);
    py.set((e.clientY - r.top) / r.height);
    hover.set(1);
  };
  const onPointerLeave = () => {
    px.set(0.5);
    py.set(0.5);
    hover.set(0);
  };

  const flip = () => setFlipped((f) => !f);

  // Clicking bare card surface flips it; links and buttons keep their own action.
  const onFaceClick = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("a,button")) return;
    flip();
  };

  const copy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
    } catch {
      // ignore
    }
  };

  const glareLayer = (
    <motion.div
      aria-hidden
      className="pointer-events-none absolute inset-0 z-20"
      style={{ ...faceStyle, background: glare, opacity: glareOpacity }}
    />
  );

  return (
    <div className="@container relative mx-auto w-full max-w-[700px]">
      {/* Ground shadow */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute inset-x-[12%] -bottom-6 h-14 rounded-[50%] bg-black blur-2xl"
        style={{ x: shadowX, opacity: 0.8 }}
      />

      <div
        className="relative"
        style={{ perspective: 1600 }}
        onPointerEnter={onPointerEnter}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
      >
        <motion.div
          ref={cardRef}
          className="relative aspect-[55/85] w-full @min-[440px]:aspect-[85/55]"
          style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
        >
          <motion.div
            className="absolute inset-0"
            style={{ transformStyle: "preserve-3d" }}
            animate={{ rotateY: flipped ? 180 : 0 }}
            transition={
              reduceMotion
                ? { duration: 0 }
                : { type: "spring", stiffness: 90, damping: 16, mass: 0.9 }
            }
          >
            {/* ── Front ─────────────────────────────────────────── */}
            <div
              className="bizcard-face absolute inset-0 overflow-hidden rounded-[22px] border border-white/12"
              style={{ ...faceStyle, transform: "rotateY(0deg) translateZ(1px)" }}
              onClick={onFaceClick}
              inert={flipped}
              aria-hidden={flipped}
            >
              <CardSurface />
              {glareLayer}
              {/* Canvas: fluid when upright, fixed 560×362 scaled to fit when landscape */}
              <div className="relative z-10 h-full @min-[440px]:absolute @min-[440px]:top-0 @min-[440px]:left-0 @min-[440px]:h-[362px] @min-[440px]:w-[560px] @min-[440px]:origin-top-left @min-[440px]:[scale:var(--card-scale,1)]">
              <FlipButton onClick={flip} label="Show back of card" />

              <div className="flex h-full flex-col @min-[440px]:flex-row">
                <div className="flex flex-col justify-between gap-4 p-5 @min-[440px]:w-[44%] @min-[440px]:p-7">
                  <Monogram initials={`${card.firstName.charAt(0)}${card.lastName.charAt(0)}`} />
                  <div>
                    <h3 className="font-display text-[3rem] leading-[0.82] tracking-[0.03em] text-white uppercase @min-[440px]:text-[3.4rem]">
                      {card.firstName}
                      <br />
                      {card.lastName}
                    </h3>
                    {card.role ? (
                      <p
                        className="mt-4 text-[11px] uppercase tracking-[0.22em] text-white/75"
                        style={{ fontFamily: "var(--font-body)" }}
                      >
                        {card.role}
                      </p>
                    ) : null}
                    {card.affiliation.length > 0 ? (
                      <p
                        className="mt-1 text-xs leading-snug text-white/45"
                        style={{ fontFamily: "var(--font-body)" }}
                      >
                        {card.affiliation.map((line, i) => (
                          <React.Fragment key={i}>
                            {i > 0 ? <br /> : null}
                            {line}
                          </React.Fragment>
                        ))}
                      </p>
                    ) : null}
                  </div>
                  {card.website ? (
                    <p
                      className="hidden text-[11px] tracking-[0.08em] text-white/35 @min-[440px]:block"
                      style={{ fontFamily: "var(--font-mono)" }}
                    >
                      {card.website}
                    </p>
                  ) : null}
                </div>

                <Divider />

                <ul className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 p-3 @min-[440px]:p-4 @min-[440px]:pr-5">
                  {card.channels.map((c, i) => {
                    const id = `channel-${i}`;
                    return (
                      <CardRow
                        key={id}
                        href={c.href}
                        icon={<Icon name={c.icon} size={16} className="h-4 w-4" />}
                        label={c.label}
                        value={c.value}
                        meta={c.showClock ? clockLabel : undefined}
                        copied={copiedId === id}
                        onCopy={c.copy ? () => copy(id, c.value) : undefined}
                      />
                    );
                  })}
                </ul>
              </div>
              </div>
            </div>

            {/* ── Back ──────────────────────────────────────────── */}
            <div
              className="bizcard-face absolute inset-0 overflow-hidden rounded-[22px] border border-white/12"
              style={{ ...faceStyle, transform: "rotateY(180deg) translateZ(1px)" }}
              onClick={onFaceClick}
              inert={!flipped}
              aria-hidden={!flipped}
            >
              <CardSurface back />
              {glareLayer}
              <div className="relative z-10 h-full @min-[440px]:absolute @min-[440px]:top-0 @min-[440px]:left-0 @min-[440px]:h-[362px] @min-[440px]:w-[560px] @min-[440px]:origin-top-left @min-[440px]:[scale:var(--card-scale,1)]">
              <FlipButton onClick={flip} label="Show front of card" />

              <div className="flex h-full flex-col @min-[440px]:flex-row">
                <div className="flex flex-col items-center justify-center gap-3 p-6 pt-12 @min-[440px]:w-[44%] @min-[440px]:p-7">
                  <div className="rounded-2xl bg-white p-3 shadow-[0_10px_40px_rgba(0,0,0,0.5)]">
                    <QRCodeSVG
                      value={vcard}
                      size={152}
                      level="M"
                      bgColor="#ffffff"
                      fgColor="#000000"
                      className="h-32 w-32 @min-[440px]:h-[140px] @min-[440px]:w-[140px]"
                    />
                  </div>
                  <p
                    className="text-[10px] whitespace-nowrap uppercase tracking-[0.2em] text-white/50"
                    style={{ fontFamily: "var(--font-body)" }}
                  >
                    {card.qrLabel}
                  </p>
                </div>

                <Divider />

                <div className="flex min-w-0 flex-1 flex-col justify-center p-3 @min-[440px]:p-4 @min-[440px]:pr-5">
                  {profiles.length > 0 ? (
                    <p
                      className="px-3 pb-1 text-[10px] uppercase tracking-[0.24em] text-white/40"
                      style={{ fontFamily: "var(--font-body)" }}
                    >
                      {card.alsoOnLabel}
                    </p>
                  ) : null}
                  <ul className="flex flex-col gap-0.5">
                    {profiles.map((p, i) => {
                      const href = p.link && p.link !== "#" ? p.link : undefined;
                      if (!href) return null;
                      return (
                        <CardRow
                          key={p.slug ?? `${p.title}-${i}`}
                          href={href}
                          label={hostLabel(href)}
                          value={p.title}
                          icon={
                            <NextImage
                              src={p.thumbnail}
                              alt=""
                              width={16}
                              height={16}
                              className="h-4 w-4 object-contain"
                              unoptimized={shouldBypassImageOptimization(p.thumbnail)}
                            />
                          }
                        />
                      );
                    })}
                    <CardRow
                      href={vcardHref}
                      download={fileName}
                      label="Add to contacts"
                      value={card.saveContactLabel}
                      icon={<UserPlus className="h-4 w-4" />}
                    />
                  </ul>
                </div>
              </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      </div>

      <p
        className="mt-6 text-center text-[10px] uppercase tracking-[0.24em] text-white/35"
        style={{ fontFamily: "var(--font-body)" }}
      >
        <span className="sm:hidden">Tap</span>
        <span className="hidden sm:inline">Click</span> the card to flip it
      </p>
    </div>
  );
}

/** Matte card stock: dark gradient, fine grid, a foil edge and a soft vignette. */
function CardSurface({ back = false }: { back?: boolean }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <div
        className="absolute inset-0"
        style={{
          background: back
            ? "radial-gradient(120% 90% at 100% 0%, #1a1a1d 0%, #0b0b0d 55%, #060607 100%)"
            : "radial-gradient(120% 90% at 0% 0%, #1c1c20 0%, #0c0c0e 55%, #060607 100%)",
        }}
      />
      <div className="absolute inset-0 bg-grid opacity-40" />
      <div
        className="absolute inset-x-0 top-0 h-px"
        style={{
          background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.6), transparent)",
        }}
      />
      <div
        className="absolute inset-0"
        style={{ boxShadow: "inset 0 0 80px rgba(0,0,0,0.65)" }}
      />
    </div>
  );
}

function Monogram({ initials }: { initials: string }) {
  return (
    <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 bg-white/[0.05] shadow-[inset_0_1px_0_rgba(255,255,255,0.15)]">
      <span className="font-display pt-0.5 text-xl tracking-[0.12em] text-white uppercase">
        {initials}
      </span>
    </div>
  );
}

function Divider() {
  return (
    <div
      aria-hidden
      className="mx-6 h-px shrink-0 bg-gradient-to-r from-transparent via-white/15 to-transparent @min-[440px]:mx-0 @min-[440px]:my-7 @min-[440px]:h-auto @min-[440px]:w-px @min-[440px]:bg-gradient-to-b"
    />
  );
}

function FlipButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title="Flip card"
      data-cursor="hover"
      className="absolute top-4 right-4 z-30 inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-white/80 transition-colors duration-300 hover:border-white hover:bg-white hover:text-black"
    >
      <RotateCw className="h-4 w-4" />
    </button>
  );
}

function CardRow({
  href,
  download,
  icon,
  label,
  value,
  meta,
  copied = false,
  onCopy,
}: {
  href?: string;
  download?: string;
  icon: React.ReactNode;
  label: string;
  value: string;
  meta?: string;
  copied?: boolean;
  onCopy?: () => void;
}) {
  const external = !!href && href.startsWith("http");
  const Target: React.ElementType = href ? "a" : "div";
  return (
    <li className="group/row relative flex items-center rounded-xl transition-colors duration-200 hover:bg-white/[0.06]">
      <Target
        {...(href
          ? {
              href,
              download,
              target: external ? "_blank" : undefined,
              rel: external ? "noopener noreferrer" : undefined,
              "data-cursor": "hover",
            }
          : {})}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-1.5 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/50"
      >
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/[0.05] text-white/85 transition-colors duration-200 group-hover/row:border-white/30 group-hover/row:text-white">
          {icon}
        </span>
        <span className="min-w-0 flex-1">
          <span
            className="block text-[9px] uppercase tracking-[0.22em] text-white/40"
            style={{ fontFamily: "var(--font-body)" }}
          >
            {copied ? "Copied to clipboard" : label}
            {meta && !copied ? <span className="tabular-nums"> · {meta}</span> : null}
          </span>
          <span
            className="block truncate text-[13px] text-white/90 group-hover/row:text-white"
            style={{ fontFamily: "var(--font-body)" }}
          >
            {value}
          </span>
        </span>
        {!onCopy && href ? (
          <ArrowUpRight className="h-4 w-4 shrink-0 text-white/30 transition-all duration-200 group-hover/row:translate-x-0.5 group-hover/row:-translate-y-0.5 group-hover/row:text-white" />
        ) : null}
      </Target>
      {onCopy ? (
        <button
          type="button"
          onClick={onCopy}
          aria-label={copied ? "Copied" : `Copy ${value}`}
          data-cursor="hover"
          className={cn(
            "mr-2 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors duration-200",
            copied
              ? "border-emerald-300/40 bg-emerald-300/15 text-emerald-300"
              : "border-white/12 bg-white/[0.04] text-white/60 hover:border-white hover:bg-white hover:text-black"
          )}
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        </button>
      ) : null}
    </li>
  );
}
