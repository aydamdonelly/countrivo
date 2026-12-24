/*
 * The nine statistics Higher or Lower plays on (concept 5.5): at least 180 sovereign entries
 * and no caveat flag. Tourist arrivals has only 163 sovereign entries and is left out. Each
 * one carries how its value is printed on the card (`5.52 million`), in the comparison line
 * (`5.52 million`, `84.5 years`), the unit line under the value (`People`) and the word the
 * share text uses (`on population`). Pure: no React, no data imports.
 *
 * Every text exists in English and in German (23 December 2026). The English `label`, `unit` and `noun`
 * of `statMeta` are also what saved runs and share texts of earlier days were written with: they stay.
 */
import { MAL } from "@/i18n/german";
import type { Locale, Localized } from "@/i18n/locale";

export const HOL_STATS = [
  "population",
  "area-km2",
  "gdp",
  "gdp-per-capita",
  "life-expectancy",
  "urban-population-pct",
  "internet-users-pct",
  "forest-coverage-pct",
  "fertility-rate",
] as const;

export type HoLStat = (typeof HOL_STATS)[number];

export function isHoLStat(slug: string): slug is HoLStat {
  return (HOL_STATS as readonly string[]).includes(slug);
}

type Shape = "count" | "money" | "money-each" | "years" | "share" | "rate";

interface StatMeta {
  /** The label on the stat line: `Population`. */
  label: string;
  /** The unit line under a card value: `People`. */
  unit: string;
  /** The share text: `11 of 13 on population`. */
  noun: string;
  shape: Shape;
}

const META: Record<HoLStat, StatMeta> = {
  population: { label: "Population", unit: "People", noun: "population", shape: "count" },
  "area-km2": { label: "Total area", unit: "Square kilometres", noun: "total area", shape: "count" },
  gdp: { label: "Total GDP", unit: "US dollars", noun: "total GDP", shape: "money" },
  "gdp-per-capita": { label: "GDP per person", unit: "US dollars per person", noun: "GDP per person", shape: "money-each" },
  "life-expectancy": { label: "Life expectancy", unit: "Years at birth", noun: "life expectancy", shape: "years" },
  "urban-population-pct": { label: "Urban share", unit: "Share of people in cities", noun: "urban share", shape: "share" },
  "internet-users-pct": { label: "Internet users", unit: "Share of people online", noun: "internet use", shape: "share" },
  "forest-coverage-pct": { label: "Forest cover", unit: "Share of land under forest", noun: "forest cover", shape: "share" },
  "fertility-rate": { label: "Fertility", unit: "Births per woman", noun: "fertility", shape: "rate" },
};

/** The German side of the same table. `noun` carries its article, because a German sentence needs it. */
const META_DE: Record<HoLStat, Omit<StatMeta, "shape">> = {
  population: { label: "Bevölkerung", unit: "Einwohner", noun: "die Einwohnerzahl" },
  "area-km2": { label: "Fläche", unit: "Quadratkilometer", noun: "die Fläche" },
  gdp: { label: "BIP gesamt", unit: "US-Dollar im Jahr", noun: "das gesamte BIP" },
  "gdp-per-capita": { label: "BIP pro Kopf", unit: "US-Dollar pro Kopf", noun: "das BIP pro Kopf" },
  "life-expectancy": { label: "Lebenserwartung", unit: "Jahre bei der Geburt", noun: "die Lebenserwartung" },
  "urban-population-pct": { label: "Stadtbevölkerung", unit: "der Menschen leben in Städten", noun: "der Anteil der Menschen in Städten" },
  "internet-users-pct": { label: "Internetnutzung", unit: "der Menschen sind im Internet", noun: "die Internetnutzung" },
  "forest-coverage-pct": { label: "Waldanteil", unit: "der Landfläche sind Wald", noun: "der Waldanteil" },
  "fertility-rate": { label: "Geburtenrate", unit: "Kinder pro Frau", noun: "die Geburtenrate" },
};

/** English by default: the label, unit and noun that saved texts were written with. */
export function statMeta(stat: HoLStat, locale: Locale = "en"): StatMeta {
  return locale === "de" ? { ...META_DE[stat], shape: META[stat].shape } : META[stat];
}

