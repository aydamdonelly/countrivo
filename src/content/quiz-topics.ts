import type { CapitalRegion } from "@/lib/game-logic/capital-quiz/engine";
import type { FlagPracticeRegion } from "@/lib/game-logic/flag-quiz/regions";
import type { Locale } from "@/i18n/locale";

/**
 * The quiz pages by region: one page per `{X} quiz` search, and every page is the quiz. The board stands
 * on the page ready to play, the full list of the set below it. Every count, name and answer on a page is
 * derived from the data in src/lib/data/quiz.ts; the copy here is only the wording around it. A quiz says how
 * many flags, capitals or countries it asks ({n}); it never says that these are all there are (24 December 2026).
 *
 * A topic exists only where a board can be dealt for it:
 *  - flags: Flag Quiz practice. The world set plays the twenty-second sprint, a continent the ten-flag
 *    regional board. Oceania's 14 states cannot fill a regional board, so it has no flag page. The flags of
 *    Europe keep the address they have always had, /practice/europe-flags.
 *  - capitals: Capital Quiz practice, opened on the continent.
 *  - map: the map quiz, ten countries tapped on the map of the continent. The world keeps /world-map-quiz.
 *
 * Each topic carries its German twin under /de with the wording German searches use ("Flaggen-Quiz Europa",
 * "Hauptstädte-Quiz Europa", "Länder-Quiz Afrika", "Weltkarten-Quiz"), spelled as German spells it: a search
 * engine reads the hyphen like a space, a reader does not.
 *
 * `publishAfter` (YYYY-MM-DD, Europe/Berlin) phases a batch in without a code change: until
 * that day the page is noindex, off the hub and out of the sitemap and IndexNow.
 */
export type QuizScope = "world" | "africa" | "americas" | "asia" | "europe" | "oceania";
export type QuizKind = "flags" | "capitals" | "map";

/** The wording of a topic in one language. */
export interface QuizWords {
  /** H1 and breadcrumb name. */
  name: string;
  /** Full <title>, already ending in "| Countrivo". */
  metaTitle: string;
  description: string;
  /** The line under the H1. */
  lead: string;
}

