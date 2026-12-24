/*
 * How Stat Guesser prints its numbers and lines on the server (run pages, the board without scripts). The
 * words themselves live in words.ts, which a browser can load; this file adds what needs the data: the year
 * of a statistic.
 */
import type { Locale } from "@/i18n/locale";

export { statName, valueText } from "./words";

/** The one-word read of a finished board against the target of 300. */
export function gradeWord(total: number, locale: Locale = "en"): string {
  if (locale === "de") return total >= 450 ? "Scharf geschätzt." : total >= 300 ? "Über dem Ziel." : "Unter dem Ziel.";
  if (total >= 450) return "Sharp.";
  if (total >= 300) return "Beat par.";
  return "Short of par.";
}
