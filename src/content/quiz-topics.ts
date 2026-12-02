import type { CapitalRegion } from "@/lib/game-logic/capital-quiz/engine";
import type { FlagPracticeRegion } from "@/lib/game-logic/flag-quiz/regions";

/**
 * The /quiz/{slug} topic pages (docs/seo-geo-autopilot.md, section 2.2): one page per
 * `{X} quiz` search, each a filtered country set played in an existing engine. Every
 * count, name and answer on a page is derived from the data in src/lib/data/quiz.ts;
 * the copy here is only the wording around it.
 *
 * A topic exists only where an engine can deal a distinct board for it:
 *  - flags: Flag Quiz practice. The world set plays the twenty-second sprint; a continent
 *    plays the ten-flag regional board. Europe already lives at /practice/europe-flags and
 *    Oceania's 14 states cannot fill a regional board, so neither has a page here.
 *  - capitals: Capital Quiz practice, opened on the continent filter.
 *
 * `publishAfter` (YYYY-MM-DD, Europe/Berlin) phases a batch in without a code change: until
 * that day the page is noindex, off the hub and out of the sitemap and IndexNow.
 */
export type QuizScope = "world" | "africa" | "americas" | "asia" | "europe" | "oceania";

interface QuizTopicBase {
  slug: string;
  scope: QuizScope;
  /** H1 and breadcrumb name. */
  name: string;
  /** Full <title>, already ending in "| Countrivo". */
  metaTitle: string;
  description: string;
  /** The line under the H1. */
  lead: string;
  publishAfter: string;
}

export interface FlagTopic extends QuizTopicBase {
  kind: "flags";
  /** The regional board, or null for the world sprint. */
  region: FlagPracticeRegion | null;
}

export interface CapitalTopic extends QuizTopicBase {
  kind: "capitals";
  region: CapitalRegion;
}

export type QuizTopic = FlagTopic | CapitalTopic;

const FIRST_BATCH = "2026-12-01";

