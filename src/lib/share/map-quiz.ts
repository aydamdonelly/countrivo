/**
 * Map quiz share text. Practice only, so no date. Spoiler-free: the score and one square per country.
 *
 *   Countrivo map quiz, Europe
 *   8 of 10
 *   🟩🟩🟥🟩🟩🟩🟥🟩🟩🟩
 *   https://countrivo.com/quiz/countries-of-europe?via=share
 */
import { localePath, type Locale } from "@/i18n/locale";
import { withShareSource } from "@/lib/share-source";

interface MapQuizShareInput {
  score: number;
  total: number;
  hits: readonly boolean[];
  /** The set's name in the language of the share. */
  scope: string;
  /** The page of the quiz without a language, `/quiz/countries-of-europe`. */
  path: string;
}

export function buildMapQuizShare(input: MapQuizShareInput, locale: Locale = "en"): string {
  const german = locale === "de";
  return [
    `Countrivo ${german ? "Kartenquiz" : "map quiz"}, ${input.scope}`,
    `${input.score} ${german ? "von" : "of"} ${input.total}`,
    input.hits.map(ok => (ok ? "🟩" : "🟥")).join(""),
    withShareSource(`https://countrivo.com${localePath(locale, input.path)}`, "share"),
  ].join("\n");
}
