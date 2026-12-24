/*
 * Every word Flag Mixer writes, in both languages. Data-free: the colour maths, the rules and the German article
 * table, so the board (a client file), the form without JavaScript, the run page and the projector all import it.
 *
 * The game reads like mixing paint, not like a tool: a slider says "strong" and "pale", never a percentage, and a
 * mix that missed is "a touch too orange", never a distance. A stored board keeps the English name of its flag;
 * what a reader sees is made here when a view is made.
 */
import { englishCountry } from "@/i18n/english";
import { germanCountry } from "@/i18n/german";
import type { Locale } from "@/i18n/locale";
import type { HueWord, MixFamily } from "./colour";
import type { MixDifference, MixPart } from "./rules";

const NBSP = "\u00a0";

/** Names whose own words change after "von" and that the shared table leaves in the nominative. */
const GERMAN_OF: Readonly<Record<string, string>> = { VCT: "von St. Vincent und den Grenadinen" };

/** A flag's country after "the flag": the words that lead to it and the name with its article. `of ` + `the Netherlands`, `von ` + `Frankreich`, `` + `der Niederlande`. */
export interface FlagOwner {
  lead: string;
  /** The article stays with its noun. */
  name: string;
}

export function flagOwner(locale: Locale, iso3: string, name: string): FlagOwner {
  if (locale === "en") return { lead: "of ", name: englishCountry(iso3, name).replace(/^the /, `the${NBSP}`) };
  const whole = GERMAN_OF[iso3] ?? germanCountry(iso3, name, "of");
  return whole.startsWith("von ") ? { lead: "von ", name: whole.slice(4) } : { lead: "", name: whole.replace(/^(der|des) /, `$1${NBSP}`) };
}

/** `of the Netherlands`, `der Niederlande`. */
export function ownerText(owner: FlagOwner): string {
  return `${owner.lead}${owner.name}`;
}

const HUES: Readonly<Record<Locale, Readonly<Record<HueWord, string>>>> = {
  en: { red: "red", orange: "orange", yellow: "yellow", green: "green", turquoise: "turquoise", blue: "blue", violet: "violet", pink: "pink" },
  de: { red: "rot", orange: "orange", yellow: "gelb", green: "grün", turquoise: "türkis", blue: "blau", violet: "violett", pink: "pink" },
};

/** `green`, `grün`: what the hue slider stands on. */
export function hueWord(hue: HueWord, locale: Locale): string {
  return HUES[locale][hue];
}

const FAMILIES: Readonly<Record<Locale, Readonly<Record<MixFamily, string>>>> = {
  en: { red: "red", orange: "orange", yellow: "yellow", green: "green", blue: "blue" },
  de: { red: "Rot", orange: "Orange", yellow: "Gelb", green: "Grün", blue: "Blau" },
};

/** The colour a round asks for, as a noun: `red`, `Rot`. */
export function familyWord(family: MixFamily, locale: Locale): string {
  return FAMILIES[locale][family];
}

/** `the red`, `das Rot`. */
export function familyNoun(family: MixFamily, locale: Locale): string {
  return locale === "de" ? `das${NBSP}${FAMILIES.de[family]}` : `the${NBSP}${FAMILIES.en[family]}`;
}

/** How vivid a mix is, in five words. The steps are wide in the middle, where a slider is moved most. */
export function vividWord(s: number, locale: Locale): string {
  const level = s < 8 ? 0 : s < 30 ? 1 : s < 55 ? 2 : s < 80 ? 3 : 4;
  return (locale === "de" ? ["grau", "matt", "gedeckt", "kräftig", "leuchtend"] : ["grey", "dull", "soft", "strong", "vivid"])[level];
}

/** How light a mix is, in seven words. */
export function lightWord(l: number, locale: Locale): string {
  const level = l < 6 ? 0 : l < 25 ? 1 : l < 42 ? 2 : l < 59 ? 3 : l < 76 ? 4 : l < 94 ? 5 : 6;
  return (locale === "de" ? ["schwarz", "sehr dunkel", "dunkel", "mittel", "hell", "blass", "weiß"] : ["black", "very dark", "dark", "medium", "light", "pale", "white"])[level];
}

const AMOUNTS: Readonly<Record<Locale, readonly string[]>> = {
  en: ["", "a touch ", "a little ", "", "much "],
  de: ["", "eine Spur ", "etwas ", "", "viel "],
};

/** `too orange`, `zu orange`: one way a mix is off, as it stands after "too". */
function wayWord(way: MixPart["way"], locale: Locale): string {
  if (way === "lighter") return locale === "de" ? "hell" : "light";
  if (way === "darker") return locale === "de" ? "dunkel" : "dark";
  if (way === "vivid") return locale === "de" ? "kräftig" : "vivid";
  if (way === "dull") return locale === "de" ? "matt" : "dull";
  return HUES[locale][way];
}

