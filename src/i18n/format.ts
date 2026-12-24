/*
 * Figures and lists in the reader's language. Pure and hand-made where a server and a browser could
 * disagree (their Intl data differs), so the first HTML and the hydrated page always match.
 */
import type { Locale } from "@/i18n/locale";

/** `1,234,567` and `1.234.567`, with up to `digits` decimals and no trailing zeros. */
export function formatPlain(value: number, locale: Locale = "en", digits = 0): string {
  const text = Math.abs(value).toFixed(digits);
  const [whole, fraction = ""] = text.split(".");
  const decimals = fraction.replace(/0+$/, "");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, locale === "de" ? "." : ",");
  const sign = value < 0 && Number(text) !== 0 ? "-" : "";
  return `${sign}${grouped}${decimals ? `${locale === "de" ? "," : "."}${decimals}` : ""}`;
}

/** `1200 of 1,200` as `1,200 of 1,200`: a stored score holds its first figure without a separator. English marks, as everything stored. */
export function groupDigits(text: string): string {
  return text.replace(/\d{4,}/g, digits => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ","));
}

/** The decimal mark of the language on a number that is already rounded: `6.7` and `6,7`. */
export function decimal(text: string | number, locale: Locale = "en"): string {
  return locale === "de" ? String(text).replace(".", ",") : String(text);
}

/** `35%` and `35 %`. */
export function percent(value: number, locale: Locale = "en", digits = 0): string {
  return locale === "de" ? `${decimal(value.toFixed(digits), locale)} %` : `${value.toFixed(digits)}%`;
}

const UNIT = /(\d) (?=%|\$|km\b|km²|sq mi\b|(?:million|billion|trillion|Million(?:en)?|Milliarden?|Billion(?:en)?)\b|(?:Tsd|Mio|Mrd|Bio)\.)/g;

/**
 * A figure and its unit never part at the end of a line: `20 % statt 50 %`, `1,576 km from France`; `US-Dollar` stays
 * whole too. For the screen; a shared text keeps its plain spaces.
 */
export function keepUnits(text: string): string {
  return text.replace(UNIT, "$1\u00a0").replaceAll("US-Dollar", "US-\u2060Dollar");
}

/** `A`, `A and B`, `A, B and C`; `A, B und C`. */
export function joinAnd(items: readonly string[], locale: Locale = "en"): string {
  if (items.length < 2) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} ${locale === "de" ? "und" : "and"} ${items[items.length - 1]}`;
}

/**
 * A run's score as it is stored, in the reader's language. The database keeps one English text per run
 * (`412 of 600`, `7 in a row`, `11 flags`, `9 right`, `4/6`, `+14`, `Perfect`), because one board serves both
 * languages; it is translated where it is shown and never where it is saved.
 */
export function scoreText(display: string, locale: Locale = "en"): string {
  const text = groupDigits(display);
  if (locale === "en") return text;
  return text
    .replace(/(\d),(?=\d{3}\b)/g, "$1.")
    .replace(/\bof\b/, "von")
    .replace(/\bin a row\b/, "in Folge")
    .replace(/\b1 flag\b/, "1 Flagge")
    .replace(/\bflags\b/, "Flaggen")
    .replace(/\bright\b/, "richtig")
    .replace(/^Perfect$/, "Perfekt")
    .replace(/^Finished$/, "Fertig");
}
