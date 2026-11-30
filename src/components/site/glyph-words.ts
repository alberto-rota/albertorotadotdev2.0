import type { GlyphConfig } from "./types";

/**
 * The hero's glyph animation as it ships. `products.json` overrides any part
 * of it under `hero.glyph`; whatever it leaves out falls back to these.
 */
export const DEFAULT_GLYPH_CONFIG: GlyphConfig = {
  name: { text: "ALBERTO", hold: 7 },
  intro: [
    { text: "WHO AM I", hold: 2.5 },
    { text: "ALBERTO", hold: 2 },
    { text: "ROTA", hold: 1 },
  ],
  topics: [
    { text: "SURGICAL AI", hold: 3.2 },
    { text: "ROBOTICS", hold: 3.2 },
    { text: "VISION", hold: 3.2 },
    { text: "AWARENESS", hold: 3.2 },
  ],
  loop: { order: "random", nameBetween: true },
  colors: {
    word: [255, 255, 255],
    noise: [255, 255, 255],
    decode: [255, 0, 0],
  },
  noiseBrightness: 0.2,
  timing: {
    decodeSweep: 0.5,
    decodeJitter: 0.16,
    decodeScramble: 0.28,
    wordFadeHalfLife: 11.5,
    noiseFadeHalfLife: 0.32,
    noiseFlickerRate: 26,
    noiseFlickerLife: 1.7,
    wordFlickerRate: 50,
    wordFlickerLife: 2.4,
  },
};
