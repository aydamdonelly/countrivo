/*
 * Every sentence Size Up writes, in both languages. Data-free: the rules, the German article table and nothing
 * else, so the board (a client file), the form without JavaScript, the run page and the projector all import it.
 *
 * A stored board keeps the English name it was dealt with. What a reader sees is made here, when a view is made:
 * the projector hands in the name of the language and gets back the forms a sentence needs (`placeWords`). A
 * view carries those forms and never a country code, so the sentences of the board are written without one.
 *
 * German needs three things English does not: the case after "neben" (`den Niederlanden`), the plural verb of a
 * country that is one (`Wie groß sind die Niederlande?`) and a comma in a number. All three are settled here.
 */
import { englishCountry } from "@/i18n/english";
import { germanCountry, MAL } from "@/i18n/german";
import type { Locale } from "@/i18n/locale";
import { STEPS_PER_DOUBLING, formatTimes } from "./rules";

/** A country as the sentences of one language need it. */
export interface PlaceWords {
  /** The bare name, for a label: `Netherlands`, `Niederlande`. */
  name: string;
  /** Inside a sentence, as its subject: `the Netherlands`, `die Niederlande`. */
  called: string;
  /** After "next to" and "neben": `the Netherlands`, `den Niederlanden`. */
  beside: string;
  /** German only: the name is a plural and takes `sind`. */
  many: boolean;
}

/** Names whose own words change after "neben" and that the shared table writes in the nominative. */
const GERMAN_BESIDE: Readonly<Record<string, string>> = { VCT: "St. Vincent und den Grenadinen" };

/** The forms of one country in one language. `name` is the name of that language already. */
export function placeWords(locale: Locale, iso3: string, name: string): PlaceWords {
  if (locale === "en") {
    const called = englishCountry(iso3, name);
    return { name, called, beside: called, many: false };
  }
  const beside = GERMAN_BESIDE[iso3] ?? germanCountry(iso3, name, "dat");
  // The dative article of a plural is "den"; no other group has it there.
  return { name, called: germanCountry(iso3, name, "nom"), beside, many: beside.startsWith("den ") };
}

const NBSP = "\u00a0";

/** An article stays with the word after it: no line of a sentence ends with "the" or "die". */
export function held(text: string): string {
  return text.replace(/^(the|der|die|das|den|dem|des) /i, `$1${NBSP}`).replace(/ (the|der|die|das|den|dem|des) /g, ` $1${NBSP}`);
}

