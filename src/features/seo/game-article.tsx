import type { ReactNode } from "react";
import { Link } from "@/ui/link";
import { getGameBySlug } from "@/lib/data/games";
import { gamePresentation, stepPicture, tableGames } from "@/content/table";
import { publishedQuizTopics, quizWords } from "@/content/quiz-topics";
import { gameQuestions, getGameCopy } from "@/lib/seo/game-copy";
import { buildGameJsonLd } from "@/lib/seo/game-metadata";
import { JOBS } from "@/lib/game-logic/country-draft/words";
import { gameHref, isDailyGame } from "@/lib/game-href";
import { getTodayDateKey } from "@/lib/daily-seed";
import { keepUnits } from "@/i18n/format";
import type { Locale, Localized } from "@/i18n/locale";
import { Clay, gameClayFrame } from "@/ui/clay";
import { playTime } from "@/ui/result-format";
import { APP_STORE_URL } from "@/lib/seo/site";
import { GameJsonLd } from "./game-jsonld";
import { GameYesterday } from "./game-yesterday";
import "./game-article.css";
import { GameName } from "@/ui/game-name";

interface Texts {
  ways: string;
  unlimited: string;
  board: string;
  past: string;
  drills: string;
  steps: string;
  scoring: string;
  target: (par: string) => string;
  jobs: string;
  questions: string;
  about: (game: string) => string;
  further: string;
  others: string;
  othersLine: string;
  practice: string;
  app: string;
  /** Capital Quiz only: the way to the page that answers the search, with the list of answers. */
  capitals: string;
}

const TEXT: Localized<Texts> = {
  en: {
    ways: "More of this game", unlimited: "Unlimited practice", board: "Today’s leaderboard", past: "Past days", drills: "All practice games",
    steps: "How to play", scoring: "How scoring works", target: par => `Target of the day: ${par}`, jobs: "The five jobs",
    questions: "Questions", about: game => `About ${game}`, further: "Goes well with it",
    others: "The other games", othersLine: "Each takes about a minute. New every day at midnight in Berlin.", practice: "Practice", app: "Also on iPhone: Countrivo on the App Store",
    capitals: "World Capitals Quiz with answer list",
  },
  de: {
    ways: "Mehr von diesem Spiel", unlimited: "Unbegrenzt üben", board: "Bestenliste von heute", past: "Frühere Tage", drills: "Alle Übungsspiele",
    steps: "So geht’s", scoring: "So wird gezählt", target: par => `Tagesziel: ${par}`, jobs: "Die fünf Ämter",
    questions: "Fragen", about: game => `Über ${game}`, further: "Passt dazu",
    others: "Die anderen Spiele", othersLine: "Jedes dauert etwa eine Minute. Jeden Tag neu, um Mitternacht in Berlin.", practice: "Üben", app: "Auch fürs iPhone: Countrivo im App Store",
    capitals: "Hauptstädte-Quiz Welt mit Antwortliste",
  },
};

/** The five cabinet jobs of Country Draft with their clay, named in both languages. */
/** One clay object per job, in the order of `JOBS` in the game's own words. */
const JOB_CLAY = ["cl-10", "cl-11", "cl-12", "cl-13", "cl-14"] as const;

interface Further { href: string; label: Localized<string> }

const CONTINENT_LISTS: readonly Further[] = [
  { href: "/lists/countries-in-europe", label: { en: "Countries of Europe with their capitals", de: "Länder Europas mit Hauptstädten (auf Englisch)" } },
  { href: "/lists/countries-in-africa", label: { en: "Countries of Africa with their capitals", de: "Länder Afrikas mit Hauptstädten (auf Englisch)" } },
  { href: "/lists/countries-in-asia", label: { en: "Countries of Asia with their capitals", de: "Länder Asiens mit Hauptstädten (auf Englisch)" } },
  { href: "/lists/countries-in-americas", label: { en: "Countries of the Americas with their capitals", de: "Länder Amerikas mit Hauptstädten (auf Englisch)" } },
  { href: "/lists/countries-in-oceania", label: { en: "Countries of Oceania with their capitals", de: "Länder Ozeaniens mit Hauptstädten (auf Englisch)" } },
];

const QUIZZES: Further = { href: "/quiz", label: { en: "Every quiz by continent", de: "Alle Quiz nach Kontinent" } };
const RANKINGS: Further = { href: "/categories", label: { en: "World rankings by statistic", de: "Ranglisten der Welt nach Statistik (auf Englisch)" } };
const COUNTRIES: Further = { href: "/countries", label: { en: "Every country with flag, capital and neighbours", de: "Alle Länder mit Flagge, Hauptstadt und Nachbarn (auf Englisch)" } };

