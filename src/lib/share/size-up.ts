/**
 * Size Up share text. Spoiler-free: the score and one square per round by points, never a
 * country.
 *
 *   Countrivo Size Up 22 Dec
 *   431 of 600
 *   🟩🟩🟨🟩🟥
 *   https://countrivo.com/games/size-up?via=share
 *
 * The head carries the board's date for a daily and reads "Countrivo Size Up practice" for a
 * practice board. A square is green from 80 points, yellow from 50, red below. The link sits
 * alone on the last line like every other share, so it auto-links. A result played in German is
 * shared in German and links to the German page:
 *
 *   Countrivo Size Up 22. Dez.
 *   431 von 600
 *   🟩🟩🟨🟩🟥
 *   https://countrivo.com/de/games/size-up?via=share
 */
import type { Locale } from "@/i18n/locale";
import { localShareUrl, shortDate } from "./short-date";

interface SizeUpShareInput {
  total: number;
  max: number;
  /** Points per round before doubling, 0 to 100. */
  points: readonly number[];
  practice?: boolean;
}

export function buildSizeUpShare(input: SizeUpShareInput, dateKey?: string, locale: Locale = "en"): string {
  const date = input.practice || !dateKey ? "" : shortDate(dateKey, locale);
  return [
    date ? `Countrivo Size Up ${date}` : locale === "de" ? "Countrivo Size Up Übung" : "Countrivo Size Up practice",
    `${input.total} ${locale === "de" ? "von" : "of"} ${input.max}`,
    input.points.map((p) => (p >= 80 ? "🟩" : p >= 50 ? "🟨" : "🟥")).join(""),
    localShareUrl("size-up", locale),
  ].join("\n");
}
