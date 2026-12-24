import type { Metadata } from "next";
import { englishCountry } from "@/i18n/english";
import { sentenceStart } from "@/i18n/german";
import { inRegion } from "@/i18n/regions";
import { notSovereignPhrase, type WorldStanding } from "@/lib/data/world";
import { formatStat, ordinal } from "@/lib/utils";
import type { PageTitle } from "@/lib/seo/page-metadata";
import type { Country } from "@/types/country";

/**
 * Title and description of a country page. Search Console shows size questions ("how big
 * is Latvia", "french guiana square miles") ranking far better than population ones, so
 * the title names size next to population and capital, and a territory's description
 * opens with its area. Ranks are the page's own sovereign-state standings
 * (src/lib/data/world.ts); a territory gets no world rank, because it is not one of the
 * ranked states.
 */

/** The layout template appends " | Countrivo". */
const BRAND_LENGTH = " | Countrivo".length;
/** Roughly what a search result shows before it cuts the title off. */
const TITLE_BUDGET = 65;

/** A continent or a subregion as it stands after "in": `the Caribbean`, `the Americas`, `Western Europe`. */
export function regionName(region: string): string {
  return inRegion(region).slice("in ".length);
}

/** ` Its capital is Paris.`; a name that ends on a point (`Washington, D.C.`) brings its own. */
export function capitalSentence(country: Pick<Country, "capital">): string {
  return country.capital ? ` Its capital is ${closed(country.capital)}` : "";
}

/** The end of a sentence: one point, never two. */
export function closed(text: string): string {
  return text.endsWith(".") ? text : `${text}.`;
}

function joinWords(words: readonly string[]): string {
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} & ${words[words.length - 1]}`;
}

/**
 * `Germany: Population, Size, Capital & World Rankings | Countrivo`. A longer name keeps
 * the full template and drops the brand; a name too long even for that drops "World
 * Rankings", then the capital, so the words that answer the query always fit.
 */
export function countryTitle(name: string, facts: { population: boolean; area: boolean; capital: boolean }): PageTitle {
  const parts = [facts.population && "Population", facts.area && "Size", facts.capital && "Capital"].filter((part): part is string => Boolean(part));
  const candidates = parts.length
    ? [`${name}: ${joinWords([...parts, "World Rankings"])}`, `${name}: ${joinWords(parts)}`, `${name}: ${joinWords(parts.slice(0, 2))}`]
    : [`${name}: World Rankings & Facts`];
  for (const text of candidates) {
    if (text.length + BRAND_LENGTH <= TITLE_BUDGET) return text;
    if (text.length <= TITLE_BUDGET) return { absolute: text };
  }
  return { absolute: candidates[candidates.length - 1] };
}

/** The title as plain text, for Open Graph. */
export function titleText(title: Metadata["title"]): string {
  if (typeof title === "string") return title;
  if (title && typeof title === "object" && "absolute" in title && typeof title.absolute === "string") return title.absolute;
  return "";
}

/** Square kilometres as the pages print them: whole numbers, two decimals under 10 km² so no place reads as 0. */
export function areaNumber(area: number): string {
  return area < 10 ? area.toLocaleString("en-US", { maximumFractionDigits: 2 }) : Math.round(area).toLocaleString("en-US");
}

/** The same area in square miles, at the precision of its km² figure. */
export function areaMiles(area: number): string {
  const miles = area * 0.386102;
  return area < 10 ? miles.toLocaleString("en-US", { maximumFractionDigits: 2 }) : Math.round(miles).toLocaleString("en-US");
}

function areaPhrase(area: number): string {
  return `${areaNumber(area)} km² (${areaMiles(area)} sq mi)`;
}

/** What a search result shows of a description before it cuts it off; scripts/check-seo-metadata.ts holds every page to it. */
export const DESCRIPTION_BUDGET = 158;

/**
 * The answer first, then whatever still fits. A lead is the sentences that answer the search (population,
 * size); it is written in up to four lengths, from the full sentence to the bare figures, and the first
 * that leaves room for the capital is taken, so a long name costs words and never the answer. The rankings
 * follow only while the whole stays inside what a result shows, so no description ends in the middle of a list.
 */
function fitDescription(leads: readonly string[], capital: string, more: string): string {
  const lead = leads.find((text) => text.length + capital.length <= DESCRIPTION_BUDGET) ?? leads.find((text) => text.length <= DESCRIPTION_BUDGET) ?? leads[leads.length - 1];
  let text = lead;
  for (const sentence of [capital, more]) if (sentence && text.length + sentence.length <= DESCRIPTION_BUDGET) text += sentence;
  return text;
}

export function countryDescription(country: Country, standings: readonly WorldStanding[], sovereign: boolean): string {
  const name = sentenceStart(englishCountry(country.iso3, country.displayName));
  const population = standings.find(({ category }) => category.slug === "population");
  const area = standings.find(({ category }) => category.slug === "area-km2");
  const capitalPart = capitalSentence(country);
  const where = regionName(country.subregion || country.continent);
  const people = population ? formatStat(population.value, population.category.unit) : "";
  const source = population ? ` (${population.category.source} ${population.category.sourceYear})` : "";

  if (!sovereign) {
    // A territory leads with its size: that is the question people search it for.
    const status = notSovereignPhrase(country.iso3);
    const count = area?.count ?? population?.count;
    const compare = count ? ` Compare it with the ${count} sovereign states in ${standings.length} statistics.` : "";
    const size = (place: boolean) => area ? `${name} covers ${areaPhrase(area.value)}${place ? ` in ${where}` : ""}.` : `${name} is in ${where}.`;
    const leads = population
      ? [
        `${size(true)} ${name} ${status}, with a population of about ${people}${source}.`,
        `${size(true)} It ${status}, with about ${people}${source}.`,
        `${size(true)} It ${status}, with about ${people}.`,
        `${size(false)} It ${status}, with about ${people}.`,
      ]
      : [`${size(true)} ${name} ${status}.`, `${size(true)} It ${status}.`];
    return fitDescription(leads, capitalPart, compare);
  }

  const highlights = [...standings]
    .sort((a, b) => a.rank / a.count - b.rank / b.count)
    .slice(0, 3)
    .map(({ category, rank }) => `${ordinal(rank)} in ${category.label}`)
    .join(", ");
  const rankings = highlights ? ` Rankings: ${highlights}.` : "";
  const areaPart = area ? ` It covers ${areaPhrase(area.value)}, ${ordinal(area.rank)} by area.` : "";
  if (!population) return fitDescription([`${name} is in ${where}.${areaPart}`], capitalPart, rankings);
  const standing = `${ordinal(population.rank)} of ${population.count} countries`;
  const covers = (miles: boolean) => area ? `, and covers ${miles ? areaPhrase(area.value) : `${areaNumber(area.value)} km²`}, ${ordinal(area.rank)} by area` : "";
  return fitDescription([
    `${name} has a population of about ${people}${source}, ${standing}.${areaPart}`,
    `${name} has about ${people}${source}, ${standing}${covers(true)}.`,
    `${name} has about ${people}, ${standing}${covers(true)}.`,
    `${name} has about ${people}, ${standing}${covers(false)}.`,
  ], capitalPart, rankings);
}
