/**
 * Capital Quiz share text. Practice only, so no date. Spoiler-free: the score and one square
 * per country, in board order, and never a country or a city.
 *
 *   Countrivo Capital Quiz practice, Europe
 *   8 of 10
 *   🟩🟩🟥🟩🟩🟩🟥🟩🟩🟩
 *   https://countrivo.com/games/capital-quiz?via=share
 *
 * A German share says it in German and links to the German page. The link sits alone on the last line like
 * every other share, so it auto-links.
 */
import { localePath, type Locale } from "@/i18n/locale";
import { withShareSource } from "@/lib/share-source";

interface CapitalQuizShareInput {
  score: number;
  total: number;
  /** Right or wrong per country, in board order. */
  hits: readonly boolean[];
  /** The continent filter's name in the language of the share, or null for the whole world. */
  scope: string | null;
}

export function buildCapitalQuizShare(input: CapitalQuizShareInput, locale: Locale = "en"): string {
  const german = locale === "de";
  return [
    `Countrivo Capital Quiz${german ? ", Übung" : " practice"}${input.scope ? `, ${input.scope}` : ""}`,
    `${input.score} ${german ? "von" : "of"} ${input.total}`,
    input.hits.map((ok) => (ok ? "🟩" : "🟥")).join(""),
    withShareSource(`https://countrivo.com${localePath(locale, "/games/capital-quiz")}`, "share"),
  ].join("\n");
}
