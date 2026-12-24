/*
 * How a player and a result are written on today's boards, wherever they stand: the rail beside a
 * game, the result, the home, the leaderboard. Pure; every function takes the reader's language.
 */
import { scoreText } from "@/i18n/format";
import type { Locale, Localized } from "@/i18n/locale";
import { gamePresentation } from "@/content/table";
import { stripScore } from "@/ui/result-format";

const GUEST: Localized<string> = { en: "Guest", de: "Gast" };
const MISSED: Localized<string> = { en: "not found", de: "nicht gefunden" };
/** Blind Pick counts the ranks above the best assignment there was: the fewer, the better. */
const OVER: Localized<string> = { en: "over perfect", de: "über dem Optimum" };

/** A player without a name is a guest. The stored `guest-1a2b3c4d` is never shown. */
export function playerName(name: string | null | undefined, locale: Locale): string {
  return name && !name.startsWith("guest-") ? name : GUEST[locale];
}

/** True for a name somebody chose. */
export function isChosenName(name: string | null | undefined): name is string {
  return !!name && !name.startsWith("guest-");
}

/** A result in a column of results of the same game: `541`, `4/6`, `+38`, `not found`. The column says which game it is. */
export function boardResult(slug: string, display: string, locale: Locale): string {
  if (/^X\b|^X\//.test(display)) return MISSED[locale];
  const { value } = stripScore(slug, display, locale);
  return value;
}

/** The same result where no column explains it: `541 of 600`, `found in 4`, `8 flags`, `38 over perfect`. */
export function fullResult(slug: string, display: string, locale: Locale): string {
  if (slug === "geo-wordle") {
    const guesses = display.match(/^(\d)\/6$/)?.[1];
    if (!guesses) return MISSED[locale];
    return locale === "de" ? `in ${guesses} gefunden` : `found in ${guesses}`;
  }
  const over = slug === "blind-pick" ? display.match(/^\+(\d+)$/)?.[1] : undefined;
  return over ? `${over} ${OVER[locale]}` : scoreText(display, locale);
}

/** The question a result asks somebody else, in the sense of its game: more points, fewer guesses, closer to perfect. */
export function beatQuestion(slug: string, display: string, locale: Locale): string {
  const german = locale === "de";
  if (slug === "geo-wordle") {
    const guesses = Number(display.match(/^(\d)\/6$/)?.[1] ?? 0);
    if (guesses === 1) return german ? "Findest du das Land auch im ersten Versuch?" : "Can you find the country on the first guess too?";
    if (guesses) return german ? `Findest du das Land in weniger als ${guesses} Versuchen?` : `Can you find the country in fewer than ${guesses} guesses?`;
    return german ? "Findest du das Land?" : "Can you find the country?";
  }
  if (slug === "blind-pick") {
    const over = display.match(/^\+(\d+)$/)?.[1];
    if (over) return german ? `Bleibst du unter ${over} Plätzen über dem Optimum?` : `Can you stay under ${over} over perfect?`;
    return german ? "Schaffst du es auch perfekt?" : "Can you be perfect too?";
  }
  const result = fullResult(slug, display, locale);
  return german ? `Schaffst du mehr als ${result}?` : `Can you beat ${result}?`;
}

export function gameTitle(slug: string): string {
  return gamePresentation(slug)?.title ?? slug;
}
