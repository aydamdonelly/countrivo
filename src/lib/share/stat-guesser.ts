/**
 * Stat Guesser share text (concept 5.6). Spoiler-free: no country, stat or value.
 *
 *   Countrivo Stat Guesser 12 Oct
 *   412 of 600
 *   🟩🟨🟩⬜🟩
 *   https://countrivo.com/games/stat-guesser?via=share
 *
 * One square per round by the round's points before doubling: green 80 or more, yellow 50
 * to 79, white below 50. The link stays a full https URL on the last line so it auto-links.
 */
import type { Locale } from "@/i18n/locale";
import { shareDate, shareLink } from "./locale-link";

interface StatGuesserShareInput {
  total: number;
  max: number;
  /** Points per round before doubling, 0 to 100. */
  points: readonly number[];
  practice?: boolean;
}

function statGuesserSquare(points: number): string {
  if (points >= 80) return "🟩";
  if (points >= 50) return "🟨";
  return "⬜";
}

export function buildStatGuesserShareText(input: StatGuesserShareInput, dateKey: string, locale: Locale = "en"): string {
  const german = locale === "de";
  const head = input.practice ? german ? "Countrivo Stat Guesser Übung" : "Countrivo Stat Guesser practice" : `Countrivo Stat Guesser ${shareDate(dateKey, locale)}`.trim();
  return [head, `${input.total} ${german ? "von" : "of"} ${input.max}`, input.points.map(statGuesserSquare).join(""), shareLink("stat-guesser", locale)].join("\n");
}
