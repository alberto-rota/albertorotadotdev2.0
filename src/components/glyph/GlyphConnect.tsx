"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { Github, Handshake, Linkedin, Mail } from "lucide-react";
import { ScrambleText } from "./ScrambleText";

/** The same three ways in as the original page's Connect button. */
const LINKS = [
  { id: "email", label: "alberto_rota@outlook.com", href: "mailto:alberto_rota@outlook.com", Icon: Mail },
  { id: "github", label: "github.com/alberto-rota", href: "https://github.com/alberto-rota", Icon: Github },
  { id: "linkedin", label: "linkedin.com/in/albe-rota", href: "https://www.linkedin.com/in/albe-rota/", Icon: Linkedin },
];

const CELL = 36; // one square per link, as tall as the status bar
const SPRING = { type: "spring" as const, stiffness: 420, damping: 36 };

/**
 * The original Connect button in the status line's language: a block in
 * inverse video that, when pressed, splits into three square cells (mail,
 * GitHub, LinkedIn), each popping in one after another. Click outside or
 * press Esc to fold it back.
 */
export function GlyphConnect() {
  const [open, setOpen] = React.useState(false);
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const labelRef = React.useRef<HTMLSpanElement | null>(null);
  const [labelW, setLabelW] = React.useState<number | undefined>(undefined);

  React.useLayoutEffect(() => {
    if (!open && labelRef.current) setLabelW(Math.ceil(labelRef.current.offsetWidth) + 24);
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <motion.div
      ref={rootRef}
      className="relative h-full shrink-0 overflow-hidden bg-white text-black"
      animate={{ width: open ? CELL * LINKS.length : (labelW ?? "auto") }}
      transition={SPRING}
    >
      <AnimatePresence initial={false} mode="popLayout">
        {open ? (
          <motion.div
            key="cells"
            className="absolute inset-0 flex"
            initial="out"
            animate="in"
            exit="out"
            variants={{ in: { transition: { staggerChildren: 0.05, delayChildren: 0.05 } }, out: { transition: { staggerChildren: 0.03, staggerDirection: -1 } } }}
          >
            {LINKS.map(({ id, label, href, Icon }) => (
              <motion.a
                key={id}
                href={href}
                target={href.startsWith("http") ? "_blank" : undefined}
                rel={href.startsWith("http") ? "noreferrer" : undefined}
                title={label}
                aria-label={label}
                onClick={() => setOpen(false)}
                variants={{ in: { opacity: 1, y: 0 }, out: { opacity: 0, y: -10 } }}
                transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
                className="flex h-full shrink-0 items-center justify-center border-l border-black/15 transition-colors first:border-l-0 hover:bg-black hover:text-white"
                style={{ width: CELL }}
              >
                <Icon className="h-4 w-4" aria-hidden />
              </motion.a>
            ))}
          </motion.div>
        ) : (
          <motion.button
            key="label"
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Connect"
            aria-expanded={false}
            data-scramble-host
            className="absolute inset-0 flex items-center justify-center whitespace-nowrap px-3"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <span ref={labelRef} className="flex items-center gap-2">
              <Handshake className="h-3.5 w-3.5" aria-hidden />
              <ScrambleText text="connect" trigger="none" className="max-sm:hidden" />
            </span>
          </motion.button>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
