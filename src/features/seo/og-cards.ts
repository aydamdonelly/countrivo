import type { ListContent } from "@/content/lists";
import { HOME_TOPICS, quizWords, type QuizTopic } from "@/content/quiz-topics";
import type { Locale } from "@/i18n/locale";
import { getCategoryBySlug } from "@/lib/data/categories";
import { getCountryByIso3 } from "@/lib/data/countries";
import { listedIso3 } from "@/lib/data/loader";
import { quizCount } from "@/lib/data/quiz";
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

const QUIZ_CARD = {
  en: { kicker: "Free quiz · no account", flags: "flags", countries: "countries", rounds: "Unlimited rounds", cta: "Play", key: "Every answer is in the list on the page", map: "Ten countries a round, a second try for the missed" },
  de: { kicker: "Kostenloses Quiz · ohne Konto", flags: "Flaggen", countries: "Länder", rounds: "Beliebig viele Runden", cta: "Spielen", key: "Alle Antworten stehen als Liste auf der Seite", map: "Zehn Länder pro Runde, Verpasstes kommt noch einmal" },
} as const;

/** The card of a quiz page in the language of the page. */
export function quizCard(topic: QuizTopic, locale: Locale = "en"): FactOgProps {
  const flags = topic.kind === "flags";
  const words = quizWords(topic, locale), t = QUIZ_CARD[locale];
  return {
    kicker: t.kicker,
    title: words.name,
    lead: words.lead,
    // Countries, not capitals, on a capital quiz: the key lists one row per state, and a state
    // can have two capitals, a disputed one, or a name that gives its capital away.
    chips: [`${quizCount(topic)} ${flags ? t.flags : t.countries}`, t.rounds],
    cta: t.cta,
    footer: topic.kind === "map" ? t.map : t.key,
    art: { kind: "clay", object: flags ? "flag-quiz" : topic.kind === "map" ? "pinpoint" : "globe" },
  };
}

const homeTopic = (slug: string): QuizTopic => {
  const topic = HOME_TOPICS.find((item) => item.slug === slug);
  if (!topic) throw new Error(`No quiz topic ${slug}`);
  return topic;
};

/** The card of /world-map-quiz: the world's map quiz is a quiz topic with an address of its own. */
export function worldMapQuizCard(locale: Locale = "en"): FactOgProps {
  return quizCard(homeTopic("world-map-quiz"), locale);
}

export function gamesLikeWorldleCard(): FactOgProps {
  return {
    kicker: "Daily geography games compared",
    title: "Games like Worldle",
    lead: "Globle, Travle and Seterra next to GeoWordle, Pinpoint and Size Up.",
    chips: ["Daily or unlimited", "Account and platform"],
    footer: "Checked on each game’s own site",
    art: { kind: "clay", object: "geo-wordle" },
  };
}

/** The card of /practice/europe-flags: the flags of Europe are a quiz topic with an address of their own. */
export function europeFlagsCard(locale: Locale = "en"): FactOgProps {
  return quizCard(homeTopic("europe-flags"), locale);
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
