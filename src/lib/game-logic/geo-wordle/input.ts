import { countryBriefs, type CountryBrief } from "@/lib/data/briefs";
import { inGameGuesses } from "@/lib/data/guessable";
import { countryNamesDe } from "@/lib/data/country-names";
import type { Locale } from "@/i18n/locale";
import { countryMatchEntry, normalizeCountryInput, rankCountryMatches } from "./names";

export { normalizeCountryInput };

/** Every place a guess may name, under its English and its German name: both work in both languages. Briefs only: this runs in the browser. */
const POOL = countryBriefs.filter((country) => inGameGuesses(country.iso3)).map((country) => countryMatchEntry(country, countryNamesDe[country.iso3] ? [countryNamesDe[country.iso3]] : []));

/** Partial or ambiguous names require an explicit suggestion selection. */
export function resolveGuess(input: string): CountryBrief | null {
  const needle = normalizeCountryInput(input);
  if (!needle) return null;
  const matches = POOL.filter(({ keys }) => keys.includes(needle));
  return matches.length === 1 ? matches[0].item : null;
}

/** A country's name as a reader of this language knows it. */
export function localName(country: Pick<CountryBrief, "iso3" | "displayName">, locale: Locale): string {
  return locale === "de" ? countryNamesDe[country.iso3] ?? country.displayName : country.displayName;
}

const collators = new Map<Locale, Intl.Collator>();
/** Sorts names the way the language does: `Ägypten` under A, `Österreich` under O. */
export function nameCollator(locale: Locale): Intl.Collator {
  let collator = collators.get(locale);
  if (!collator) { collator = new Intl.Collator(locale, { sensitivity: "base" }); collators.set(locale, collator); }
  return collator;
}

export function suggestCountries(
  input: string,
  excluded: ReadonlySet<string> = new Set(),
  max = 5,
  locale: Locale = "en",
): CountryBrief[] {
  const collator = nameCollator(locale);
  return rankCountryMatches(input, POOL, { excluded: (country) => excluded.has(country.iso3), max, order: (a, b) => collator.compare(localName(a, locale), localName(b, locale)) });
}
