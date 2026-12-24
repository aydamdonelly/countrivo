/*
 * What a statistic is called in the games, by category slug. English keeps the draft chip wording
 * (src/content/chips.ts); the long registry names stay with the English statistics pages.
 */
import { CHIP_LABELS } from "@/content/chips";
import type { Locale } from "@/i18n/locale";

const GERMAN: Readonly<Record<string, string>> = {
  population: "Bevölkerung",
  "area-km2": "Fläche",
  "gdp-per-capita": "BIP pro Kopf",
  gdp: "BIP gesamt",
  "life-expectancy": "Lebenserwartung",
  "urban-population-pct": "Stadtbevölkerung",
  "internet-users-pct": "Internetnutzung",
  "fertility-rate": "Geburtenrate",
  "tourism-arrivals": "Touristen",
  "forest-coverage-pct": "Waldanteil",
  "unemployment-rate": "Arbeitslosigkeit",
  "military-spending-pct": "Militärausgaben",
  "renewable-energy-pct": "Erneuerbare Energien",
  "inflation-rate": "Inflation",
  "beer-consumption-per-capita": "Bierkonsum",
  "coffee-consumption-per-capita": "Kaffeekonsum",
  "wine-consumption-per-capita": "Weinkonsum",
  "arable-land-pct": "Ackerland",
  "education-spending-pct": "Bildungsausgaben",
  "health-spending-pct": "Gesundheitsausgaben",
  "fdi-inflow": "Auslandsinvestitionen",
  "population-density": "Bevölkerungsdichte",
  latitude: "Weit im Norden",
};

/** `Forest cover` and `Waldanteil`; a slug without a name falls back to the name given. */
export function statName(slug: string, locale: Locale = "en", fallback = slug): string {
  return (locale === "de" ? GERMAN[slug] : CHIP_LABELS[slug]) ?? fallback;
}
