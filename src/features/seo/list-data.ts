import { getAllCountries, getCountriesByContinent } from "@/lib/data/countries";
import { listedIso3 } from "@/lib/data/loader";
import { getStatValue } from "@/lib/data/ranks";
import type { Country } from "@/types/country";

/**
 * The rows a list page prints, shared by the page (list-article.tsx), its share card
 * (og-cards.ts) and the sitemap fingerprint (scripts/build-data-timestamps.ts), so all three
 * read one source. Pure data: no React, no CSS.
 */

/** A stat list prints this many rows. */
export const STAT_LIST_ROWS = 50;

export interface StatListData {
  /** Every listed country with a value, highest first: the count the page states. */
  covered: { iso3: string; value: number }[];
  /** The rows the page prints. */
  ranked: { iso3: string; rank: number; value: number }[];
}

export function statListData(categorySlug: string): StatListData {
  const listed = new Set(listedIso3);
  const covered = getAllCountries().filter((c) => listed.has(c.iso3)).flatMap((c) => {
    const value = getStatValue(c.iso3, categorySlug);
    return value !== null && Number.isFinite(value) ? [{ iso3: c.iso3, value }] : [];
  }).sort((a, b) => b.value - a.value);
  return { covered, ranked: covered.slice(0, STAT_LIST_ROWS).map((c, i) => ({ iso3: c.iso3, rank: i + 1, value: c.value })) };
}

export interface ContinentListData {
  /** The continent's listed countries, most populous first. */
  countries: { country: Country; pop: number; area: number | null }[];
  /** Its territories and other places, in data order. */
  others: Country[];
}

export function continentListData(continent: string): ContinentListData {
  const listed = new Set(listedIso3);
  const all = getCountriesByContinent(continent);
  return {
    countries: all.filter((c) => listed.has(c.iso3)).map((c) => ({ country: c, pop: getStatValue(c.iso3, "population") ?? 0, area: getStatValue(c.iso3, "area-km2") })).sort((a, b) => b.pop - a.pop),
    others: all.filter((c) => !listed.has(c.iso3)),
  };
}
