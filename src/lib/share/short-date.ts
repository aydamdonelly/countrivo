/*
 * What the share texts of Flag Mixer and Size Up have in common: the date in the head of a daily share and the
 * link in its last line, both in the language the result was played in. The older builders keep their private
 * copies (stat-guesser.ts has the date, flag-quiz.ts a differently typed one).
 */
import { localePath, type Locale } from "@/i18n/locale";
import { withShareSource } from "@/lib/share-source";

const MONTHS: Readonly<Record<Locale, readonly string[]>> = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  de: ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."],
};

/** `2026-12-22` as `22 Dec`, in German `22. Dez.`; an empty string for anything that is not a date key. */
export function shortDate(dateKey: string, locale: Locale = "en"): string {
  const m = dateKey.match(/^\d{4}-(\d{2})-(\d{2})$/);
  if (!m) return "";
  const month = MONTHS[locale][Number(m[1]) - 1] ?? "";
  return (locale === "de" ? `${Number(m[2])}. ${month}` : `${Number(m[2])} ${month}`).trim();
}

/** The link a share ends with: the game's own page in the reader's language, with the share attribution. */
export function localShareUrl(slug: string, locale: Locale = "en"): string {
  return withShareSource(`https://countrivo.com${localePath(locale, `/games/${slug}`)}`, "share");
}