/** The two answers of a statistic: an area is larger or smaller, everything else higher or lower. */
export interface CallWords {
  higher: string;
  lower: string;
}

const CALLS: Localized<{ size: CallWords; level: CallWords }> = {
  en: { size: { higher: "Larger", lower: "Smaller" }, level: { higher: "Higher", lower: "Lower" } },
  de: { size: { higher: "Größer", lower: "Kleiner" }, level: { higher: "Höher", lower: "Niedriger" } },
};

export function callWords(stat: HoLStat, locale: Locale = "en"): CallWords {
  return CALLS[locale][stat === "area-km2" ? "size" : "level"];
}

/** How a country stands in a question, per language: `Vietnam’s`, `in Vietnam`, `von Vietnam`. */
export interface AskedName {
  /** English: `Vietnam’s`, `the Netherlands’`. */
  possessive: string;
  /** German: `in Vietnam`, `in der Schweiz`, `auf Kuba`. */
  inside: string;
  /** German: `von Vietnam`, `der Schweiz`. */
  of: string;
}

/**
 * The question above the two cards, natural in both languages for all nine:
 * `Is Vietnam’s population higher or lower?`, `Ist die Einwohnerzahl in Vietnam höher oder niedriger?`
 */
export function statQuestion(stat: HoLStat, asked: AskedName, locale: Locale = "en"): string {
  if (locale === "de") {
    switch (stat) {
      case "population": return `Ist die Einwohnerzahl ${asked.inside} höher oder niedriger?`;
      case "area-km2": return `Ist die Fläche ${asked.of} größer oder kleiner?`;
      case "gdp": return `Ist das gesamte BIP ${asked.of} höher oder niedriger?`;
      case "gdp-per-capita": return `Ist das BIP pro Kopf ${asked.inside} höher oder niedriger?`;
      case "life-expectancy": return `Ist die Lebenserwartung ${asked.inside} höher oder niedriger?`;
      case "urban-population-pct": return `Ist der Anteil der Menschen in Städten ${asked.inside} höher oder niedriger?`;
      case "internet-users-pct": return `Ist die Internetnutzung ${asked.inside} höher oder niedriger?`;
      case "forest-coverage-pct": return `Ist der Waldanteil ${asked.inside} höher oder niedriger?`;
      case "fertility-rate": return `Ist die Geburtenrate ${asked.inside} höher oder niedriger?`;
    }
  }
  switch (stat) {
    case "population": return `Is ${asked.possessive} population higher or lower?`;
    case "area-km2": return `Is ${asked.possessive} area larger or smaller?`;
    case "gdp": return `Is ${asked.possessive} total GDP higher or lower?`;
    case "gdp-per-capita": return `Is ${asked.possessive} GDP per person higher or lower?`;
    case "life-expectancy": return `Is ${asked.possessive} life expectancy higher or lower?`;
    case "urban-population-pct": return `Is ${asked.possessive} share of city dwellers higher or lower?`;
    case "internet-users-pct": return `Is ${asked.possessive} share of people online higher or lower?`;
    case "forest-coverage-pct": return `Is ${asked.possessive} forest cover higher or lower?`;
    case "fertility-rate": return `Is ${asked.possessive} fertility rate higher or lower?`;
  }
}

/** `1280` as `1,280`, in German `1.280`. */
function grouped(n: number, locale: Locale): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, locale === "de" ? "." : ",");
}

/** The decimal mark of the language on a figure that is already rounded. */
function mark(text: string, locale: Locale): string {
  return locale === "de" ? text.replace(".", ",") : text;
}

/** Three significant figures for a mantissa in [1, 1000): `5.52`, `10.5`, `385`. */
function sig3(x: number): string {
  if (x >= 100) return x.toFixed(0);
  if (x >= 10) return x.toFixed(1);
  return x.toFixed(2);
}

