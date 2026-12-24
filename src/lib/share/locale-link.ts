/*
 * What a share text needs once it has two languages: the short date of the board and the link to the game's
 * page in the language the result was read in. The English forms are the ones the builders always wrote.
 */
import { localePath, type Locale } from "@/i18n/locale";
import { withShareSource } from "@/lib/share-source";

const MONTHS: Readonly<Record<Locale, readonly string[]>> = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  de: ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."],
};

/** `2026-10-12` as `12 Oct`, in German `12. Okt.`; an empty string for anything that is not a date key. */
export function shareDate(dateKey: string, locale: Locale = "en"): string {
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(dateKey);
  const month = m ? MONTHS[locale][Number(m[1]) - 1] : undefined;
  if (!m || !month) return "";
  return locale === "de" ? `${Number(m[2])}. ${month}` : `${Number(m[2])} ${month}`;
}

/**
 * The last line of a share: the game's own page with the share attribution, the German page for a German
 * result. `bare` leaves the scheme away, as the Higher or Lower and Flag Quiz texts always did.
 */
export function shareLink(slug: string, locale: Locale = "en", bare = false): string {
  return withShareSource(`${bare ? "" : "https://"}countrivo.com${localePath(locale, `/games/${slug}`)}`, "share");
}
