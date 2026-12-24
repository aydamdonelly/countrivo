import { capitalNamesDe } from "@/lib/data/capitals-de";
import type { Locale } from "@/i18n/locale";

/**
 * A capital in the reader's language: `capitalName("de", "Beijing")` is `Peking`. Boards, stored runs and
 * replays keep the English name the data carries; this is looked up where a view is made.
 */
export function capitalName(locale: Locale, english: string): string {
  return locale === "de" ? capitalNamesDe[english] ?? english : english;
}
