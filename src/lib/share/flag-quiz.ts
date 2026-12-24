/**
 * Flag Quiz share text (concept 5.4). Spoiler-free: the points and one square per flag, in
 * board order, and never a country name.
 *
 *   Countrivo Flag Quiz 12 Oct
 *   11 of 13
 *   🟩🟩🟩🟩🟩🟩🟩🟥🟩🟩
 *   countrivo.com/games/flag-quiz?via=share
 */

import type { Locale } from "@/i18n/locale";
import { shareDate, shareLink } from "./locale-link";

interface FlagQuizShareInput {
  points: number;
  max: number;
  /** Right or wrong per flag, in board order. */
  hits: readonly boolean[];
  /** Berlin `YYYY-MM-DD`. */
  dateKey: string;
  practice: boolean;
}

function head(dateKey: string, practice: boolean, locale: Locale): string {
  const date = shareDate(dateKey, locale);
  return practice ? locale === "de" ? "Countrivo Flag Quiz Übung" : "Countrivo Flag Quiz practice" : `Countrivo Flag Quiz${date ? ` ${date}` : ""}`;
}

export function buildFlagQuizShareText(input: FlagQuizShareInput, locale: Locale = "en"): string {
  return [
    head(input.dateKey, input.practice, locale),
    `${input.points} ${locale === "de" ? "von" : "of"} ${input.max}`,
    input.hits.map((ok) => (ok ? "🟩" : "🟥")).join(""),
    shareLink("flag-quiz", locale, true),
  ].join("\n");
}

interface FlagSprintShareInput {
  /** Right answers. */
  correct: number;
  /** Right or wrong per answered flag, in board order. */
  hits: readonly boolean[];
  seconds: number;
  /** Berlin `YYYY-MM-DD`. */
  dateKey: string;
  practice: boolean;
}

/**
 * The sprint share text: the count in the headline and one square per answered flag, ten to
 * a line, never a country name.
 *
 *   Countrivo Flag Quiz 25 Nov: 11 flags in 20 s
 *   🟩🟩🟥🟩🟩🟩🟩🟩🟩🟥
 *   🟩🟩🟩
 *   countrivo.com/games/flag-quiz?via=share
 */
export function buildFlagSprintShareText(input: FlagSprintShareInput, locale: Locale = "en"): string {
  const count = locale === "de" ? `${input.correct} ${input.correct === 1 ? "Flagge" : "Flaggen"} in ${input.seconds} s` : `${input.correct} ${input.correct === 1 ? "flag" : "flags"} in ${input.seconds} s`;
  const squares = input.hits.map((ok) => (ok ? "🟩" : "🟥"));
  const lines: string[] = [];
  for (let i = 0; i < squares.length; i += 10) lines.push(squares.slice(i, i + 10).join(""));
  return [`${head(input.dateKey, input.practice, locale)}: ${count}`, ...lines, shareLink("flag-quiz", locale, true)].join("\n");
}
