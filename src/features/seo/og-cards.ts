import type { ListContent } from "@/content/lists";
import type { QuizTopic } from "@/content/quiz-topics";
import { getCategoryBySlug } from "@/lib/data/categories";
import { getCountryByIso3 } from "@/lib/data/countries";
import { listedIso3 } from "@/lib/data/loader";
import { quizCount, scopeCountries } from "@/lib/data/quiz";
import { getStatValue } from "@/lib/data/ranks";
import type { FactOgProps, OgArt, OgFact } from "@/lib/seo/og-fit";
import { formatStat, ordinal } from "@/lib/utils";
import type { Category } from "@/types/category";
import { continentListData, statListData } from "./list-data";
import { sovereignRanking } from "./ranking-data";

/**
 * What each share card says, except the country card (og-country-card.ts, the only one that
 * reads a file). Pure data: the image files render it, scripts/check-seo-source.ts measures it.
 */

const GLOBE: OgArt = { kind: "clay", object: "globe" };
const RANKING: OgArt = { kind: "clay", object: "higher-or-lower" };

function topThree(categorySlug: string, unit: string, ranked: readonly { iso3: string; rank: number }[]): OgFact[] {
  return ranked.slice(0, 3).flatMap(({ iso3, rank }) => {
    const country = getCountryByIso3(iso3);
    const value = getStatValue(iso3, categorySlug);
    return country && value !== null ? [{ label: ordinal(rank), value: country.displayName, note: formatStat(value, unit) }] : [];
  });
}

export function categoryCard(category: Category): FactOgProps {
  const ranked = sovereignRanking(category.slug); // the page's own ranking
  return {
    kicker: `World ranking · ${category.source} ${category.sourceYear}`,
    title: `${category.label} by Country`, // the page's h1
    facts: topThree(category.slug, category.unit, ranked),
    footer: `${ranked.length} of ${listedIso3.length} countries ranked`,
    art: RANKING,
  };
}

export function listCard(list: ListContent): FactOgProps {
  const source = list.source;
  if (source.kind === "stat") {
    const category = getCategoryBySlug(source.category);
    const { covered, ranked } = statListData(source.category);
    return {
      kicker: category ? `Country ranking · ${category.source} ${category.sourceYear}` : "Country ranking",
      title: list.h1,
      facts: category ? topThree(category.slug, category.unit, ranked) : [],
      footer: `${covered.length} sovereign countries with data`, // the page's own meta line
      art: RANKING,
    };
  }
  if (source.kind === "continent") {
    const { countries } = continentListData(source.continent); // most populous first
    const population = getCategoryBySlug("population");
    const area = getCategoryBySlug("area-km2");
    const mostPeople = countries.at(0);
    const largest = [...countries].sort((a, b) => (b.area ?? 0) - (a.area ?? 0)).at(0);
    const facts: OgFact[] = [{ label: "Sovereign countries", value: String(countries.length) }];
    if (mostPeople && population) facts.push({ label: "Most people", value: mostPeople.country.displayName, note: formatStat(mostPeople.pop, population.unit) });
    if (largest && largest.area !== null && area) facts.push({ label: "Largest", value: largest.country.displayName, note: formatStat(largest.area, area.unit) });
    return {
      kicker: population ? `Country list · ${population.source} ${population.sourceYear}` : "Country list",
      title: list.h1,
      facts,
      footer: "Every country with flag, capital, population and area",
      art: GLOBE,
    };
  }
  return {
    kicker: "Country list",
    title: list.h1,
    lead: list.description,
    // The line the page prints under its title (src/features/seo/discovery-list.tsx).
    footer: list.slug === "longest-land-routes" ? "Calculated from Countrivo’s sovereign-country border graph" : "Primary sources linked with each example",
    art: GLOBE,
  };
}

export function quizCard(topic: QuizTopic): FactOgProps {
  const flags = topic.kind === "flags";
  return {
    kicker: "Free quiz · no account",
    title: topic.name,
    lead: topic.lead,
    // Countries, not capitals, on a capital quiz: the key lists one row per state, and a state
    // can have two capitals, a disputed one, or a name that gives its capital away.
    chips: [`${quizCount(topic)} ${flags ? "flags" : "countries"}`, "Unlimited rounds"],
    cta: "Play",
    footer: "Every answer is in the key on the page",
    art: { kind: "clay", object: flags ? "flag-quiz" : "globe" },
  };
}

export function worldMapQuizCard(): FactOgProps {
  return {
    kicker: "Free map quiz · no account",
    title: "World Map Quiz",
    lead: "See a country name, pin it on a blank map and score by how close you land.",
    chips: ["Five countries a round", "Unlimited rounds"],
    cta: "Play",
    footer: "Played on Pinpoint, the daily map game",
    art: { kind: "clay", object: "pinpoint" },
  };
}

export function gamesLikeWorldleCard(): FactOgProps {
  return {
    kicker: "Seven geography games compared",
    title: "Games like Worldle",
    lead: "Globle, Travle and Seterra next to GeoWordle, Pinpoint and Country Draft.",
    chips: ["Daily or unlimited", "Account and platform"],
    footer: "Checked on each game’s own site",
    art: { kind: "clay", object: "geo-wordle" },
  };
}

export function europeFlagsCard(): FactOgProps {
  return {
    kicker: "Free practice · no account",
    title: "Flags of Europe",
    lead: "Ten flags. Four names each. All from Europe.",
    chips: [`${scopeCountries("europe").length} flags`, "Unlimited rounds"],
    cta: "Play",
    footer: "New rounds whenever you like",
    art: { kind: "clay", object: "flag-quiz" },
  };
}

export function urbanGeographyCard(): FactOgProps {
  return {
    kicker: "Free practice · no account",
    title: "How urban is the world?",
    lead: "Japan or Brazil? Nigeria or India? Compare urban shares, then test your sense of scale.",
    chips: ["Two comparisons", "Five questions"],
    cta: "Play",
    footer: "World Bank figures with their reference year",
    art: { kind: "clay", object: "stat-guesser" },
  };
}
