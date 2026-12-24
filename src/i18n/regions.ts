/** The names of continents and subregions as the country data spells them, in both languages. */
import type { Locale } from "@/i18n/locale";

interface RegionWords {
  name: string;
  /** After "in": `in Afrika`, `in der Karibik`, `im südlichen Afrika`. */
  where: string;
}

const plain = (name: string): RegionWords => ({ name, where: `in ${name}` });

const GERMAN: Readonly<Record<string, RegionWords>> = {
  World: { name: "Welt", where: "auf der ganzen Welt" },
  Africa: plain("Afrika"),
  Americas: plain("Amerika"),
  Asia: plain("Asien"),
  Europe: plain("Europa"),
  Oceania: plain("Ozeanien"),
  "Northern Africa": plain("Nordafrika"),
  "Middle Africa": plain("Zentralafrika"),
  "Western Africa": plain("Westafrika"),
  "Eastern Africa": plain("Ostafrika"),
  "Southern Africa": { name: "Südliches Afrika", where: "im südlichen Afrika" },
  Caribbean: { name: "Karibik", where: "in der Karibik" },
  "North America": plain("Nordamerika"),
  "Central America": plain("Mittelamerika"),
  "South America": plain("Südamerika"),
  "Southern Asia": plain("Südasien"),
  "Western Asia": plain("Westasien"),
  "Eastern Asia": plain("Ostasien"),
  "Central Asia": plain("Zentralasien"),
  "South-Eastern Asia": plain("Südostasien"),
  "Northern Europe": plain("Nordeuropa"),
  "Western Europe": plain("Westeuropa"),
  "Central Europe": plain("Mitteleuropa"),
  "Eastern Europe": plain("Osteuropa"),
  "Southern Europe": plain("Südeuropa"),
  "Southeast Europe": plain("Südosteuropa"),
  Polynesia: plain("Polynesien"),
  Melanesia: plain("Melanesien"),
  Micronesia: plain("Mikronesien"),
  "Australia and New Zealand": plain("Australien und Neuseeland"),
};

/** Regions that take an article in an English sentence. */
const THE: ReadonlySet<string> = new Set(["Americas", "Caribbean"]);

/** `Africa` and `Afrika`; an unknown name comes back as it is. */
export function regionName(region: string, locale: Locale = "en"): string {
  return locale === "de" ? GERMAN[region]?.name ?? region : region;
}

/** `in Africa`, `in the Caribbean`; `in Afrika`, `in der Karibik`. */
export function inRegion(region: string, locale: Locale = "en"): string {
  if (locale === "de") return GERMAN[region]?.where ?? `in ${region}`;
  return THE.has(region) ? `in the ${region}` : `in ${region}`;
}
