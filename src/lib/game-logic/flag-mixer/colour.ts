/*
 * Colour maths for Flag Mixer. Pure: no data, no React, no randomness.
 *
 * A mix is three whole numbers (hue 0 to 359, saturation and lightness 0 to 100), the same
 * three values the sliders hold. Distances are Euclidean in OKLab (Bjorn Ottosson, 2020), a
 * colour space in which equal steps look about equally large; the constants below are the
 * published sRGB to OKLab matrices. No dependency.
 */

/** sRGB, 0 to 255 per channel. */
export type Rgb = readonly [r: number, g: number, b: number];

/** The three slider values. */
export interface Hsl {
  h: number;
  s: number;
  l: number;
}

/** OKLab: lightness 0 to 1, a (green to red), b (blue to yellow). */
export type Lab = readonly [L: number, a: number, b: number];

/** One number per colour, as the data file and the result store it. */
export function packRgb(rgb: Rgb): number {
  return (rgb[0] << 16) | (rgb[1] << 8) | rgb[2];
}

export function unpackRgb(n: number): Rgb {
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** `rgb(220, 20, 60)`: flag colours are content, so they are written as rgb() and never as a hex literal. */
export function cssRgb(rgb: Rgb): string {
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

export function isHsl(mix: Hsl): boolean {
  return (
    Number.isInteger(mix.h) && Number.isInteger(mix.s) && Number.isInteger(mix.l) &&
    mix.h >= 0 && mix.h <= 359 && mix.s >= 0 && mix.s <= 100 && mix.l >= 0 && mix.l <= 100
  );
}

/** CSS Color 4, section 7.1, rounded to 8 bits: what the board paints is what the engine scores. */
export function hslToRgb(mix: Hsl): Rgb {
  const s = mix.s / 100;
  const l = mix.l / 100;
  const a = s * Math.min(l, 1 - l);
  const channel = (n: number): number => {
    const k = (n + mix.h / 30) % 12;
    return Math.round((l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255);
  };
  return [channel(0), channel(8), channel(4)];
}

/** The slider position nearest to a colour. For the checks and the contract driver, never for the board. */
export function rgbToHsl(rgb: Rgb): Hsl {
  const r = rgb[0] / 255;
  const g = rgb[1] / 255;
  const b = rgb[2] / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  return { h: Math.round(h) % 360, s: Math.round(s * 100), l: Math.round(l * 100) };
}

/** `#rrggbb` for a native colour input, the one place a flag colour is spelled that way. */
export function cssHex(rgb: Rgb): string {
  return `#${rgb.map((channel) => Math.max(0, Math.min(255, Math.round(channel))).toString(16).padStart(2, "0")).join("")}`;
}

/**
 * A native colour input's value as the nearest slider position, or null for anything that is
 * not `#rrggbb`. The form without JavaScript locks through this, so the mix that is scored is
 * one the sliders can hold.
 */
export function mixFromHex(value: unknown): Hsl | null {
  if (typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value)) return null;
  const n = Number.parseInt(value.slice(1), 16);
  const nearest = rgbToHsl(unpackRgb(n));
  const mix: Hsl = {
    h: ((Math.round(nearest.h) % 360) + 360) % 360,
    s: Math.max(0, Math.min(100, Math.round(nearest.s))),
    l: Math.max(0, Math.min(100, Math.round(nearest.l))),
  };
  return isHsl(mix) ? mix : null;
}

function linear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function oklab(rgb: Rgb): Lab {
  const r = linear(rgb[0]);
  const g = linear(rgb[1]);
  const b = linear(rgb[2]);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** How far apart two colours look: 0 is the same colour, 1 is white against black. */
export function distance(a: Rgb, b: Rgb): number {
  const x = oklab(a);
  const y = oklab(b);
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

export function chromaOf(lab: Lab): number {
  return Math.hypot(lab[1], lab[2]);
}

/** The OKLab hue angle in degrees, 0 to 360. */
export function hueOf(lab: Lab): number {
  const h = (Math.atan2(lab[2], lab[1]) * 180) / Math.PI;
  return h < 0 ? h + 360 : h;
}

// --- which colours a round can ask for ---------------------------------------------

/** The colour names a round uses. A flag colour outside every band below is never asked for. */
export const MIX_FAMILIES = ["red", "orange", "yellow", "green", "blue"] as const;
export type MixFamily = (typeof MIX_FAMILIES)[number];

export function isMixFamily(value: string): value is MixFamily {
  return (MIX_FAMILIES as readonly string[]).includes(value);
}

/**
 * OKLab hue angles in degrees per colour name, with gaps between the bands so that no colour
 * sits on the fence between two names (red runs through 360: 345 to 33.5).
 */
export const FAMILY_BANDS: readonly (readonly [family: MixFamily, from: number, to: number])[] = [
  ["red", 345, 393.5],
  ["orange", 38, 70],
  ["yellow", 79.5, 112],
  ["green", 125, 180],
  ["blue", 205, 290],
];

export function familyOfHue(hue: number): MixFamily | null {
  for (const [family, from, to] of FAMILY_BANDS) {
    if ((hue >= from && hue <= to) || (hue + 360 >= from && hue + 360 <= to)) return family;
  }
  return null;
}

/** Clearly a colour: not white, not near black, not grey. OKLab chroma and lightness. */
export const MIN_CHROMA = 0.085;
export const MIN_LIGHTNESS = 0.27;
export const MAX_LIGHTNESS = 0.94;

// --- the score ---------------------------------------------------------------------

/** Closer than this scores 100: a difference nobody sees on a phone. */
export const FULL_WITHIN = 0.012;
/** A recognisable but imperfect match: "clearly that colour, visibly not that shade" (pure red against the red of Poland in our flag set is 0.077). */
export const SEVENTY_AT = 0.08;
/** From this distance on a mix scores nothing. */
export const ZERO_FROM = 0.3;

/**
 * The score curve, in whole points: 100 within FULL_WITHIN, a steep line to 70 at SEVENTY_AT,
 * then a gentler line to 0 at ZERO_FROM. The gentle tail keeps a mix that reads as the right
 * colour but the wrong shade (pure red for the deep red of Japan, 0.14) near half marks, while
 * a neighbouring colour (orange for that red, 0.25) stays under 20.
 */
export function pointsFor(d: number): number {
  const raw = d <= SEVENTY_AT
    ? 100 - (30 * (d - FULL_WITHIN)) / (SEVENTY_AT - FULL_WITHIN)
    : 70 * (1 - (d - SEVENTY_AT) / (ZERO_FROM - SEVENTY_AT));
  return Math.max(0, Math.min(100, Math.round(raw)));
}

/** The eight colour names of the hue circle, as a slider and a difference name them. */
export type HueWord = "red" | "orange" | "yellow" | "green" | "turquoise" | "blue" | "violet" | "pink";

/** The everyday name of a slider hue, for the slider's caption and its spoken value. */
export function hueName(h: number): HueWord {
  if (h < 15 || h >= 345) return "red";
  if (h < 45) return "orange";
  if (h < 70) return "yellow";
  if (h < 165) return "green";
  if (h < 195) return "turquoise";
  if (h < 255) return "blue";
  if (h < 285) return "violet";
  return "pink";
}
