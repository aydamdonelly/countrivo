/**
 * The "share your day" text: the date, one line per finished daily in table order, the place of the day
 * when it is known, then the link. The home and the last daily's result build it from the same rows.
 * The scores arrive as they are stored (English) and are written in the reader's language here.
 */
import { formatPlain, scoreText } from "@/i18n/format";
import type { Locale, Localized } from "@/i18n/locale";
import { gameShareUrl } from "./share-utils";

interface DayShareRow {
  title: string;
  score: string;
}

/** Where the day ended on the table of all nine, so far. */
interface DayShareStanding {
  rank: number;
  of: number;
  points: number;
}

const STANDING: Localized<(standing: DayShareStanding) => string> = {
  en: ({ rank, of, points }) => `Place ${rank} of ${of} so far, ${formatPlain(points, "en")} points`,
  de: ({ rank, of, points }) => `Platz ${rank} von ${of} bisher, ${formatPlain(points, "de")} Punkte`,
};

export function buildDayShareText(dateKey: string, rows: readonly DayShareRow[], locale: Locale = "en", standing?: DayShareStanding | null): string {
  const lines = rows.map(row => `${row.title}: ${scoreText(row.score, locale)}`);
  if (standing && standing.of > 1) lines.push(STANDING[locale](standing));
  return `Countrivo ${dateKey}\n${lines.join("\n")}\n${gameShareUrl(undefined, "day")}`;
}