/** German counts in figures up to a million (`385.000`), so its word tiers start there. */
const WORD_TIERS: Localized<readonly (readonly [number, string])[]> = {
  en: [[1e12, "trillion"], [1e9, "billion"], [1e6, "million"], [1e3, "thousand"]],
  de: [[1e12, "Billionen"], [1e9, "Milliarden"], [1e6, "Millionen"]],
};

/** A value as a figure and, where it has one, the word of its size: `5.52` and `million`. */
export interface ValueParts {
  figure: string;
  word: string | null;
}

/**
 * `5.52 million`, `1.43 billion`, `385 thousand`, `9,816`. Three significant figures from ten
 * thousand up (a value that rounds to 1000 of a tier steps up one), the exact grouped
 * integer below. Three significant figures can never print two values 3% apart alike, which
 * is why the generator's 3% rule is enough to keep every revealed pair readable. German writes
 * thousands out (`385.000`, three significant figures) and has words from a million on.
 */
function words(v: number, floor: number, locale: Locale): ValueParts {
  const abs = Math.abs(v), tiers = WORD_TIERS[locale];
  if (abs >= floor) {
    for (let t = 0; t < tiers.length; t += 1) {
      const [size, word] = tiers[t];
      if (abs < size) continue;
      const m = sig3(abs / size);
      if (Number(m) >= 1000 && t > 0) {
        const [up, upWord] = tiers[t - 1];
        return { figure: mark(sig3(abs / up), locale), word: upWord };
      }
      return { figure: mark(m, locale), word };
    }
    // German below a million: the figure itself, at three significant figures.
    return { figure: grouped(Number(abs.toPrecision(3)), locale), word: null };
  }
  return { figure: grouped(abs, locale), word: null };
}

/** A share: `81.2%`, `9.55%`, `0.42%`; in German `81,2 %`. */
function share(v: number, locale: Locale): string {
  const figure = v >= 10 ? v.toFixed(1) : v >= 1 ? v.toFixed(2) : String(Number(v.toPrecision(3)));
  return locale === "de" ? `${mark(figure, locale)} %` : `${figure}%`;
}

/** The value of a card in two parts, so a phone can set the word smaller than its figure. */
export function cardParts(stat: HoLStat, v: number, locale: Locale = "en"): ValueParts {
  switch (META[stat].shape) {
    case "count":
      return words(v, 1e4, locale);
    case "money": {
      const parts = words(v, 1e6, locale);
      if (locale === "de") return parts.word ? { figure: parts.figure, word: `${parts.word} $` } : { figure: `${parts.figure} $`, word: null };
      return { figure: `$${parts.figure}`, word: parts.word };
    }
    case "money-each":
      return { figure: locale === "de" ? `${grouped(v, locale)} $` : `$${grouped(v, locale)}`, word: null };
    case "years":
      return { figure: mark(v.toFixed(1), locale), word: null };
    case "share":
      return { figure: share(v, locale), word: null };
    case "rate":
      return { figure: mark(v.toFixed(2), locale), word: null };
  }
}

/** The value as the card prints it: `5.52 million`, `$54,217`, `84.5`. */
export function cardValue(stat: HoLStat, v: number, locale: Locale = "en"): string {
  const parts = cardParts(stat, v, locale);
  return parts.word ? `${parts.figure} ${parts.word}` : parts.figure;
}

/** The value inside a sentence, with its unit where the card leaves it to the unit line. */
export function lineValue(stat: HoLStat, v: number, locale: Locale = "en"): string {
  const card = cardValue(stat, v, locale);
  if (stat === "area-km2") return `${card} km²`;
  if (stat === "life-expectancy") return `${card} ${locale === "de" ? "Jahre" : "years"}`;
  if (stat === "fertility-rate") return `${card} ${locale === "de" ? "Kinder pro Frau" : "births per woman"}`;
  if (locale === "de" && (stat === "gdp" || stat === "gdp-per-capita")) return card.replace(/ \$$/, " US-Dollar");
  return card;
}

/** From this ratio on, `3.1 times as many` says more than `210% more`. */
const RATIO_FROM = 1.5;

function timesFigure(ratio: number, locale: Locale): string {
  return ratio >= 100 ? grouped(ratio, locale) : ratio >= 10 ? String(Math.round(ratio)) : mark(ratio.toFixed(1), locale);
}

