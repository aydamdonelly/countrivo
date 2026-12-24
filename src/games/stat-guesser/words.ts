/*
 * Everything Stat Guesser says, in English and German, made from data: the question of a round, a value as
 * a person says it (`5 million`, `513,000 km²`, `42.7%`), the same value on the ruler where room is short
 * (`5M`, `5 Mio.`), how a guess stands to a reference country and how far it was off. Pure and free of data
 * files, so the board in the browser and the view on the server write the same lines.
 */
import { MAGNITUDE_STATS, type GuessStat } from "@/lib/game-logic/stat-guesser/anchors";
import { joinAnd, keepUnits } from "@/i18n/format";
import { germanCountry, isPluralCountry, MAL, sentenceStart } from "@/i18n/german";
import type { Locale, Localized } from "@/i18n/locale";
import { inSentence, possessive, type SeenCountry } from "@/games/quick-words";

const MAGNITUDE: ReadonlySet<string> = new Set(MAGNITUDE_STATS);
function isMagnitudeStat(stat: GuessStat): boolean {
  return MAGNITUDE.has(stat);
}

const NAMES: Localized<Record<GuessStat, string>> = {
  en: {
    population: "Population", "area-km2": "Area", gdp: "GDP", "gdp-per-capita": "GDP per person",
    "urban-population-pct": "Share living in cities", "internet-users-pct": "Share of people online", "forest-coverage-pct": "Forest cover, share of land",
  },
  de: {
    population: "Bevölkerung", "area-km2": "Fläche", gdp: "BIP gesamt", "gdp-per-capita": "BIP pro Kopf",
    "urban-population-pct": "Stadtbevölkerung", "internet-users-pct": "Internetnutzung", "forest-coverage-pct": "Waldanteil",
  },
};

/** The short name of a statistic: `Population`, `GDP per person`; `Bevölkerung`, `BIP pro Kopf`. German: the names of src/content/stats.ts. */
export function statName(stat: GuessStat, locale: Locale = "en"): string {
  return NAMES[locale][stat];
}

/** The question of a round: `How many people live in Germany?`, `Wie viele Menschen leben in Deutschland?` */
export function statQuestion(stat: GuessStat, country: SeenCountry, locale: Locale): string {
  if (locale === "de") {
    const inside = germanCountry(country.iso3, country.name, "in"), of = germanCountry(country.iso3, country.name, "of"), nom = germanCountry(country.iso3, country.name, "nom");
    switch (stat) {
      case "population": return `Wie viele Menschen leben ${inside}?`;
      case "area-km2": return `Wie groß ${isPluralCountry(country.iso3) ? "sind" : "ist"} ${nom}?`;
      case "gdp": return `Wie hoch ist das gesamte BIP ${of}?`;
      case "gdp-per-capita": return `Wie hoch ist das BIP pro Kopf ${inside}?`;
      case "urban-population-pct": return `Wie viele Menschen ${inside} leben in Städten?`;
      case "internet-users-pct": return `Wie viele Menschen ${inside} sind im Internet?`;
      case "forest-coverage-pct": return `Wie viel der Fläche ${of} ist Wald?`;
    }
  }
  const called = inSentence(country, "en");
  switch (stat) {
    case "population": return `How many people live in ${called}?`;
    case "area-km2": return `How large is ${called}?`;
    case "gdp": return `How big is ${possessive(country)} GDP?`;
    case "gdp-per-capita": return `What is ${possessive(country)} GDP per person?`;
    case "urban-population-pct": return `What share of people in ${called} live in cities?`;
    case "internet-users-pct": return `What share of people in ${called} are online?`;
    case "forest-coverage-pct": return `How much of ${called} is forest?`;
  }
}

/** A statistic of a country as a headline says it: `Romania’s GDP per person`, `BIP pro Kopf in Rumänien`. */
export function statOf(stat: GuessStat, country: SeenCountry, locale: Locale): string {
  if (locale === "de") {
    const inside = germanCountry(country.iso3, country.name, "in"), of = germanCountry(country.iso3, country.name, "of");
    switch (stat) {
      case "population": return `Bevölkerung ${of}`;
      case "area-km2": return `Fläche ${of}`;
      case "gdp": return `BIP ${of}`;
      case "gdp-per-capita": return `BIP pro Kopf ${inside}`;
      case "urban-population-pct": return `Stadtbevölkerung ${inside}`;
      case "internet-users-pct": return `Internetnutzung ${inside}`;
      case "forest-coverage-pct": return `Waldanteil ${inside}`;
    }
  }
  const own = sentenceStart(possessive(country));
  switch (stat) {
    case "population": return `${own} population`;
    case "area-km2": return `${own} area`;
    case "gdp": return `${own} GDP`;
    case "gdp-per-capita": return `${own} GDP per person`;
    case "urban-population-pct": return `${own} share in cities`;
    case "internet-users-pct": return `${own} share online`;
    case "forest-coverage-pct": return `${own} forest cover`;
  }
}

