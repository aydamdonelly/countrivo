import { countryNamesDe } from "@/lib/data/country-names";
import type { Locale } from "@/i18n/locale";

/** The name table a language needs next to the English names in the data; English needs none. */
export function countryNames(locale: Locale): Readonly<Record<string, string>> | undefined {
  return locale === "de" ? countryNamesDe : undefined;
}

/** A country's name on the server: `countryName("de", "CHE", "Switzerland")` is `Schweiz`. */
export function countryName(locale: Locale, iso3: string, fallback: string): string {
  return locale === "de" ? countryNamesDe[iso3] ?? fallback : fallback;
}