/** Pages that answer a neighbouring search, linked once from the game they belong to. English-only pages say so in German. */
const FURTHER: Readonly<Record<string, readonly Further[]>> = {
  "geo-wordle": [
    { href: "/games/pinpoint", label: { en: "Pinpoint: find countries on a blank map", de: "Pinpoint: Länder auf der leeren Karte finden" } },
    { href: "/games-like-worldle", label: { en: "Games like Worldle, compared", de: "Spiele wie Worldle im Vergleich (auf Englisch)" } },
    COUNTRIES,
  ],
  "country-draft": [
    { href: "/games/blind-pick", label: { en: "Blind Pick: draft countries onto world rankings", de: "Blind Pick: Länder auf Ranglisten setzen" } },
    COUNTRIES,
  ],
  "blind-pick": [RANKINGS, { href: "/games/higher-or-lower", label: { en: "Higher or Lower: one ranking, ten calls", de: "Higher or Lower: eine Rangliste, zehn Vergleiche" } }],
  "higher-or-lower": [RANKINGS, { href: "/lists/most-populated-countries", label: { en: "The most populated countries", de: "Die Länder mit den meisten Einwohnern (auf Englisch)" } }],
  "stat-guesser": [RANKINGS, { href: "/lists/largest-countries", label: { en: "The largest countries by area", de: "Die größten Länder nach Fläche (auf Englisch)" } }],
  "size-up": [
    { href: "/lists/largest-countries", label: { en: "The largest countries by area", de: "Die größten Länder nach Fläche (auf Englisch)" } },
    { href: "/countries/germany", label: { en: "How big is Germany?", de: "Wie groß ist Deutschland? (auf Englisch)" } },
    { href: "/games/pinpoint", label: { en: "Pinpoint: place countries on a map", de: "Pinpoint: Länder auf der Karte finden" } },
  ],
  pinpoint: [
    { href: "/world-map-quiz", label: { en: "World Map Quiz: unlimited rounds on the blank map", de: "Weltkarten-Quiz: beliebig viele Runden auf der leeren Karte" } },
    QUIZZES,
    COUNTRIES,
  ],
  "flag-quiz": [
    { href: "/practice/europe-flags", label: { en: "Flags of Europe quiz", de: "Flaggen-Quiz Europa" } },
    { href: "/games/speed-flags", label: { en: "Speed Flags: thirty seconds, two names", de: "Speed Flags: dreißig Sekunden, zwei Länder" } },
    { href: "/games/flag-mixer", label: { en: "Flag Mixer: mix a flag colour by eye", de: "Flag Mixer: Flaggenfarben mischen" } },
  ],
  "flag-mixer": [
    { href: "/games/flag-quiz", label: { en: "Flag Quiz: the daily twenty-second sprint", de: "Flag Quiz: der tägliche Sprint über zwanzig Sekunden" } },
    { href: "/games/speed-flags", label: { en: "Speed Flags: thirty seconds of practice", de: "Speed Flags: dreißig Sekunden zum Üben" } },
  ],
  "speed-flags": [
    { href: "/games/flag-quiz", label: { en: "Flag Quiz: the daily round with a leaderboard", de: "Flag Quiz: die tägliche Runde mit Bestenliste" } },
    { href: "/practice/europe-flags", label: { en: "Flags of Europe quiz", de: "Flaggen-Quiz Europa" } },
  ],
  "capital-quiz": [
    ...CONTINENT_LISTS,
    { href: "/lists/more-than-one-capital", label: { en: "Countries with more than one capital", de: "Länder mit mehr als einer Hauptstadt (auf Englisch)" } },
  ],
};

/** Short German names of the quiz topics that open a game on one region; a topic without one takes the German name of its own page. */
const QUIZ_NAMES_DE: Readonly<Record<string, string>> = {
  "flags-of-the-world": "Flaggen-Quiz Welt",
  "flags-of-africa": "Flaggen-Quiz Afrika",
  "flags-of-asia": "Flaggen-Quiz Asien",
  "flags-of-the-americas": "Flaggen-Quiz Amerika",
  "capital-cities": "Hauptstädte-Quiz Welt",
  "capitals-of-europe": "Hauptstädte-Quiz Europa",
  "capitals-of-africa": "Hauptstädte-Quiz Afrika",
  "capitals-of-asia": "Hauptstädte-Quiz Asien",
  "capitals-of-the-americas": "Hauptstädte-Quiz Amerika",
  "capitals-of-oceania": "Hauptstädte-Quiz Ozeanien",
};

function Section({ id, title, className, children }: { id: string; title: string; className?: string; children: ReactNode }) {
  return <section className={className} aria-labelledby={id}><h3 id={id} className="t-h2 ga-h">{title}</h3>{children}</section>;
}

/**
 * What there is to know about a game, below its board: what it is in the words of a search, three
 * steps, how points are made, yesterday's answers, questions and the way to every other game.
 * Everything is open, nothing folds: a visitor from a search reads it like a page of the site, and
 * so does a crawler. The board above owns the page's first-level heading.
 */