const GAP: Localized<{
  times: Record<"many" | "large" | "much", (figure: string) => string>;
  more: (figure: string) => string; larger: (figure: string) => string;
  years: (figure: string) => string; points: (figure: string) => string; births: (figure: string) => string;
  apart: { percent: (figure: string) => string; factor: (figure: string) => string; years: (figure: string) => string; points: (figure: string) => string; births: (figure: string) => string };
}> = {
  en: {
    times: { many: figure => `${figure} times as many`, large: figure => `${figure} times as large`, much: figure => `${figure} times as much` },
    more: figure => `${figure}% more`, larger: figure => `${figure}% larger`,
    years: figure => `${figure} years more`, points: figure => `${figure} percentage points more`, births: figure => `${figure} more per woman`,
    apart: { percent: figure => `${figure}% apart`, factor: figure => `a factor of ${figure} apart`, years: figure => `${figure} years apart`, points: figure => `${figure} percentage points apart`, births: figure => `${figure} births apart` },
  },
  de: {
    times: { many: figure => `${figure}${MAL} so viele`, large: figure => `${figure}${MAL} so groß`, much: figure => `${figure}${MAL} so viel` },
    more: figure => `${figure} % mehr`, larger: figure => `${figure} % größer`,
    years: figure => `${figure} Jahre mehr`, points: figure => `${figure} Prozentpunkte mehr`, births: figure => `${figure} Kinder mehr pro Frau`,
    apart: { percent: figure => `${figure} % auseinander`, factor: figure => `Faktor ${figure}`, years: figure => `${figure} Jahre auseinander`, points: figure => `${figure} Prozentpunkte auseinander`, births: figure => `${figure} Kinder auseinander` },
  },
};

/** How far two values of a statistic lie apart, as a number that can be compared within that statistic: smaller is closer. */
export function gapSize(stat: HoLStat, a: number, b: number): number {
  const shape = META[stat].shape, high = Math.max(a, b), low = Math.min(a, b);
  return shape === "years" || shape === "share" || shape === "rate" ? high - low : low > 0 ? high / low - 1 : Infinity;
}

function gapFigure(stat: HoLStat, a: number, b: number, locale: Locale): { kind: "years" | "points" | "births" | "percent" | "factor"; figure: string } {
  const shape = META[stat].shape, high = Math.max(a, b), low = Math.min(a, b);
  if (shape === "years") return { kind: "years", figure: mark((high - low).toFixed(1), locale) };
  if (shape === "share") return { kind: "points", figure: mark(String(Number((high - low).toFixed(1))), locale) };
  if (shape === "rate") return { kind: "births", figure: mark((high - low).toFixed(2), locale) };
  const ratio = low > 0 ? high / low : Infinity;
  if (ratio >= RATIO_FROM) return { kind: "factor", figure: timesFigure(ratio, locale) };
  return { kind: "percent", figure: String(Math.max(1, Math.round((ratio - 1) * 100))) };
}

/**
 * What the higher of two values has over the lower one, as the figure that stands on the winner's card:
 * `14.4 years more`, `12% more`, `3.1 times as many` where a ratio says more.
 */
export function gapText(stat: HoLStat, a: number, b: number, locale: Locale = "en"): string {
  const t = GAP[locale], gap = gapFigure(stat, a, b, locale);
  if (gap.kind === "years") return t.years(gap.figure);
  if (gap.kind === "points") return t.points(gap.figure);
  if (gap.kind === "births") return t.births(gap.figure);
  if (gap.kind === "factor") return t.times[stat === "area-km2" ? "large" : stat === "population" ? "many" : "much"](gap.figure);
  return stat === "area-km2" ? t.larger(gap.figure) : t.more(gap.figure);
}

/** The same distance without a side, for the tightest call of a game: `2.7 years apart`, `4% apart`. */
export function apartText(stat: HoLStat, a: number, b: number, locale: Locale = "en"): string {
  const gap = gapFigure(stat, a, b, locale);
  return GAP[locale].apart[gap.kind](gap.figure);
}