function grouped(n: number, locale: Locale): string {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, locale === "de" ? "." : ",");
}
function mark(text: string, locale: Locale): string {
  return locale === "de" ? text.replace(".", ",") : text;
}
/** `5`, `10.5`, `1.44`: three significant figures, no trailing zeros. */
function sig3(n: number, locale: Locale): string {
  return mark(String(Number(n.toPrecision(3))), locale);
}

const TIERS: Localized<readonly (readonly [number, string, string])[]> = {
  en: [[1e12, "trillion", "T"], [1e9, "billion", "B"], [1e6, "million", "M"], [1e3, "", "K"]],
  de: [[1e12, "Billionen", " Bio."], [1e9, "Milliarden", " Mrd."], [1e6, "Millionen", " Mio."], [1e3, "", " Tsd."]],
};

/** German counts one of them in the singular: `1 Million`, `1 Milliarde`, and `1,5 Millionen`. */
const ONE_DE: Readonly<Record<string, string>> = { Billionen: "Billion", Milliarden: "Milliarde", Millionen: "Million" };

function bare(value: number, locale: Locale): string {
  const v = Number(value.toPrecision(3)), abs = Math.abs(v);
  for (const [size, word] of TIERS[locale]) if (word && abs >= size) {
    const figure = sig3(v / size, locale);
    return `${figure} ${locale === "de" && figure === "1" ? ONE_DE[word] ?? word : word}`;
  }
  if (abs >= 1000) return grouped(v, locale);
  if (abs >= 10) return String(Math.round(value));
  return mark(String(Number(value.toFixed(2))), locale);
}

function unit(stat: GuessStat, body: string, locale: Locale): string {
  if (stat === "gdp" || stat === "gdp-per-capita") return locale === "de" ? `${body} $` : `$${body}`;
  if (stat === "area-km2") return `${body} km²`;
  return body;
}

/**
 * A value as the board says it: `5 million`, `$15.9 billion`, `513,000 km²`, `42.7%`; in German
 * `5 Millionen`, `15,9 Milliarden $`, `513.000 km²`, `42,7 %`. A share keeps one decimal for a true value
 * and none for a step of the ruler.
 */
export function valueText(stat: GuessStat, value: number, locale: Locale = "en"): string {
  if (!isMagnitudeStat(stat)) {
    const shown = mark(Number.isInteger(value) ? String(value) : value.toFixed(1), locale);
    return keepUnits(locale === "de" ? `${shown} %` : `${shown}%`);
  }
  return keepUnits(unit(stat, bare(value, locale), locale));
}

/** The same value where room is short, on the ruler: `1.4B`, `$250`, `23K km²`; `1,4 Mrd.`, `250 $`. */
export function shortValue(stat: GuessStat, value: number, locale: Locale = "en", digits = 2): string {
  if (!isMagnitudeStat(stat)) return keepUnits(locale === "de" ? `${Math.round(value)} %` : `${Math.round(value)}%`);
  const abs = Math.abs(value), tier = TIERS[locale].find(([size]) => abs >= size);
  const body = tier ? `${mark(String(Number((value / tier[0]).toPrecision(digits))), locale)}${tier[2]}` : String(Math.round(value));
  return unit(stat, body, locale);
}

/** `2.1`, `14`, `1,250`: how many times, as a figure. */
function times(k: number, locale: Locale): string {
  return k < 10 ? mark(k.toFixed(1), locale) : grouped(k, locale);
}

interface Words {
  spot: string;
  timesOff: (figure: string, high: boolean) => string;
  /** A share is told by its figures: "points" are what the game pays, so the word never stands for percent here. */
  shareOff: (count: number, high: boolean) => string;
  about: (figure: string, name: string, area: boolean) => string;
  under: (figure: string, name: string, area: boolean) => string;
  same: (name: string, area: boolean) => string;
  above: (count: number, name: string) => string;
  below: (count: number, name: string) => string;
  level: (name: string) => string;
  here: (names: readonly string[]) => string;
  off: (percent: number) => string;
  instead: (guess: string, actual: string) => string;
}

