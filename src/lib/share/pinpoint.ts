/**
 * Pinpoint share text. One square per pin by how many countries were nearer, never a country.
 *
 *   Countrivo Pinpoint 23 Dec
 *   910 of 1,200
 *   🟩🟨🟩🟧🟩
 *   https://countrivo.com/games/pinpoint?via=share
 *
 * Green is a pin inside the country, yellow from 120 points, orange from 50, white below. A
 * practice board carries no date and says so. A German player shares the German page.
 */
import { formatPlain } from "@/i18n/format";
import { localePath, type Locale } from "@/i18n/locale";
import { withShareSource } from "@/lib/share-source";
import { shortDate } from "./short-date";

interface ShareRound { basePoints: number; points: number }

const MONTHS_DE = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."];

function dateWord(dateKey: string, locale: Locale): string {
  const m = dateKey.match(/^\d{4}-(\d{2})-(\d{2})$/);
  if (!m) return "";
  return locale === "de" ? `${Number(m[2])}. ${MONTHS_DE[Number(m[1]) - 1] ?? ""}`.trim() : shortDate(dateKey);
}

export function buildPinpointShareText(rounds: readonly ShareRound[], dateKey: string, locale: Locale = "en", practice = false): string {
  const squares = rounds.map(r => r.basePoints === 200 ? "🟩" : r.basePoints >= 120 ? "🟨" : r.basePoints >= 50 ? "🟧" : "⬜").join("");
  const date = practice ? "" : dateWord(dateKey, locale);
  const total = rounds.reduce((n, r) => n + r.points, 0);
  return [
    date ? `Countrivo Pinpoint ${date}` : `Countrivo Pinpoint ${locale === "de" ? "Übung" : "practice"}`,
    locale === "de" ? `${formatPlain(total, locale)} von ${formatPlain(1200, locale)}` : `${formatPlain(total, locale)} of ${formatPlain(1200, locale)}`,
    squares,
    withShareSource(`https://countrivo.com${localePath(locale, "/games/pinpoint")}`, "share"),
  ].join("\n");
}