interface QuizTopicBase extends QuizWords {
  slug: string;
  scope: QuizScope;
  /** The German twin. The fields above are the English page. */
  de: QuizWords;
  publishAfter: string;
  /** The address of a topic that does not live under /quiz. */
  path?: string;
  /** The key of its last-modified date where it is not `quiz:{slug}`. */
  stamp?: string;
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

export interface MapTopic extends QuizTopicBase {
  kind: "map";
}

export type QuizTopic = FlagTopic | CapitalTopic | MapTopic;

const FIRST_BATCH = "2026-12-01";
/** The map quizzes by continent (the frame rebuild of December 2026). */
const MAP_BATCH = "2026-12-23";

export const QUIZ_TOPICS: readonly QuizTopic[] = [
  {
    kind: "flags", slug: "flags-of-the-world", scope: "world", region: null,
    name: "Flags of the World Quiz",
    metaTitle: "Flags of the World Quiz: {n} Flags, 20 Seconds | Countrivo",
    description: "Free flags of the world quiz: name as many flags as you can in twenty seconds, four names each. {n} flags can come up, and the answer key shows them.",
    lead: "Flags from all over the world. Twenty seconds, four names each.",
    de: {
      name: "Flaggen der Welt: das Quiz",
      metaTitle: "Flaggen der Welt: Quiz mit {n} Länderflaggen | Countrivo",
      description: "Kostenloses Flaggen-Quiz: Erkenne in zwanzig Sekunden so viele Flaggen der Welt wie möglich, je vier Namen zur Wahl. Dazu {n} Flaggen als Liste.",
      lead: "Flaggen aus aller Welt. Zwanzig Sekunden, je vier Namen.",
    },
    publishAfter: FIRST_BATCH,
  },
  {
    kind: "flags", slug: "flags-of-africa", scope: "africa", region: "africa",
    name: "Flags of Africa Quiz",
    metaTitle: "Flags of Africa Quiz: Name {n} African Flags | Countrivo",
    description: "Free flags of Africa quiz: ten African flags a round, four African country names each. Unlimited rounds, look-alike tips and the answer key.",
    lead: "Ten flags a round. Four African names each.",
    de: {
      name: "Flaggen-Quiz Afrika",
      metaTitle: "Flaggen-Quiz Afrika: {n} Flaggen Afrikas erkennen | Countrivo",
      description: "Kostenloses Flaggen-Quiz für Afrika: zehn afrikanische Flaggen pro Runde, je vier Länder zur Wahl. Beliebig viele Runden, dazu die Flaggen Afrikas als Liste.",
      lead: "Zehn Flaggen pro Runde. Je vier Länder Afrikas zur Wahl.",
    },
    publishAfter: FIRST_BATCH,
  },
  {
    kind: "flags", slug: "flags-of-asia", scope: "asia", region: "asia",
    name: "Flags of Asia Quiz",
    metaTitle: "Flags of Asia Quiz: Name {n} Asian Flags | Countrivo",
    description: "Free flags of Asia quiz: ten Asian flags a round, four Asian country names each. Unlimited rounds, look-alike tips and the answer key.",
    lead: "Ten flags a round. Four Asian names each.",
    de: {
      name: "Flaggen-Quiz Asien",
      metaTitle: "Flaggen-Quiz Asien: {n} Flaggen Asiens erkennen | Countrivo",
      description: "Kostenloses Flaggen-Quiz für Asien: zehn asiatische Flaggen pro Runde, je vier Länder zur Wahl. Beliebig viele Runden, dazu die Flaggen Asiens als Liste.",
      lead: "Zehn Flaggen pro Runde. Je vier Länder Asiens zur Wahl.",
    },
    publishAfter: FIRST_BATCH,
  },
  {
    kind: "flags", slug: "flags-of-the-americas", scope: "americas", region: "americas",
    name: "Flags of the Americas Quiz",
    metaTitle: "Flags of the Americas Quiz: North and South America | Countrivo",
    description: "Free flags of the Americas quiz: ten flags a round from North, Central and South America and the Caribbean, four names each. Answer key included.",
    lead: "Ten flags a round from North and South America and the Caribbean.",
    de: {
      name: "Flaggen-Quiz Amerika",
      metaTitle: "Flaggen-Quiz Amerika: Nord-, Mittel- und Südamerika | Countrivo",
      description: "Kostenloses Flaggen-Quiz für Amerika: zehn Flaggen pro Runde aus Nord-, Mittel- und Südamerika und der Karibik, je vier Länder zur Wahl. Mit Liste.",
      lead: "Zehn Flaggen pro Runde aus Nord- und Südamerika und der Karibik.",
    },
    publishAfter: FIRST_BATCH,
  },
  {
    kind: "capitals", slug: "capital-cities", scope: "world", region: "world",
    name: "World Capitals Quiz",
    metaTitle: "World Capitals Quiz: Capital Cities of the World | Countrivo",
    description: "Free capital cities quiz: a country is named, pick its capital from four cities. Ten countries a round, unlimited rounds, and the capitals in the answer key.",
    lead: "A country is named. Pick its capital from four cities.",
    de: {
      name: "Hauptstädte der Welt: das Quiz",
      metaTitle: "Hauptstädte-Quiz: Die Hauptstädte der Welt erraten | Countrivo",
      description: "Kostenloses Hauptstädte-Quiz: Ein Land wird genannt, du wählst seine Hauptstadt aus vier Städten. Zehn Länder pro Runde, dazu die Hauptstädte als Liste.",
      lead: "Ein Land wird genannt. Wähl seine Hauptstadt aus vier Städten.",
    },
    publishAfter: FIRST_BATCH,
  },
  {
    kind: "capitals", slug: "capitals-of-europe", scope: "europe", region: "europe",
    name: "Capitals of Europe Quiz",
    metaTitle: "Capitals of Europe Quiz: European Capital Cities | Countrivo",
    description: "Free European capitals quiz: ten European countries, four capital cities each. Unlimited rounds, with the capitals of Europe in the answer key.",
    lead: "Ten European countries. Pick each capital from four cities.",
    de: {
      name: "Hauptstädte-Quiz Europa",
      metaTitle: "Hauptstädte-Quiz Europa: Die Hauptstädte Europas üben | Countrivo",
      description: "Kostenloses Hauptstädte-Quiz für Europa: zehn Länder, je vier Städte zur Wahl. Beliebig viele Runden, dazu die Hauptstädte Europas als Liste.",
      lead: "Zehn Länder Europas. Wähl jede Hauptstadt aus vier Städten.",
    },
    publishAfter: FIRST_BATCH,
  },
  {
    kind: "capitals", slug: "capitals-of-africa", scope: "africa", region: "africa",
    name: "Capitals of Africa Quiz",
    metaTitle: "Capitals of Africa Quiz: African Capital Cities | Countrivo",
    description: "Free African capitals quiz: ten African countries, four capital cities each. Unlimited rounds, with the capitals of Africa in the answer key.",
    lead: "Ten African countries. Pick each capital from four cities.",
    de: {
      name: "Hauptstädte-Quiz Afrika",
      metaTitle: "Hauptstädte-Quiz Afrika: Die Hauptstädte Afrikas üben | Countrivo",
      description: "Kostenloses Hauptstädte-Quiz für Afrika: zehn Länder, je vier Städte zur Wahl. Beliebig viele Runden, dazu die Hauptstädte Afrikas als Liste.",
      lead: "Zehn Länder Afrikas. Wähl jede Hauptstadt aus vier Städten.",
    },
    publishAfter: FIRST_BATCH,
  },
  {
    kind: "capitals", slug: "capitals-of-asia", scope: "asia", region: "asia",
    name: "Capitals of Asia Quiz",
    metaTitle: "Capitals of Asia Quiz: Asian Capital Cities | Countrivo",
    description: "Free Asian capitals quiz: ten Asian countries, four capital cities each. Unlimited rounds, with the capitals of Asia in the answer key.",
    lead: "Ten Asian countries. Pick each capital from four cities.",
    de: {
      name: "Hauptstädte-Quiz Asien",
      metaTitle: "Hauptstädte-Quiz Asien: Die Hauptstädte Asiens üben | Countrivo",
      description: "Kostenloses Hauptstädte-Quiz für Asien: zehn Länder, je vier Städte zur Wahl. Beliebig viele Runden, dazu die Hauptstädte Asiens als Liste.",
      lead: "Zehn Länder Asiens. Wähl jede Hauptstadt aus vier Städten.",
    },
    publishAfter: FIRST_BATCH,
  },
  {
    kind: "capitals", slug: "capitals-of-the-americas", scope: "americas", region: "americas",
    name: "Capitals of the Americas Quiz",
    metaTitle: "Capitals of the Americas Quiz: North & South America | Countrivo",
    description: "Free capitals of the Americas quiz: ten countries from North, Central and South America and the Caribbean, four capital cities each. Answer key included.",
    lead: "Ten countries of the Americas. Pick each capital from four cities.",
    de: {
      name: "Hauptstädte-Quiz Amerika",
      metaTitle: "Hauptstädte-Quiz Amerika: Nord- und Südamerika | Countrivo",
      description: "Kostenloses Hauptstädte-Quiz für Amerika: zehn Länder aus Nord-, Mittel- und Südamerika und der Karibik, je vier Städte zur Wahl. Mit Liste.",
      lead: "Zehn Länder Amerikas. Wähl jede Hauptstadt aus vier Städten.",
    },
    publishAfter: FIRST_BATCH,
  },
  {
    kind: "capitals", slug: "capitals-of-oceania", scope: "oceania", region: "oceania",
    name: "Capitals of Oceania Quiz",
    metaTitle: "Capitals of Oceania Quiz: Australia and the Pacific | Countrivo",
    description: "Free capitals of Oceania quiz: ten Pacific countries, four capital cities each. Unlimited rounds, with {n} capitals of Oceania in the answer key.",
    lead: "Ten Pacific countries. Pick each capital from four cities.",
    de: {
      name: "Hauptstädte-Quiz Ozeanien",
      metaTitle: "Hauptstädte-Quiz Ozeanien: Australien und der Pazifik | Countrivo",
      description: "Kostenloses Hauptstädte-Quiz für Ozeanien: zehn Länder des Pazifiks, je vier Städte zur Wahl. Beliebig viele Runden, dazu {n} Hauptstädte Ozeaniens als Liste.",
      lead: "Zehn Länder des Pazifiks. Wähl jede Hauptstadt aus vier Städten.",
    },
    publishAfter: FIRST_BATCH,
  },
  {
    kind: "map", slug: "countries-of-europe", scope: "europe",
    name: "Countries of Europe Map Quiz",
    metaTitle: "Countries of Europe Map Quiz: {n} to Find | Countrivo",
    description: "Free map quiz of Europe: a country is named, you tap it on the map. Ten countries a round, a second try for the ones you missed, {n} countries to find.",
    lead: "A country is named. Tap it on the map of Europe.",
    de: {
      name: "Länder-Quiz Europa",
      metaTitle: "Länder-Quiz Europa: {n} Länder auf der Karte finden | Countrivo",
      description: "Länder-Quiz Europa: Ein Land wird genannt, du tippst es auf der Karte an. Zehn Länder pro Runde, {n} Länder Europas zu finden. Kostenlos, ohne Konto.",
      lead: "Ein Land wird genannt. Finde es auf der Europakarte.",
    },
    publishAfter: MAP_BATCH,
  },
  {
    kind: "map", slug: "countries-of-africa", scope: "africa",
    name: "Countries of Africa Map Quiz",
    metaTitle: "Countries of Africa Map Quiz: {n} to Find | Countrivo",
    description: "Free map quiz of Africa: a country is named, you tap it on the map. Ten countries a round, a second try for the ones you missed, {n} countries to find.",
    lead: "A country is named. Tap it on the map of Africa.",
    de: {
      name: "Länder-Quiz Afrika",
      metaTitle: "Länder-Quiz Afrika: {n} Länder auf der Karte finden | Countrivo",
      description: "Länder-Quiz Afrika: Ein Land wird genannt, du tippst es auf der Karte an. Zehn Länder pro Runde, {n} Länder Afrikas zu finden. Kostenlos, ohne Konto.",
      lead: "Ein Land wird genannt. Finde es auf der Afrikakarte.",
    },
    publishAfter: MAP_BATCH,
  },
  {
    kind: "map", slug: "countries-of-asia", scope: "asia",
    name: "Countries of Asia Map Quiz",
    metaTitle: "Countries of Asia Map Quiz: {n} to Find | Countrivo",
    description: "Free map quiz of Asia: a country is named, you tap it on the map. Ten countries a round, a second try for the ones you missed, {n} countries to find.",
    lead: "A country is named. Tap it on the map of Asia.",
    de: {
      name: "Länder-Quiz Asien",
      metaTitle: "Länder-Quiz Asien: {n} Länder auf der Karte finden | Countrivo",
      description: "Länder-Quiz Asien: Ein Land wird genannt, du tippst es auf der Karte an. Zehn Länder pro Runde, {n} Länder Asiens zu finden. Kostenlos, ohne Konto.",
      lead: "Ein Land wird genannt. Finde es auf der Asienkarte.",
    },
    publishAfter: MAP_BATCH,
  },
  {
    kind: "map", slug: "countries-of-the-americas", scope: "americas",
    name: "Countries of the Americas Map Quiz",
    metaTitle: "Countries of the Americas Map Quiz: {n} to Find | Countrivo",
    description: "Free map quiz of the Americas: a country is named, you tap it on the map. Ten countries a round, a second try for the ones you missed, {n} countries to find.",
    lead: "A country is named. Tap it on the map of the Americas.",
    de: {
      name: "Länder-Quiz Amerika",
      metaTitle: "Länder-Quiz Amerika: {n} Länder auf der Karte finden | Countrivo",
      description: "Länder-Quiz Amerika: Ein Land wird genannt, du tippst es auf der Karte an. Zehn Länder pro Runde, {n} Länder Amerikas zu finden. Kostenlos, ohne Konto.",
      lead: "Ein Land wird genannt. Finde es auf der Karte von Nord- und Südamerika.",
    },
    publishAfter: MAP_BATCH,
  },
  {
    kind: "map", slug: "countries-of-oceania", scope: "oceania",
    name: "Countries of Oceania Map Quiz",
    metaTitle: "Countries of Oceania Map Quiz: {n} to Find | Countrivo",
    description: "Free map quiz of Oceania: a country is named, you tap it on the map. Ten countries a round, a second try for the ones you missed, {n} countries to find.",
    lead: "A country is named. Tap it on the map of Oceania.",
    de: {
      name: "Länder-Quiz Ozeanien",
      metaTitle: "Länder-Quiz Ozeanien: {n} Länder auf der Karte finden | Countrivo",
      description: "Länder-Quiz Ozeanien: Ein Land wird genannt, du tippst es auf der Karte an. Zehn Länder pro Runde, {n} Länder Ozeaniens zu finden. Kostenlos, ohne Konto.",
      lead: "Ein Land wird genannt. Finde es auf der Karte von Ozeanien.",
    },
    publishAfter: MAP_BATCH,
  },
];

/** Topics that keep an address of their own; everything else about them is a quiz topic. */
export const HOME_TOPICS: readonly QuizTopic[] = [
  {
    kind: "flags", slug: "europe-flags", scope: "europe", region: "europe", path: "/practice/europe-flags", stamp: "practice:europe-flags",
    name: "Flags of Europe Quiz",
    metaTitle: "Europe Flag Quiz: Practise the Flags of Europe | Countrivo",
    description: "Practise European flags: ten questions, four European country names per flag. Free unlimited rounds, answer feedback and the flags of Europe as a list.",
    lead: "Ten flags a round. Four European names each.",
    de: {
      name: "Flaggen-Quiz Europa",
      metaTitle: "Flaggen-Quiz Europa: {n} Flaggen Europas erkennen | Countrivo",
      description: "Kostenloses Flaggen-Quiz für Europa: zehn europäische Flaggen pro Runde, je vier Länder zur Wahl. Beliebig viele Runden, dazu die Flaggen Europas als Liste.",
      lead: "Zehn Flaggen pro Runde. Je vier Länder Europas zur Wahl.",
    },
    publishAfter: FIRST_BATCH,
  },
  {
    kind: "map", slug: "world-map-quiz", scope: "world", path: "/world-map-quiz", stamp: "topic:world-map-quiz",
    name: "World Map Quiz",
    metaTitle: "World Map Quiz: Find the Countries on the Map, Free | Countrivo",
    description: "Free world map quiz: a country is named, you tap it on the world map. Ten countries a round, a second try for the ones you missed. Unlimited, no account.",
    lead: "A country is named. Tap it on the world map.",
    de: {
      name: "Weltkarten-Quiz",
      metaTitle: "Weltkarten-Quiz: Finde die Länder auf der Weltkarte | Countrivo",
      description: "Kostenloses Weltkarten-Quiz: Ein Land wird genannt, du tippst es auf der Weltkarte an. Zehn Länder pro Runde, beliebig viele Runden, ohne Konto.",
      lead: "Ein Land wird genannt. Finde es auf der Weltkarte.",
    },
    publishAfter: FIRST_BATCH,
  },
];

/** Every quiz by region, wherever it lives. */
export const ALL_QUIZ_TOPICS: readonly QuizTopic[] = [...QUIZ_TOPICS, ...HOME_TOPICS];

/** The address of a topic without a language. */
export function quizPath(topic: QuizTopic): string {
  return topic.path ?? `/quiz/${topic.slug}`;
}

/** The key of a topic's last-modified date. */
export function quizStamp(topic: QuizTopic): string {
  return topic.stamp ?? `quiz:${topic.slug}`;
}

/** A topic's wording in a language. */
export function quizWords(topic: QuizTopic, locale: Locale): QuizWords {
  return locale === "de" ? topic.de : topic;
}

export function getQuizTopic(slug: string): QuizTopic | null {
  return QUIZ_TOPICS.find((topic) => topic.slug === slug) ?? null;
}

/** True once the topic's batch is live on `dateKey` (YYYY-MM-DD, Europe/Berlin). */
export function isQuizPublished(topic: QuizTopic, dateKey: string): boolean {
  return dateKey >= topic.publishAfter;
}

/** The /quiz topics live on `dateKey`, in hub order. */
export function publishedQuizTopics(dateKey: string): QuizTopic[] {
  return QUIZ_TOPICS.filter((topic) => isQuizPublished(topic, dateKey));
}

/** The topic of a kind for a set, wherever it lives; null where the set has none or it is not live yet. */
export function topicFor(kind: QuizKind, scope: QuizScope, dateKey: string): QuizTopic | null {
  return ALL_QUIZ_TOPICS.find((topic) => topic.kind === kind && topic.scope === scope && isQuizPublished(topic, dateKey)) ?? null;
}
