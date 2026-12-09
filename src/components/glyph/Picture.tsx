"use client";

import * as React from "react";

/**
 * A plain picture in a square-cornered frame: the image is always shown as it
 * is. Contained pictures (logos) get a blurred copy of themselves behind, so
 * dark ink on transparency never vanishes into the black.
 */
export function Picture({
  src,
  alt = "",
  fit = "cover",
  top = false,
  pad = false,
  className = "",
}: {
  src: string;
  alt?: string;
  fit?: "cover" | "contain";
  /** Pin the picture to the top of the frame (paper first pages). */
  top?: boolean;
  /** Breathing room around a contained picture. */
  pad?: boolean;
  className?: string;
}) {
  return (
    <div className={`relative overflow-hidden bg-black ${className}`}>
      {fit === "contain" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          aria-hidden
          loading="lazy"
          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-2xl"
        />
      ) : null}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        className={`absolute inset-0 h-full w-full transition-transform duration-700 ease-out group-hover:scale-[1.03] ${
          fit === "contain" ? `object-contain ${pad ? "p-5 sm:p-7" : ""}` : top ? "object-cover object-top" : "object-cover"
        }`}
      />
    </div>
  );
}
