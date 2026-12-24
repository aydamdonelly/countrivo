/**
 * Blind Pick share text (concept 5.7). Clipboard only, never rendered.
 *
 * Daily:
 *   Countrivo Blind Pick 12 Oct
 *   +6 over perfect
 *   🟩🟩🟨🟩⬜🟩
 *   https://countrivo.com/games/blind-pick?via=share
 *
 * Practice:
 *   Countrivo Blind Pick practice: +14
 *   https://countrivo.com/games/blind-pick?via=share
 *
 * Squares, one per country in arrival order: 🟩 the placement matches the perfect board,
 * 🟨 within 10 ranks of its perfect rank, ⬜ otherwise. No country or stat is named, so the
 * daily stays unspoiled. German: the same lines in German and the link to the German page.
 */
import type { PlacementMark } from "@/lib/game-logic/blind-pick/scoring";
import { localePath, type Locale, type Localized } from "@/i18n/locale";
import { withShareSource } from "@/lib/share-source";

interface BlindPickShareInput {
  /** Golf: 0 is perfect. */
  over: number;
  /** One mark per country, in arrival order. */
  marks: readonly PlacementMark[];
  practice: boolean;
}

const MONTHS: Localized<readonly string[]> = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  de: ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."],
};
const TEXT: Localized<{ perfect: string; practice: string; over: (score: string) => string }> = {
  en: { perfect: "Perfect", practice: "practice", over: score => `${score} over perfect` },
  de: { perfect: "Perfekt", practice: "Übung", over: score => `${score} über dem Optimum` },
};

const SQUARE: Record<PlacementMark, string> = { match: "🟩", near: "🟨", off: "⬜" };

/** `2026-10-12` as `12 Oct` or `12. Okt.`, read from the key itself so no time zone can shift it. */
function shortDate(dateKey: string, locale: Locale): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!m) return "";
  return `${Number(m[3])}${locale === "de" ? "." : ""} ${MONTHS[locale][Number(m[2]) - 1] ?? ""}`.trim();
}

export function buildBlindPickShareText(input: BlindPickShareInput, dateKey: string, locale: Locale = "en"): string {
  const t = TEXT[locale];
  const score = input.over === 0 ? t.perfect : `+${input.over}`;
  const url = withShareSource(`https://countrivo.com${localePath(locale, "/games/blind-pick")}`, "share");
  if (input.practice) return [`Countrivo Blind Pick ${t.practice}: ${score}`, url].join("\n");
  const date = shortDate(dateKey, locale);
  return [
    date ? `Countrivo Blind Pick ${date}` : "Countrivo Blind Pick",
    input.over === 0 ? t.perfect : t.over(score),
    input.marks.map((m) => SQUARE[m]).join(""),
    url,
  ].join("\n");
}
