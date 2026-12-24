/*
 * The line of figures under Stat Guesser's ruler: its two ends and up to three round numbers between them.
 *
 * The labels are chosen here, as plain numbers, so that the first HTML already holds the ones that fit: a style
 * sheet cannot drop a label that would touch its neighbour, and the board must not wait for a measurement.
 * Two rules make them fit the narrowest ruler (a 320 px phone leaves it 244 px):
 *   1. A unit that follows the figure is written once, at the right end: `100 · 10K · 1M · 17M km²`,
 *      `100 · 10 Tsd. · 1 Mio. · 17 Mio. km²`. A sign in front of it ($) and a percent sign are short and stay.
 *   2. Of the round numbers the ruler crosses, those are kept that leave a clear gap to both ends and to each
 *      other, as many as three, as evenly spread as they come. That choice is made twice, for the narrowest
 *      ruler and for the one a window of 480 px has; both are in the HTML and the style sheet shows one.
 * Widths are reckoned with `labelWidth`, which is generous on purpose; scripts/check-stat-scale.ts walks every
 * statistic, both languages and every width from 320 px up.
 */
import type { GuessStat } from "@/lib/game-logic/stat-guesser/anchors";
import type { Locale } from "@/i18n/locale";
import { shortValue } from "./words";

export interface ScaleRuler { min: number; max: number; kind: "magnitude" | "percent" }
export interface ScaleMark {
  value: number;
  at: number;
  label: string;
  /** Where the mark is shown: on every ruler, only on a narrow one, or only from WIDE_FROM px of window on. */
  on: "all" | "narrow" | "wide";
}
export interface RulerScale { lo: string; hi: string; marks: ScaleMark[] }

/** The ruler's box on the narrowest phone, a little under what a 320 px window leaves. */
export const NARROWEST_BOX = 240;
/** From a window of 480 px on (ruler.css) the ruler is at least this wide, and has room for more or other numbers. */
export const WIDE_BOX = 400;
export const WIDE_FROM = 480;
/** The ends stand this far outside the box (ruler.css, `.sg-end`). */
export const END_OUTSET = 18;
/** The clear room two labels keep between them. */
export const LABEL_GAP = 8;
const MAX_MARKS = 3;

/** How wide a label is at most, in px at the phone's 12 px: every letter counted at the widest a system font draws it. */
export function labelWidth(text: string, fontSize = 12): number {
  let em = 0;
  for (const char of text) {
    if (/[0-9$]/.test(char)) em += 0.66;
    else if (/[MWmw%]/.test(char)) em += 0.92;
    else if (/[A-Z]/.test(char)) em += 0.74;
    else if (/[a-zäöü]/.test(char)) em += 0.6;
    else if (/[.,\s\u00a0]/.test(char)) em += 0.32;
    else em += 0.66;
  }
  return Math.ceil(em * fontSize);
}

export function scalePosition(ruler: ScaleRuler, value: number): number {
  const raw = ruler.kind === "magnitude" ? Math.log(Math.max(value, ruler.min) / ruler.min) / Math.log(ruler.max / ruler.min) : (value - ruler.min) / (ruler.max - ruler.min);
  return Math.max(0, Math.min(1, raw));
}

/** A figure of the ruler without the unit that would follow it: `10K`, `10 Tsd.`, `$250`, `25%`. */
function bareLabel(stat: GuessStat, value: number, locale: Locale, digits: number): string {
  // the smallest country of all has 0.44 km²: "0" would be a ruler that starts at nothing
  if (value > 0 && value < 1) return locale === "de" ? value.toPrecision(1).replace(".", ",") : value.toPrecision(1);
  return shortValue(stat, value, locale, digits).replace(/\s*km²$/, "").replace(/\s\$$/, "");
}

/** The round numbers a ruler crosses: every power of ten of a magnitude, the quarters of a share. */
function candidates(ruler: ScaleRuler): number[] {
  if (ruler.kind === "percent") return [25, 50, 75];
  const first = Math.floor(Math.log10(ruler.min)) + 1, last = Math.ceil(Math.log10(ruler.max)) - 1;
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => 10 ** (first + index)).filter(value => value > ruler.min && value < ruler.max);
}

interface Span { from: number; to: number }
const apart = (a: Span, b: Span) => a.to + LABEL_GAP <= b.from || b.to + LABEL_GAP <= a.from;

/** The round numbers that fit a ruler of this width. */
function chosen(stat: GuessStat, ruler: ScaleRuler, locale: Locale, lo: string, hi: string, box: number): number[] {
  const ends: Span[] = [{ from: -END_OUTSET, to: -END_OUTSET + labelWidth(lo) }, { from: box + END_OUTSET - labelWidth(hi), to: box + END_OUTSET }];
  const all = candidates(ruler).map(value => {
    const at = scalePosition(ruler, value), half = labelWidth(bareLabel(stat, value, locale, 1)) / 2;
    return { value, at, span: { from: at * box - half, to: at * box + half } };
  }).filter(item => ends.every(end => apart(item.span, end)));
  // Every choice of up to three that keeps the gap; the most labels win, then the ones that stand most evenly.
  let best: typeof all = [], bestSpread = -1;
  const walk = (from: number, taken: typeof all) => {
    if (taken.length) {
      const points = [0, ...taken.map(item => item.at), 1];
      const spread = Math.min(...points.slice(1).map((point, index) => point - points[index]));
      if (taken.length > best.length || taken.length === best.length && spread > bestSpread + 1e-9) { best = taken; bestSpread = spread; }
    }
    if (taken.length === MAX_MARKS) return;
    for (let index = from; index < all.length; index += 1) {
      const next = all[index], last = taken[taken.length - 1];
      if (!last || apart(last.span, next.span)) walk(index + 1, [...taken, next]);
    }
  };
  walk(0, []);
  return best.map(item => item.value);
}

export function rulerScale(stat: GuessStat, ruler: ScaleRuler, locale: Locale): RulerScale {
  const lo = bareLabel(stat, ruler.min, locale, 2), hi = shortValue(stat, ruler.max, locale);
  const narrow = chosen(stat, ruler, locale, lo, hi, NARROWEST_BOX), wide = chosen(stat, ruler, locale, lo, hi, WIDE_BOX);
  const marks = [...new Set([...narrow, ...wide])].sort((a, b) => a - b).map((value): ScaleMark => ({
    value, at: scalePosition(ruler, value), label: bareLabel(stat, value, locale, 1),
    on: narrow.includes(value) ? wide.includes(value) ? "all" : "narrow" : "wide",
  }));
  return { lo, hi, marks };
}
