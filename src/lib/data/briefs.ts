import briefsData from "@/data/country-briefs.json";
import type { Country } from "@/types/country";

/** A country as code in the browser knows it: everything but its borders and file paths. */
export type CountryBrief = Omit<Country, "borders" | "flagSvgPath">;

/**
 * Every country of countries.json in the same order, without what only the server needs
 * (scripts/build-country-briefs.mjs). Code that runs in the browser reads this and never `countries`:
 * the whole records are three times as heavy and stay on the server.
 */
export const countryBriefs: readonly CountryBrief[] = briefsData.rows.map((row): CountryBrief => {
  const text = (value: string | number) => String(value), index = (value: string | number) => Number(value);
  const name = text(row[2]);
  return {
    iso3: text(row[0]), iso2: text(row[1]), name, displayName: row[3] === 0 ? name : text(row[3]), slug: text(row[4]),
    region: briefsData.regions[index(row[5])], subregion: briefsData.subregions[index(row[6])], continent: briefsData.continents[index(row[7])], capital: text(row[8]),
  };
});