export function GameArticle({ slug, locale }: { slug: string; locale: Locale }) {
  const game = getGameBySlug(slug);
  const presentation = gamePresentation(slug, locale);
  const copy = getGameCopy(slug, locale);
  if (!game || !presentation || !copy) return null;
  const t = TEXT[locale];
  const daily = isDailyGame(slug);
  const faq = gameQuestions(slug, locale, daily, presentation.par);
  const quizzes = publishedQuizTopics(getTodayDateKey())
    .filter(topic => (topic.kind === "flags" ? "flag-quiz" : "capital-quiz") === slug)
    .map((topic): Further => ({ href: `/quiz/${topic.slug}`, label: { en: topic.name, de: QUIZ_NAMES_DE[topic.slug] ?? quizWords(topic, "de").name } }));
  const further = [...(FURTHER[slug] ?? []), ...quizzes];
  const others = tableGames(locale).filter(other => other.slug !== slug);
  return <>
    <GameJsonLd game={buildGameJsonLd(slug, locale)} faq={faq} locale={locale} />
    <article className="game-article ga" data-game={slug}>
      <header className="ga-head">
        <h2 className="ga-title">{copy.heading}</h2>
        <p className="ga-lead">{copy.lead}</p>
        <nav className="ga-ways" aria-label={t.ways}>
          {daily ? <>
            <Link href={gameHref(slug, "practice")}>{t.unlimited}</Link>
            <Link href={`/games/${slug}/leaderboard`}>{t.board}</Link>
            <Link href={`/games/${slug}/archive`}>{t.past}</Link>
          </> : <Link href="/practice">{t.drills}</Link>}
          {slug === "capital-quiz" ? <Link href="/quiz/capital-cities">{t.capitals}</Link> : null}
        </nav>
      </header>

      <Section id="ga-steps" title={t.steps} className="ga-steps">
        {/* The same three sentences and pictures as the help sheet of the board (src/ui/game-help.tsx). */}
        <ol>{presentation.steps.map((step, index) => {
          const picture = stepPicture(slug, index, locale);
          return <li key={step}>
            {/* eslint-disable-next-line @next/next/no-img-element -- a small pre-sized picture below the fold */}
            {picture ? <img className="ga-pic" src={picture} width={600} height={450} alt="" loading="lazy" decoding="async" /> : null}
            <span className="ga-step"><b className="ga-num" aria-hidden="true">{index + 1}</b><span>{step}</span></span>
          </li>;
        })}</ol>
      </Section>

      <div className={daily ? "ga-pair" : "ga-pair ga-single"}>
        <section className="ga-card ga-scoring" aria-labelledby="ga-scoring">
          <h3 id="ga-scoring" className="t-h3">{t.scoring}</h3>
          <ul>{copy.scoring.map(line => <li key={line}>{keepUnits(line)}</li>)}</ul>
          {slug === "country-draft" ? <>
            <p className="ga-label">{t.jobs}</p>
            <ul className="ga-jobs">{JOBS[locale].map((job, index) => <li key={job.name}><Clay object={JOB_CLAY[index] ?? "cl-10"} sizes="56px" /><span><b>{job.name}</b><small>{job.wants}</small></span></li>)}</ul>
          </> : null}
        </section>
        {daily ? <GameYesterday slug={slug} title={game.title} locale={locale} /> : null}
      </div>

      <Section id="ga-questions" title={t.questions} className="ga-questions">
        <dl>{faq.map(item => <div key={item.q}><dt>{item.q}</dt><dd>{keepUnits(item.a)}</dd></div>)}</dl>
      </Section>

      <Section id="ga-about" title={t.about(game.title)} className="ga-about">
        <div className="ga-about-grid">
          <div className="ga-prose">{copy.about.map(paragraph => <p key={paragraph}>{paragraph}</p>)}</div>
          {further.length ? <nav aria-label={t.further}>
            <p className="ga-label">{t.further}</p>
            <ul className="ga-further">{further.map(link => <li key={link.href}><Link href={link.href}>{link.label[locale]}</Link></li>)}</ul>
          </nav> : null}
        </div>
      </Section>

      <Section id="ga-others" title={t.others} className="ga-others">
        <p className="ga-note">{t.othersLine}</p>
        <ul className="ga-tiles">{others.map(other => {
          const frame = gameClayFrame(other.clay, other.done);
          const otherDaily = isDailyGame(other.slug);
          return <li key={other.slug} data-game={other.slug}>
            <Link href={gameHref(other.slug)} className="ga-tile" prefetch={false}>
              <Clay object={other.clay} state={frame.state} tone={frame.tone} sizes="72px" />
              <span className="ga-tile-text"><b><GameName>{other.title}</GameName></b><span>{other.action}</span></span>
              <small>{otherDaily ? playTime(other.seconds, locale) : t.practice}</small>
            </Link>
          </li>;
        })}</ul>
      </Section>
      <p className="ga-app"><a className="app-store-link t-meta" href={APP_STORE_URL} rel="noopener">{t.app}</a></p>
    </article>
  </>;
}