/** `The Netherlands`, `Die Niederlande`: a name at the start of a sentence. */
export function startOf(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** `6.7` and `6,7`. */
export function timesFigure(ratio: number, locale: Locale): string {
  const text = formatTimes(ratio);
  return locale === "de" ? text.replace(".", ",") : text;
}

function grouped(whole: number, locale: Locale): string {
  return String(Math.round(whole)).replace(/\B(?=(\d{3})+(?!\d))/g, locale === "de" ? "." : ",");
}

/**
 * `2.38 million km²` and `2,38 Mio. km²`, `357,114 km²` and `357.114 km²`. The digits are those of
 * `formatArea` in the rules; only the marks and the word differ. Number and unit are held together.
 */
export function areaText(km2: number, locale: Locale): string {
  if (km2 >= 1_000_000) {
    const millions = km2 / 1_000_000;
    const digits = millions >= 100 ? 0 : millions >= 10 ? 1 : 2;
    const written = digits ? millions.toFixed(digits).replace(/\.?0+$/, "") : millions.toFixed(0);
    return locale === "de" ? `${written.replace(".", ",")}${NBSP}Mio.${NBSP}km²` : `${written}${NBSP}million${NBSP}km²`;
  }
  return `${grouped(km2, locale)}${NBSP}km²`;
}

/** A size the slider stated, with three digits that count: it was a guess, and six digits would claim to know it to the kilometre. */
export function guessAreaText(km2: number, locale: Locale): string {
  if (!(km2 >= 1000)) return areaText(km2, locale);
  const unit = 10 ** (Math.floor(Math.log10(km2)) - 2);
  return areaText(Math.round(km2 / unit) * unit, locale);
}

/**
 * What the slider says, as the answer to the question above it: `about 2.4 times as big`, `about 35% as big`,
 * `about the same size`. The country is not named again: it stands in the question and under its shape, and a
 * line that changes with every pixel has to be short enough to stay in its place.
 */
export function sizeAnswer(step: number, locale: Locale): string {
  const ratio = 2 ** (step / STEPS_PER_DOUBLING);
  if (ratio >= 0.95 && ratio <= 1.05) return locale === "de" ? "etwa gleich groß" : "about the same size";
  if (ratio > 1) return locale === "de" ? `etwa ${timesFigure(ratio, locale)}${MAL} so${NBSP}groß` : `about ${timesFigure(ratio, locale)}${NBSP}times as${NBSP}big`;
  const share = timesFigure(ratio * 100, locale);
  return locale === "de" ? `etwa ${share}${NBSP}% so${NBSP}groß` : `about ${share}% as${NBSP}big`;
}

/** The same with the country, for a screen reader and for a list: `about 2.4 times Germany`, `etwa 2,4-mal so groß wie Deutschland`. */
export function sizeLine(reference: Pick<PlaceWords, "called">, step: number, locale: Locale): string {
  const ratio = 2 ** (step / STEPS_PER_DOUBLING);
  const country = held(reference.called);
  if (ratio >= 0.95 && ratio <= 1.05) return locale === "de" ? `etwa so groß wie ${country}` : `about the size of ${country}`;
  if (ratio > 1) return locale === "de" ? `etwa ${timesFigure(ratio, locale)}${MAL} so groß wie ${country}` : `about ${timesFigure(ratio, locale)} times ${country}`;
  const share = timesFigure(ratio * 100, locale);
  return locale === "de" ? `etwa ${share}${NBSP}% so groß wie ${country}` : `about ${share}% of ${country}`;
}

/** How a guess stands to the truth. */
export type Gap =
  /** Within a percent and a half: nothing to tell apart. */
  | { kind: "exact" }
  /** Less than twice off: `12% too big`. */
  | { kind: "percent"; over: boolean; percent: number }
  /** Twice off and more: `3 times too small`. */
  | { kind: "times"; over: boolean; times: number };

export function gapOf(guessArea: number, truthArea: number): Gap {
  if (!(guessArea > 0) || !(truthArea > 0)) return { kind: "exact" };
  const ratio = guessArea / truthArea;
  if (Math.abs(ratio - 1) < 0.015) return { kind: "exact" };
  const over = ratio > 1;
  if (ratio >= 2 || ratio <= 0.5) return { kind: "times", over, times: over ? ratio : 1 / ratio };
  // Under twice off is never "100%": that would read as twice.
  return { kind: "percent", over, percent: Math.min(99, Math.max(1, Math.round(Math.abs(ratio - 1) * 100))) };
}

/** The verdict of a round as one figure: `12% too big`, `3 times too small`, `Spot on`; `12 % zu groß`, `3-mal zu klein`, `Auf den Punkt`. */
export function gapText(gap: Gap, locale: Locale): string {
  if (gap.kind === "exact") return locale === "de" ? "Auf den Punkt" : "Spot on";
  if (locale === "de") {
    const way = gap.over ? "zu groß" : "zu klein";
    return gap.kind === "percent" ? `${gap.percent}${NBSP}% ${way}` : `${timesFigure(gap.times, locale)}${MAL} ${way}`;
  }
  const way = gap.over ? "too big" : "too small";
  return gap.kind === "percent" ? `${gap.percent}% ${way}` : `${timesFigure(gap.times, locale)} times ${way}`;
}

/** The same after a name, for a headline: `Belgium, 12% too big`. */
export function gapHeadline(name: string, gap: Gap, locale: Locale): string {
  const text = gapText(gap, locale);
  return `${name}, ${gap.kind === "exact" ? text.charAt(0).toLowerCase() + text.slice(1) : text}`;
}

interface Sized extends PlaceWords {
  area: number;
}

/**
 * The one fact after a lock. `Algeria is 2.38 million km², 6.7 times Germany.` and, for a country that is the
 * smaller one, `Belgium is 30,528 km². South Korea is 3.3 times as big.` In German `Algerien ist 2,38 Mio. km²
 * groß, 6,7-mal so groß wie Deutschland.` and `Die Niederlande sind 41.865 km² groß. Die USA sind 3,3-mal so groß.`
 */
export function factText(reference: Sized, target: Sized, locale: Locale): string {
  const ratio = target.area / reference.area;
  const first = startOf(held(target.called)), second = held(reference.called);
  if (locale === "de") {
    const size = `${first} ${target.many ? "sind" : "ist"} ${areaText(target.area, locale)} groß`;
    return ratio >= 1
      ? `${size}, ${timesFigure(ratio, locale)}${MAL} so groß wie ${second}.`
      : `${size}. ${startOf(second)} ${reference.many ? "sind" : "ist"} ${timesFigure(1 / ratio, locale)}${MAL} so groß.`;
  }
  const size = `${first} is ${areaText(target.area, locale)}`;
  return ratio >= 1 ? `${size}, ${timesFigure(ratio, locale)}${NBSP}times ${second}.` : `${size}. ${startOf(second)} is ${timesFigure(1 / ratio, locale)}${NBSP}times as big.`;
}

/** The true relation alone, for the run page: `6.7 times Germany`, `Germany is 6.7 times as big`. */
export function relationText(reference: Sized, target: Sized, locale: Locale): string {
  const ratio = target.area / reference.area;
  const second = held(reference.called);
  if (locale === "de") {
    return ratio >= 1 ? `${timesFigure(ratio, locale)}${MAL} so groß wie ${second}` : `${startOf(second)} ${reference.many ? "sind" : "ist"} ${timesFigure(1 / ratio, locale)}${MAL} so groß`;
  }
  return ratio >= 1 ? `${timesFigure(ratio, locale)}${NBSP}times ${second}` : `${startOf(second)} is ${timesFigure(1 / ratio, locale)}${NBSP}times as big`;
}

/** The words of the board that are not sentences about a pair. */
export interface SizeWords {
  /** The question in three parts around the two names: `How big is`, `next to`, `?`. */
  ask(target: PlaceWords): readonly [before: string, between: string, after: string];
  /** The same as one line, for a screen reader and the form without JavaScript. */
  question(target: PlaceWords, reference: PlaceWords): string;
  /** Under the shapes while sizing, and after the lock. */
  trueSize: string;
  yours: string;
  guess: string;
  smaller: string;
  larger: string;
  hint: string;
  lock: string;
  next: string;
  result: string;
  doubled: string;
  doubledLong: string;
  doubledShort: string;
  of(max: number): string;
  pair(index: number, total: number): string;
  /** What the slider and its group are called. */
  sliderLabel(target: PlaceWords, reference: PlaceWords): string;
  groupLabel(target: PlaceWords): string;
  /** What the drawing shows, while sizing and in a reveal. */
  drawn(target: PlaceWords, reference: PlaceWords, line: string): string;
  drawnTrue(fact: string): string;
  /** What a screen reader hears after a lock. */
  said(line: string): string;
}

export const SIZE_WORDS: Readonly<Record<Locale, SizeWords>> = {
  en: {
    ask: () => ["How big is ", ` next${NBSP}to `, "?"],
    question: (target, reference) => `How big is ${target.called} next to ${reference.beside}?`,
    trueSize: "true size", yours: "yours", guess: "your guess",
    smaller: "Smaller", larger: "Larger",
    hint: "Slide until the size looks right",
    lock: "Lock in", next: "Next", result: "See result",
    doubled: "This round counts double", doubledLong: "2× points", doubledShort: "×2",
    of: max => `of ${max}`,
    pair: (index, total) => `Pair ${index} of ${total}`,
    sliderLabel: (target, reference) => `Size of ${target.called} next to ${reference.beside}`,
    groupLabel: target => `Set the size of ${target.called}`,
    drawn: (target, reference, line) => `${target.name} drawn at ${line}, beside ${reference.beside} at its true size`,
    drawnTrue: fact => `At the true size. ${fact}`,
    said: line => `You said ${line}.`,
  },
  de: {
    ask: target => [target.many ? "Wie groß sind " : "Wie groß ist ", " neben ", "?"],
    question: (target, reference) => `Wie groß ${target.many ? "sind" : "ist"} ${target.called} neben ${reference.beside}?`,
    trueSize: "wahre Größe", yours: "deine Größe", guess: "dein Tipp",
    smaller: "Kleiner", larger: "Größer",
    hint: "Schieb, bis die Größe stimmt",
    lock: "Festlegen", next: "Weiter", result: "Zum Ergebnis",
    doubled: "Diese Runde zählt doppelt", doubledLong: "2× Punkte", doubledShort: "×2",
    of: max => `von ${max}`,
    pair: (index, total) => `Paar ${index} von ${total}`,
    sliderLabel: (target, reference) => `Größe von ${target.name} neben ${reference.beside}`,
    groupLabel: target => `Größe von ${target.name} einstellen`,
    drawn: (target, reference, line) => `${target.name}, gezeichnet ${line}, neben ${reference.beside} in wahrer Größe`,
    drawnTrue: fact => `In wahrer Größe. ${fact}`,
    said: line => `Dein Tipp: ${line}.`,
  },
};
