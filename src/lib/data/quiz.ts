import { CAPITAL_OVERRIDES, DISPUTED_CAPITAL_COUNTRIES } from "@/content/capitals";
import { ALL_QUIZ_TOPICS, quizWords, type QuizScope, type QuizTopic } from "@/content/quiz-topics";
import type { Locale } from "@/i18n/locale";
import { ASKABLE_POOL, CAPITAL_POOL, namesItsCapital } from "@/lib/game-logic/capital-quiz/engine";
import { LOOKALIKES } from "@/lib/game-logic/flag-quiz/pools";
import type { Country } from "@/types/country";
import { capitalsAccepted, countries, sovereignIso3 } from "./loader";

/**
 * Everything a /quiz/{slug} page prints, derived from countries.json, sovereign.json,
 * capitals-accepted.json and the engines' own pools, so a page can never claim a count
 * or an answer the game it opens does not use.
 */

/** The `continent` value in countries.json for each scope; null keeps every continent. */
const SCOPE_CONTINENT: Readonly<Record<QuizScope, string | null>> = {
  world: null,
  africa: "Africa",
  americas: "Americas",
  asia: "Asia",
  europe: "Europe",
  oceania: "Oceania",
};

/** Continent order on the world pages. */
const CONTINENT_ORDER = ["Africa", "Americas", "Asia", "Europe", "Oceania"] as const;

const SOVEREIGN = new Set(sovereignIso3);
const byName = (a: Country, b: Country) => a.displayName.localeCompare(b.displayName, "en");

/** The sovereign states of a scope, by name. Territories never enter a quiz. */
export function scopeCountries(scope: QuizScope): Country[] {
  const continent = SCOPE_CONTINENT[scope];
  return countries.filter((c) => SOVEREIGN.has(c.iso3) && (continent === null || c.continent === continent)).sort(byName);
}

export interface CountryGroup {
  /** "Western Africa", or a continent on the world pages. */
  name: string;
  countries: Country[];
}

/** The answer key's sections: subregions on a continent page, continents on a world page. */
export function groupCountries(scope: QuizScope, pool: readonly Country[]): CountryGroup[] {
  if (scope === "world") {
    return CONTINENT_ORDER.map((continent) => ({
      name: continent === "Americas" ? "The Americas" : continent,
      countries: pool.filter((c) => c.continent === continent),
    }));
  }
  const names = [...new Set(pool.map((c) => c.subregion))];
  return names
    .map((name) => ({ name, countries: pool.filter((c) => c.subregion === name) }))
    .sort((a, b) => b.countries.length - a.countries.length || a.name.localeCompare(b.name, "en"));
}

export interface LookalikeFamily {
  id: string;
  /** The family's members in the pool, answers first. */
  members: Country[];
  /** The line that tells them apart, as the game prints it on the reveal. */
  line: string;
}

const COUNTRY_BY_ISO3 = new Map(countries.map((c) => [c.iso3, c]));

/**
 * The look-alike families a flag board can deal: on a continent, only families whose
 * answer flags all sit on it (the rule createRegionFlagQuiz uses); on the world page, all.
 */
export function lookalikeFamilies(scope: QuizScope, pool: readonly Country[]): LookalikeFamily[] {
  const inPool = new Set(pool.map((c) => c.iso3));
  return LOOKALIKES.filter((set) => set.core.every((iso3) => inPool.has(iso3))).map((set) => ({
    id: set.id,
    members: [...set.core, ...set.kin]
      .filter((iso3) => inPool.has(iso3))
      .flatMap((iso3) => COUNTRY_BY_ISO3.get(iso3) ?? []),
    line: set.line,
  }));
}

export interface CapitalRow {
  country: Country;
  /** Every city that counts; empty when the capital is disputed and never asked. */
  capitals: readonly string[];
  /** Whether a round can ask about this country. */
  asked: boolean;
  /** Why it is not asked, or why more than one city counts. */
  note: string | null;
}

/** The capital answer key, with the reason behind every row the quiz treats specially. */
export function capitalRows(pool: readonly Country[]): CapitalRow[] {
  const askable = new Set(ASKABLE_POOL.map((entry) => entry.iso3));
  const entries = new Map(CAPITAL_POOL.map((entry) => [entry.iso3, entry]));
  return pool.map((country) => {
    const capitals = capitalsAccepted[country.iso3] ?? [];
    const entry = entries.get(country.iso3);
    const override = CAPITAL_OVERRIDES[country.iso3];
    let note: string | null = null;
    if (DISPUTED_CAPITAL_COUNTRIES.includes(country.iso3) || capitals.length === 0) note = "Never asked";
    else if (entry && namesItsCapital(entry)) note = "Not asked: the name gives it away";
    else if (override) note = override.explanation;
    return { country, capitals, asked: askable.has(country.iso3), note };
  });
}

export interface QuizFacts {
  pool: Country[];
  groups: CountryGroup[];
  /** The biggest answer-key section, for the intro. */
  largestGroup: CountryGroup;
  families: LookalikeFamily[];
  capitals: CapitalRow[];
  /** Countries a capital round can ask about. */
  asked: number;
  /** Countries left out because the name contains the capital. */
  giveaways: Country[];
  /** Countries where more than one city counts. */
  split: CapitalRow[];
  disputed: Country[];
}

export function quizFacts(topic: QuizTopic): QuizFacts {
  const pool = scopeCountries(topic.scope);
  const groups = groupCountries(topic.scope, pool);
  const largestGroup = [...groups].sort((a, b) => b.countries.length - a.countries.length)[0];
  // A map page lists every country with its capital, so it reads the same rows as a capital page.
  const capitals = topic.kind === "flags" ? [] : capitalRows(pool);
  const entries = new Map(CAPITAL_POOL.map((entry) => [entry.iso3, entry]));
  return {
    pool,
    groups,
    largestGroup,
    families: topic.kind === "flags" ? lookalikeFamilies(topic.scope, pool) : [],
    capitals,
    asked: capitals.filter((row) => row.asked).length,
    giveaways: capitals.flatMap((row) => {
      const entry = entries.get(row.country.iso3);
      return entry && namesItsCapital(entry) ? [row.country] : [];
    }),
    split: capitals.filter((row) => row.capitals.length > 1),
    disputed: capitals.filter((row) => row.capitals.length === 0).map((row) => row.country),
  };
}

/** The count a topic's title and description print in place of `{n}`. */
export function quizCount(topic: QuizTopic): number {
  return scopeCountries(topic.scope).length;
}

/** Title and description with `{n}` filled from the data. */
export function quizSeoText(topic: QuizTopic, locale: Locale = "en"): { title: string; description: string } {
  const n = String(quizCount(topic));
  const words = quizWords(topic, locale);
  return { title: words.metaTitle.replace("{n}", n), description: words.description.replace("{n}", n) };
}

/** The other topics of the same kind, then the topics of the other kinds for the same set. */
export function relatedTopics(topic: QuizTopic): { sameKind: QuizTopic[]; sameScope: QuizTopic[] } {
  return {
    sameKind: ALL_QUIZ_TOPICS.filter((other) => other.kind === topic.kind && other.slug !== topic.slug),
    sameScope: ALL_QUIZ_TOPICS.filter((other) => other.kind !== topic.kind && other.scope === topic.scope),
  };
}