const TEXT: Localized<Words> = {
  en: {
    spot: "Spot on",
    timesOff: (figure, high) => `${figure} times too ${high ? "high" : "low"}`,
    shareOff: (count, high) => `Too ${high ? "high" : "low"} by ${count}`,
    about: (figure, name) => `about ${figure} times ${name}`,
    under: (figure, name, area) => `${name} ${area ? "is" : "has"} about ${figure} times this`,
    same: name => `about the same as ${name}`,
    above: (count, name) => `${count} more than ${name}`,
    below: (count, name) => `${count} less than ${name}`,
    level: name => `level with ${name}`,
    here: names => `${joinAnd(names, "en")} ${names.length === 1 ? "is" : "are"} here too.`,
    off: percent => `${percent}% off`,
    instead: (guess, actual) => `${guess} instead of ${actual}`,
  },
  de: {
    spot: "Volltreffer",
    timesOff: (figure, high) => `${figure}${MAL} zu ${high ? "hoch" : "niedrig"}`,
    shareOff: (count, high) => `Um ${count} zu ${high ? "hoch" : "niedrig"}`,
    about: (figure, name, area) => `etwa ${figure}${MAL} so ${area ? "groß" : "viel"} wie ${name}`,
    under: (figure, name, area) => `${name} ${area ? "ist" : "hat"} etwa ${figure}${MAL} so ${area ? "groß" : "viel"}`,
    same: (name, area) => `etwa so ${area ? "groß" : "viel"} wie ${name}`,
    above: (count, name) => `${count} mehr als ${name}`,
    below: (count, name) => `${count} weniger als ${name}`,
    level: name => `gleichauf mit ${name}`,
    here: names => `Auch hier: ${joinAnd(names, "de")}.`,
    off: percent => `${percent} % daneben`,
    instead: (guess, actual) => `${guess} statt ${actual}`,
  },
};

/** `2.1 times too low`, `14 times too high`, `Too high by 6` for a share, `Spot on`. */
export function gapText(stat: GuessStat, guess: number, actual: number, locale: Locale = "en"): string {
  const t = TEXT[locale];
  if (isMagnitudeStat(stat)) {
    const r = guess / actual;
    if (!(r > 0) || Math.abs(Math.log10(r)) < Math.log10(1.05)) return t.spot;
    return t.timesOff(times(r >= 1 ? r : 1 / r, locale), r > 1);
  }
  const d = guess - actual, n = Math.round(Math.abs(d));
  return n === 0 ? t.spot : t.shareOff(n, d > 0);
}

/**
 * How far a guess missed, on the scale the points are given on: 0 is the truth, 1 and more is where a round scores
 * nothing (ten times off, or 25 points of a share). It compares rounds of different statistics.
 */
export function missSize(stat: GuessStat, guess: number, actual: number): number {
  if (!isMagnitudeStat(stat)) return Math.abs(guess - actual) / 25;
  return guess > 0 && actual > 0 ? Math.abs(Math.log10(guess / actual)) : Infinity;
}

/** How far a guess was off, as a headline tells the best round: `9% off`, `2.1 times too high`, `20% instead of 50%`, `spot on`. */
export function missText(stat: GuessStat, guess: number, actual: number, locale: Locale = "en"): string {
  const t = TEXT[locale], spot = locale === "de" ? "Volltreffer" : "spot on";
  if (isMagnitudeStat(stat)) {
    const r = guess / actual, percent = Math.round(Math.abs(r - 1) * 100);
    if (!(r > 0) || percent < 1) return spot;
    if (r <= 1.5 && r >= 1 / 1.5) return t.off(percent);
    return t.timesOff(times(r >= 1 ? r : 1 / r, locale), r > 1);
  }
  const said = shortValue(stat, guess, locale), is = shortValue(stat, actual, locale);
  return said === is ? spot : t.instead(said, is);
}

/**
 * The line under the number while the pin moves: the guess against the nearer of the two reference countries.
 * `about 4 times Jamaica`, `Jamaica has about 3 times this`, `12 more than Egypt`.
 */
export function relationText(stat: GuessStat, value: number, refs: readonly (SeenCountry & { value: number })[], locale: Locale): string {
  const t = TEXT[locale], magnitude = isMagnitudeStat(stat);
  if (!refs.length) return "";
  const distance = (ref: { value: number }) => magnitude ? Math.abs(Math.log(value / ref.value)) : Math.abs(value - ref.value);
  const ref = refs.reduce((near, next) => distance(next) < distance(near) ? next : near);
  const name = inSentence(ref, locale), area = stat === "area-km2";
  if (!magnitude) {
    const d = Math.round(value - ref.value);
    if (d === 0) return t.level(locale === "de" ? germanCountry(ref.iso3, ref.name, "dat") : name);
    return d > 0 ? t.above(d, name) : t.below(-d, name);
  }
  const r = value / ref.value;
  const figure = (k: number) => k < 3 ? mark(String(Number(k.toFixed(1))), locale) : grouped(Number(k.toPrecision(2)), locale);
  if (r >= 1.25) return t.about(figure(r), name, area);
  if (r <= 0.8) return t.under(figure(1 / r), sentenceStart(name), area);
  return t.same(name, area);
}

/**
 * The countries that may be named beside an answer: those within 15 % of it, or a point and a half of a share. The deal
 * keeps the three nearest of every country, and beside the largest and the smallest the third is far away: under
 * China's 1.41 billion the line said that the United States are here too.
 */
export function standsBeside(stat: GuessStat, value: number, actual: number): boolean {
  return missSize(stat, value, actual) <= 0.06;
}

/** `Portugal, Greece and the Netherlands are here too.` The names come as they stand in a sentence (`inSentence`). */
export function contextLine(names: readonly string[], locale: Locale = "en"): string {
  return names.length ? sentenceStart(TEXT[locale].here(names)) : "";
}
