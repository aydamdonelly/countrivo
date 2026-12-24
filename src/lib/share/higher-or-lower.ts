/**
 * Higher or Lower share text (concept 5.5). Spoiler-safe: the stat is public (the home card
 * names it), the countries are not.
 *
 *   Countrivo Higher or Lower 12 Oct
 *   11 of 13 on population
 *   🟩🟩🟩🟩🟥🟩🟩🟩🟥🟩
 *   countrivo.com/games/higher-or-lower?via=share
 *
 * Practice carries the streak and no squares (it has no fixed length).
 */

import type { Locale } from "@/i18n/locale";
import { shareDate, shareLink } from "./locale-link";

interface HigherOrLowerShareInput {
  practice: boolean;
  /** `YYYY-MM-DD`, the board's Berlin day. */
  dateKey: string;
  /** `population`, `land area`. */
  noun: string;
  points: number;
  max: number;
  streak: number;
  /** One per call made, in order. */
  hits: readonly boolean[];
}

/** `12 Oct` from `2026-10-12`; an unexpected key passes through unchanged. */
function shareDay(dateKey: string, locale: Locale = "en"): string {
  return shareDate(dateKey, locale) || dateKey;
}

/** `noun` arrives in the language of the text: `population`, `Einwohnerzahl`. A German text links to the German page. */
export function buildHigherOrLowerShareText(input: HigherOrLowerShareInput, locale: Locale = "en"): string {
  const url = shareLink("higher-or-lower", locale, true), german = locale === "de";
  if (input.practice) {
    return [german ? "Countrivo Higher or Lower Übung" : "Countrivo Higher or Lower practice", german ? `${input.streak} in Folge, ${input.noun}` : `${input.streak} in a row on ${input.noun}`, url].join("\n");
  }
  return [
    `Countrivo Higher or Lower ${shareDay(input.dateKey, locale)}`,
    german ? `${input.points} von ${input.max}, ${input.noun}` : `${input.points} of ${input.max} on ${input.noun}`,
    input.hits.map((h) => (h ? "🟩" : "🟥")).join(""),
    url,
  ].join("\n");
}
