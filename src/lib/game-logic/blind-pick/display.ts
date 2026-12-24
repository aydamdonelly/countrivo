import type { Locale, Localized } from "@/i18n/locale";
import type { BlindPickGame } from "./types";

/*
 * Blind Pick in words. The English tables are what saved runs, the engine and the checks were written with;
 * German stands beside them and is looked up when something is shown. Every function takes the reader's
 * language last and answers in English without it.
 */

export const PICK_COUNT = 8;
export const STAT_WORDING: Readonly<Record<string, string>> = {
  population: "Population", "area-km2": "Total area", gdp: "Total GDP",
  "gdp-per-capita": "GDP per person", "urban-population-pct": "Urban population",
  "forest-coverage-pct": "Forest cover", "internet-users-pct": "Internet use",
  "life-expectancy": "Life expectancy", "fertility-rate": "Fertility rate",
  "population-density": "Population density", latitude: "Furthest north", "arable-land-pct": "Farmland",
};
export const STAT_DEFINITIONS: Readonly<Record<string, string>> = {
  population: "Total people", "area-km2": "Area in km²", gdp: "Economic output in USD",
  "gdp-per-capita": "Output per person in USD", "urban-population-pct": "% of people living in cities",
  "forest-coverage-pct": "% of land covered by forest", "internet-users-pct": "% of people using the internet",
  "life-expectancy": "Expected years at birth", "fertility-rate": "Children per woman",
  "population-density": "People per km²", latitude: "Latitude of the country's centre",
  "arable-land-pct": "% of land used for crops",
};
const STAT_CAPTIONS: Readonly<Record<string, { label: string; unit: string }>> = {
  population: { label: "Population", unit: "People" },
  "area-km2": { label: "Total area", unit: "km²" },
  gdp: { label: "Total GDP", unit: "USD" },
  "gdp-per-capita": { label: "GDP/person", unit: "USD" },
  "urban-population-pct": { label: "City living", unit: "% of people" },
  "forest-coverage-pct": { label: "Forest cover", unit: "% of land" },
  "internet-users-pct": { label: "Internet use", unit: "% of people" },
  "life-expectancy": { label: "Life expectancy", unit: "Years" },
  "fertility-rate": { label: "Fertility", unit: "Children / woman" },
  "population-density": { label: "Density", unit: "People / km²" },
  latitude: { label: "Furthest north", unit: "Latitude" },
  "arable-land-pct": { label: "Farmland", unit: "% of land" },
};
const STAT_DE: Readonly<Record<string, { wording: string; definition: string; label: string; unit: string }>> = {
  population: { wording: "Bevölkerung", definition: "Alle Einwohner", label: "Bevölkerung", unit: "Menschen" },
  "area-km2": { wording: "Fläche", definition: "Fläche in km²", label: "Fläche", unit: "km²" },
  gdp: { wording: "BIP gesamt", definition: "Wirtschaftsleistung in US-Dollar", label: "BIP gesamt", unit: "US-Dollar" },
  "gdp-per-capita": { wording: "BIP pro Kopf", definition: "Wirtschaftsleistung je Einwohner in US-Dollar", label: "BIP pro Kopf", unit: "US-Dollar" },
  "urban-population-pct": { wording: "Stadtbevölkerung", definition: "Anteil der Menschen, die in Städten leben", label: "Stadtbevölkerung", unit: "% der Menschen" },
  "forest-coverage-pct": { wording: "Waldanteil", definition: "Anteil des Landes, der bewaldet ist", label: "Waldanteil", unit: "% der Fläche" },
  "internet-users-pct": { wording: "Internetnutzung", definition: "Anteil der Menschen, die das Internet nutzen", label: "Internetnutzung", unit: "% der Menschen" },
  "life-expectancy": { wording: "Lebenserwartung", definition: "Erwartete Lebensjahre bei der Geburt", label: "Lebenserwartung", unit: "Jahre" },
  "fertility-rate": { wording: "Geburtenrate", definition: "Kinder je Frau", label: "Geburtenrate", unit: "Kinder je Frau" },
  "population-density": { wording: "Bevölkerungsdichte", definition: "Menschen je km²", label: "Dichte", unit: "Menschen je km²" },
  latitude: { wording: "Weit im Norden", definition: "Breitengrad der Landesmitte", label: "Weit im Norden", unit: "Breitengrad" },
  "arable-land-pct": { wording: "Ackerland", definition: "Anteil des Landes, auf dem Ackerbau betrieben wird", label: "Ackerland", unit: "% der Fläche" },
};
const QUALITY: Localized<readonly [string, string, string, string]> = {
  en: ["Great rank", "Strong rank", "Mid rank", "Weak rank"],
  de: ["Spitzenplatz", "Starker Platz", "Mittelfeld", "Schwacher Platz"],
};
/** How a rank stands in its ranking: 0 the top tenth, 1 the top quarter, 2 the top half, 3 the rest; null for a rank that is none. */
export function worldRankLevel(rank: number, of: number): 0 | 1 | 2 | 3 | null {
  if (!Number.isInteger(rank) || !Number.isInteger(of) || rank < 1 || rank > of) return null;
  return rank <= of * 0.1 ? 0 : rank <= of * 0.25 ? 1 : rank <= of * 0.5 ? 2 : 3;
}
export function worldRankQuality(rank: number, of: number, locale: Locale = "en"): string {
  const level = worldRankLevel(rank, of);
  return level === null ? "" : QUALITY[locale][level];
}
export function statWording(slug: string, locale: Locale = "en"): string { return (locale === "de" ? STAT_DE[slug]?.wording : undefined) ?? STAT_WORDING[slug] ?? slug; }
export function statDefinition(slug: string, locale: Locale = "en"): string { return (locale === "de" ? STAT_DE[slug]?.definition : undefined) ?? STAT_DEFINITIONS[slug] ?? ""; }
export function statLabel(slug: string, locale: Locale = "en"): string { return (locale === "de" ? STAT_DE[slug]?.label : undefined) ?? STAT_CAPTIONS[slug]?.label ?? statWording(slug); }
export function statUnit(slug: string, locale: Locale = "en"): string { return (locale === "de" ? STAT_DE[slug]?.unit : undefined) ?? STAT_CAPTIONS[slug]?.unit ?? ""; }
export function isComplete(state: BlindPickGame): boolean { return state.placements.length >= state.config.countries.length; }
export function currentIndex(state: BlindPickGame): number { return Math.min(state.placements.length, state.config.countries.length - 1); }
export function slotOwner(state: BlindPickGame, slot: number): number { return state.placements.indexOf(slot); }
export function canUndo(state: BlindPickGame): boolean {
  return state.config.countries.length === PICK_COUNT && !state.undoUsed && state.placements.length > 0;
}
