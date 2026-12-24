/** Small, deterministic text helpers for the result screen (same output on server and client). */
import { groupDigits } from "@/i18n/format";
import { DATE_TAG, NUMBER_TAG, type Locale, type Localized } from "@/i18n/locale";

const WORDS: Localized<readonly string[]> = {
  en: ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"],
  de: ["", "eins", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf"],
};

/** `seven` for 7; undefined outside 2 to 12, where the sub line is left out. */
export function numberWord(n: number, locale: Locale = "en"): string | undefined {
  return Number.isInteger(n) && n >= 2 && n <= 12 ? WORDS[locale][n] : undefined;
}

/** The same word at the start of a sentence (`Two of five`); the figure where there is none. */
export function sentenceNumber(n: number, locale: Locale = "en"): string {
  const word = numberWord(n, locale);
  return word ? word[0].toUpperCase() + word.slice(1) : String(n);
}

/** `1st`, `2nd`, `3rd`, `4th`, `11th`, `21st`; in German `1.`, `2.`. */
export function ordinal(n: number, locale: Locale = "en"): string {
  if (locale === "de") return `${n}.`;
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;
}

/** `Wednesday 25 November` for a Berlin board date key, `Mittwoch, 25. November` in German. */
export function boardDate(dateKey: string, locale: Locale = "en"): string {
  const date = new Date(`${dateKey}T12:00:00Z`);
  if (!Number.isFinite(date.getTime())) return dateKey;
  const text = new Intl.DateTimeFormat(DATE_TAG[locale], { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(date);
  return locale === "de" ? text : text.replace(",", "");
}

/** `Wed 25 Nov`, `Mi., 25. Nov.` */
export function shortBoardDate(dateKey: string, locale: Locale = "en"): string {
  const date = new Date(`${dateKey}T12:00:00Z`);
  if (!Number.isFinite(date.getTime())) return dateKey;
  const text = new Intl.DateTimeFormat(DATE_TAG[locale], { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(date);
  return locale === "de" ? text : text.replace(",", "");
}

/** A count with grouping: `1,200` and `1.200`. */
export function groupedCount(n: number, locale: Locale = "en"): string {
  return Math.round(n).toLocaleString(NUMBER_TAG[locale]);
}

/** Play time as a tile prints it: 25 is `25 sec`, 60 is `1 min`, 90 is `90 sec`, 120 is `2 min`. German says `Sek.` and `Min.` */
export function playTime(seconds: number, locale: Locale = "en"): string {
  const whole = seconds >= 60 && seconds % 60 === 0;
  if (locale === "de") return whole ? `${seconds / 60} Min.` : `${seconds} Sek.`;
  return whole ? `${seconds / 60} min` : `${seconds} sec`;
}

/** The same under a disc of the day's strip, where nine stand side by side on a phone: German takes the unit signs, `1 min`, `20 s`. */
export function discTime(seconds: number, locale: Locale = "en"): string {
  if (locale === "de" && !(seconds >= 60 && seconds % 60 === 0)) return `${seconds} s`;
  return playTime(seconds);
}

/**
 * How long several games take together, the one way the site says it: `about 9 minutes`, `etwa 9 Minuten`. The home
 * page and the chain beside a game both print this, so the day is never "about ten" here and "about 9" there.
 */
export function aboutMinutes(seconds: number, locale: Locale = "en"): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (locale === "de") return minutes === 1 ? "etwa eine Minute" : `etwa ${minutes} Minuten`;
  return minutes === 1 ? "about a minute" : `about ${minutes} minutes`;
}

const DEFAULT_UNITS: Localized<Record<string, string>> = {
  en: {
    "country-draft": "/195", "geo-wordle": "guesses", pinpoint: "/1,200", "flag-quiz": "flags",
    "higher-or-lower": "/13", "stat-guesser": "/600", "blind-pick": "over perfect", "speed-flags": "flags",
    "size-up": "/600", "flag-mixer": "/600",
  },
  de: {
    "country-draft": "/195", "geo-wordle": "Versuche", pinpoint: "/1.200", "flag-quiz": "Flaggen",
    "higher-or-lower": "/13", "stat-guesser": "/600", "blind-pick": "über dem Optimum", "speed-flags": "Flaggen",
    "size-up": "/600", "flag-mixer": "/600",
  },
};

/** A displayed daily score split for the day strip: `142 / 195` to `142` and `/195`. */
export function stripScore(slug: string, display: string | undefined, locale: Locale = "en"): { value: string; unit: string } {
  const unit = DEFAULT_UNITS[locale][slug] ?? "";
  if (!display) return { value: locale === "de" ? "Fertig" : "Done", unit: "" };
  const text = groupDigits(display.trim());
  if (slug === "geo-wordle") return { value: text.replace(/\s+/g, "").replace(/guess(es)?$/i, ""), unit };
  if (slug === "blind-pick") return { value: text, unit };
  const fraction = text.match(/^([+]?\d[\d,  ]*?)\s*(?:\/|of)\s*(\d[\d,  ]*)/i);
  if (fraction) return { value: localDigits(fraction[1].trim(), locale), unit: `/${localDigits(fraction[2].trim(), locale)}` };
  const plain = text.match(/^([+]?\d[\d,  ]*)\s*(.*)$/);
  if (plain) return { value: localDigits(plain[1].trim(), locale), unit: locale === "de" ? unit : plain[2].trim() || unit };
  return { value: text, unit: "" };
}

/** `1,200` as the language groups it. */
function localDigits(text: string, locale: Locale): string {
  return locale === "de" ? text.replace(/,/g, ".") : text;
}