function partText(part: MixPart, locale: Locale): string {
  return `${AMOUNTS[locale][part.amount]}${locale === "de" ? "zu" : "too"}${NBSP}${wayWord(part.way, locale)}`;
}

const startOf = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * The verdict of a round in colour words, its largest difference alone: `A touch too orange`, `Much too dark`,
 * `Eine Spur zu orange`. The board prints it in the display face, before the points.
 */
export function verdictText(difference: MixDifference, locale: Locale): string {
  if (difference.kind === "different") return locale === "de" ? "Eine andere Farbe" : "A different colour";
  if (difference.kind === "same") return locale === "de" ? (difference.exact ? "Auf den Punkt" : "Fast derselbe Ton") : difference.exact ? "Spot on" : "Almost the same shade";
  return startOf(partText(difference.parts[0], locale));
}

/** The whole difference as a sentence, for the review and a screen reader: `Your mix is a touch too orange and too dull.` */
export function differenceText(difference: MixDifference, locale: Locale): string {
  if (difference.kind === "different") return locale === "de" ? "Deine Mischung ist eine andere Farbe." : "Your mix is a different colour.";
  if (difference.kind === "same") return locale === "de" ? (difference.exact ? "Kein Unterschied zu sehen." : "Fast derselbe Ton.") : difference.exact ? "No visible difference." : "Almost the same shade.";
  const parts = difference.parts.map((part) => partText(part, locale)).join(locale === "de" ? " und " : " and ");
  return locale === "de" ? `Deine Mischung ist ${parts}.` : `Your mix is ${parts}.`;
}

/** The words of the board that are not about one mix. */
export interface MixWords {
  /** The task around the colour word; the country follows it: `Mix the `, ` in the flag `. */
  task: readonly [before: string, between: string];
  /** The same as one line, for a screen reader and the form without JavaScript. */
  taskLine(family: MixFamily, owner: string): string;
  /** After the lock. */
  flag: string;
  flagLine(owner: string): string;
  yourMix: string;
  theFlag: string;
  hue: string;
  vividness: string;
  lightness: string;
  degrees(hue: string, h: number): string;
  level(word: string, value: number): string;
  hint: string;
  lock: string;
  next: string;
  result: string;
  doubled: string;
  of(max: number): string;
  round(index: number, total: number): string;
  groupLabel(family: MixFamily): string;
  /** What the pictures show. */
  mixing(owner: string, family: MixFamily): string;
  mixed(owner: string): string;
  real(owner: string): string;
  swatch: string;
}

export const MIX_WORDS: Readonly<Record<Locale, MixWords>> = {
  en: {
    task: ["Mix the ", " in the flag "],
    taskLine: (family, owner) => `Mix ${familyNoun(family, "en")} in the flag ${owner}`,
    flag: "The flag ", flagLine: owner => `The flag ${owner}`,
    yourMix: "Your mix", theFlag: "The flag",
    hue: "Hue", vividness: "Vividness", lightness: "Lightness",
    degrees: (hue, h) => `${hue}, ${h} degrees`,
    level: (word, value) => `${word}, ${value} of 100`,
    hint: "The striped part is yours. Hue first.",
    lock: "Lock in", next: "Next", result: "See result",
    doubled: "This round counts double",
    of: max => `of ${max}`,
    round: (index, total) => `Flag ${index} of ${total}`,
    groupLabel: family => `Mix ${familyNoun(family, "en")}`,
    mixing: (owner, family) => `The flag ${owner} with your mix in place of ${familyNoun(family, "en")}`,
    mixed: owner => `Your mix in the flag ${owner}`,
    real: owner => `The flag ${owner}`,
    swatch: "Your mix beside the shade in our flag set",
  },
  de: {
    task: ["Misch das ", " in der Flagge "],
    taskLine: (family, owner) => `Misch ${familyNoun(family, "de")} in der Flagge ${owner}`,
    flag: "Die Flagge ", flagLine: owner => `Die Flagge ${owner}`,
    yourMix: "Deine Mischung", theFlag: "Die Flagge",
    hue: "Farbton", vividness: "Leuchtkraft", lightness: "Helligkeit",
    degrees: (hue, h) => `${hue}, ${h} Grad`,
    level: (word, value) => `${word}, ${value} von 100`,
    hint: "Gestreift ist dein Teil. Zuerst der Farbton.",
    lock: "Festlegen", next: "Weiter", result: "Zum Ergebnis",
    doubled: "Diese Runde zählt doppelt",
    of: max => `von ${max}`,
    round: (index, total) => `Flagge ${index} von ${total}`,
    groupLabel: family => `${familyNoun(family, "de")} mischen`,
    mixing: (owner, family) => `Die Flagge ${owner} mit deiner Mischung anstelle von ${FAMILIES.de[family]}`,
    mixed: owner => `Deine Mischung in der Flagge ${owner}`,
    real: owner => `Die Flagge ${owner}`,
    swatch: "Deine Mischung neben dem Ton in unserem Flaggensatz",
  },
};
