/*
 * A number on a Higher or Lower card in a room, in the reader's language: `5.52 million` and
 * `5,52 Millionen`, `84.5 years` and `84,5 Jahre`. Hand-made, so server and browser never disagree.
 */
import type { Locale, Localized } from "@/i18n/locale";
import { decimal, formatPlain } from "@/i18n/format";

export const PARTY_STATS = ["population", "area-km2", "life-expectancy", "gdp-per-capita"] as const;
export type PartyStat = (typeof PARTY_STATS)[number];

const TIERS: readonly { size: number; word: Localized<readonly [string, string]> }[] = [
  { size: 1e9, word: { en: ["billion", "billion"], de: ["Milliarde", "Milliarden"] } },
  { size: 1e6, word: { en: ["million", "million"], de: ["Million", "Millionen"] } },
];

function sig3(x: number): string {
  return x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x.toFixed(2);
}

function count(value: number, locale: Locale): string {
  for (const tier of TIERS) {
    if (value < tier.size) continue;
    const mantissa = sig3(value / tier.size);
    return `${decimal(mantissa, locale)} ${tier.word[locale][Number(mantissa) === 1 ? 0 : 1]}`;
  }
  // Below a million: three significant figures, grouped.
  const digits = Math.max(0, Math.floor(Math.log10(Math.max(1, value))) - 2);
  const step = 10 ** digits;
  return formatPlain(Math.round(value / step) * step, locale);
}

export function partyValue(stat: PartyStat, value: number, locale: Locale): string {
  switch (stat) {
    case "population": return count(value, locale);
    case "area-km2": return `${count(value, locale)} km²`;
    case "life-expectancy": return `${decimal(value.toFixed(1), locale)} ${locale === "de" ? "Jahre" : "years"}`;
    case "gdp-per-capita": return locale === "de" ? `${formatPlain(Math.round(value), locale)} $` : `$${formatPlain(Math.round(value), locale)}`;
  }
}