export const QUIZ_TOPICS: readonly QuizTopic[] = [
  {
    kind: "flags", slug: "flags-of-the-world", scope: "world", region: null,
    name: "Flags of the World Quiz",
    metaTitle: "Flags of the World Quiz: All {n} Countries, Free | Countrivo",
    description: "Free flags of the world quiz: name as many flags as you can in twenty seconds, four names each. Every flag of the {n} sovereign states, with the full answer key.",
    lead: "Every flag of every sovereign state. Twenty seconds, four names each.",
    publishAfter: FIRST_BATCH,
  },
  {
    kind: "flags", slug: "flags-of-africa", scope: "africa", region: "africa",
    name: "Flags of Africa Quiz",
    metaTitle: "Flags of Africa Quiz: Name All {n} African Flags | Countrivo",
    description: "Free flags of Africa quiz: ten African flags a round, four African country names each. Unlimited rounds, look-alike tips and every flag in the answer key.",
    lead: "Ten flags a round. Four African names each.",
    publishAfter: FIRST_BATCH,
  },
  {
    kind: "flags", slug: "flags-of-asia", scope: "asia", region: "asia",
    name: "Flags of Asia Quiz",
    metaTitle: "Flags of Asia Quiz: Name the {n} Asian Flags | Countrivo",
    description: "Free flags of Asia quiz: ten Asian flags a round, four Asian country names each. Unlimited rounds, look-alike tips and every flag in the answer key.",
    lead: "Ten flags a round. Four Asian names each.",
    publishAfter: FIRST_BATCH,
  },
  {
    kind: "flags", slug: "flags-of-the-americas", scope: "americas", region: "americas",
    name: "Flags of the Americas Quiz",
    metaTitle: "Flags of the Americas Quiz: North, Central and South America | Countrivo",
    description: "Free flags of the Americas quiz: ten flags a round from North, Central and South America and the Caribbean, four names each. Answer key included.",
    lead: "Ten flags a round from North and South America and the Caribbean.",
    publishAfter: FIRST_BATCH,
  },
  {
    kind: "capitals", slug: "capital-cities", scope: "world", region: "world",
    name: "World Capitals Quiz",
    metaTitle: "World Capitals Quiz: Capital Cities of Every Country | Countrivo",
    description: "Free capital cities quiz: a country is named, pick its capital from four cities. Ten rounds, unlimited boards, and every world capital in the answer key.",
    lead: "A country is named. Pick its capital from four cities.",
    publishAfter: FIRST_BATCH,
  },
  {
    kind: "capitals", slug: "capitals-of-europe", scope: "europe", region: "europe",
    name: "Capitals of Europe Quiz",
    metaTitle: "Capitals of Europe Quiz: European Capital Cities | Countrivo",
    description: "Free European capitals quiz: ten European countries, four capital cities each. Unlimited rounds and every capital of Europe in the answer key.",
    lead: "Ten European countries. Pick each capital from four cities.",
    publishAfter: FIRST_BATCH,
  },
  {
    kind: "capitals", slug: "capitals-of-africa", scope: "africa", region: "africa",
    name: "Capitals of Africa Quiz",
    metaTitle: "Capitals of Africa Quiz: African Capital Cities | Countrivo",
    description: "Free African capitals quiz: ten African countries, four capital cities each. Unlimited rounds and every capital of Africa in the answer key.",
    lead: "Ten African countries. Pick each capital from four cities.",
    publishAfter: FIRST_BATCH,
  },
  {
    kind: "capitals", slug: "capitals-of-asia", scope: "asia", region: "asia",
    name: "Capitals of Asia Quiz",
    metaTitle: "Capitals of Asia Quiz: Asian Capital Cities | Countrivo",
    description: "Free Asian capitals quiz: ten Asian countries, four capital cities each. Unlimited rounds and every capital of Asia in the answer key.",
    lead: "Ten Asian countries. Pick each capital from four cities.",
    publishAfter: FIRST_BATCH,
  },
  {
    kind: "capitals", slug: "capitals-of-the-americas", scope: "americas", region: "americas",
    name: "Capitals of the Americas Quiz",
    metaTitle: "Capitals of the Americas Quiz: North and South America | Countrivo",
    description: "Free capitals of the Americas quiz: ten countries from North, Central and South America and the Caribbean, four capital cities each. Answer key included.",
    lead: "Ten countries of the Americas. Pick each capital from four cities.",
    publishAfter: FIRST_BATCH,
  },
  {
    kind: "capitals", slug: "capitals-of-oceania", scope: "oceania", region: "oceania",
    name: "Capitals of Oceania Quiz",
    metaTitle: "Capitals of Oceania Quiz: Australia and the Pacific | Countrivo",
    description: "Free capitals of Oceania quiz: ten Pacific countries, four capital cities each. Unlimited rounds and all {n} capitals of Oceania in the answer key.",
    lead: "Ten Pacific countries. Pick each capital from four cities.",
    publishAfter: FIRST_BATCH,
  },
];

export const QUIZ_SLUGS: readonly string[] = QUIZ_TOPICS.map((topic) => topic.slug);

export function getQuizTopic(slug: string): QuizTopic | null {
  return QUIZ_TOPICS.find((topic) => topic.slug === slug) ?? null;
}

/** True once the topic's batch is live on `dateKey` (YYYY-MM-DD, Europe/Berlin). */
export function isQuizPublished(topic: QuizTopic, dateKey: string): boolean {
  return dateKey >= topic.publishAfter;
}

/** The topics live on `dateKey`, in hub order. */
export function publishedQuizTopics(dateKey: string): QuizTopic[] {
  return QUIZ_TOPICS.filter((topic) => isQuizPublished(topic, dateKey));
}

/** The name a sentence uses for a scope: "the world", "Africa", "the Americas". */
export const SCOPE_PLACE: Readonly<Record<QuizScope, string>> = {
  world: "the world",
  africa: "Africa",
  americas: "the Americas",
  asia: "Asia",
  europe: "Europe",
  oceania: "Oceania",
};
