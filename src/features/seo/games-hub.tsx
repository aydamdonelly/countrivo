import type { Metadata } from "next";
import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import type { ReactNode } from "react";
import { tableGames, type GamePresentation } from "@/content/table";
import { boardResult, fullResult } from "@/features/play/shell/board-words";
import { localePath, type Locale, type Localized } from "@/i18n/locale";
import { getDailyGames } from "@/lib/data/games";
import { dayView, EMPTY_DAY } from "@/lib/day-table";
import { gameHref } from "@/lib/game-href";
import { buildPageMetadata } from "@/lib/seo/page-metadata";
import { SITE_URL } from "@/lib/seo/site";
import { deviceDailyRows } from "@/server/anonymous-runs";
import { getClock } from "@/server/clock";
import { todayView } from "@/server/day-table";
import { getEdition } from "@/server/edition";
import { readDone } from "@/server/progress";
import type { GameLine } from "@/types/day";
import { Clay, gameClayFrame } from "@/ui/clay";
import { GamePlayLink } from "@/ui/game-play-link";
import { GameRow } from "@/ui/game-row";
import { CalendarIcon } from "@/ui/icons/calendar";
import { CheckIcon } from "@/ui/icons/check";
import { ChevronRightIcon } from "@/ui/icons/chevron-right";
import { GlobeIcon } from "@/ui/icons/globe";
import { PinIcon } from "@/ui/icons/pin";
import { ShuffleIcon } from "@/ui/icons/shuffle";
import { NavigationLink } from "@/ui/navigation-link";
import { QaList } from "@/ui/qa-list";
import { ordinal, playTime } from "@/ui/result-format";
import { PageMain } from "@/ui/page-main";
import { SiteFoot } from "@/ui/site-foot";
import "@/features/home/practice-tiles.css";
import "./games-hub.css";
import { GameName } from "@/ui/game-name";

interface Row { href: string; title: string; meta: string }

interface Words {
  title: string;
  description: string;
  h1: string;
  lead: string;
  today: string;
  /** The same button once this device has played all nine of today. */
  todayDone: string;
  daily: string;
  dailyLine: string;
  played: (count: number) => string;
  best: (result: string) => string;
  nobody: string;
  yours: (result: string, place: string | null, of: number) => string;
  play: string;
  see: string;
  open: (title: string) => string;
  drills: string;
  drillsLine: string;
  practise: (title: string) => string;
  more: string;
  rows: { practice: Row; archive: Row; map: Row; quiz: Row; like: Row | null };
  questions: string;
  faq: (dailies: string) => readonly { q: string; a: string }[];
  teachers: string;
  list: string;
}

/* The English title and description are the ones the page ranks with (/games, Search Console November 2026). */
const TEXT: Localized<Words> = {
  en: {
    title: "Free Geography Games: Daily Puzzles and Practice",
    description: "Play free geography games: GeoWordle, Country Draft, Flag Quiz and country stats puzzles. New daily boards and unlimited practice, no signup or download.",
    h1: "Free geography games",
    lead: "Nine short daily games and two drills. Everyone gets the same board, a result takes about a minute, and nobody needs an account.",
    today: "Play today’s nine in a row",
    todayDone: "All nine played: today’s leaderboard",
    daily: "Nine daily games", dailyLine: "New at midnight, Berlin time",
    played: count => `${count} played today`, best: result => `best ${result}`, nobody: "Nobody yet today",
    yours: (result, place, of) => place ? `Your result: ${result}, ${place} of ${of} so far` : `Your result: ${result}`,
    play: "Play", see: "Result", open: title => `Play ${title}`,
    drills: "Two practice drills", drillsLine: "Unlimited, no leaderboard", practise: title => `Practice ${title}`,
    more: "More ways to play",
    rows: {
      practice: { href: "/practice", title: "Practice", meta: "A fresh board of every game, as often as you like" },
      archive: { href: "/archive", title: "Archive", meta: "Every past day, with its answers" },
      map: { href: "/world-map-quiz", title: "World Map Quiz", meta: "Find countries on a blank map" },
      quiz: { href: "/quiz", title: "Geography quizzes", meta: "Flags and capitals by continent, with every answer" },
      like: { href: "/games-like-worldle", title: "Games like Worldle", meta: "Worldle, Globle, Travle and Seterra next to ours" },
    },
    questions: "Questions",
    faq: dailies => [
      { q: "What are the best free geography games online?", a: `Countrivo has ${dailies} daily geography games: guess a hidden country, name flags against the clock, place countries on a map, size them by eye, mix a flag colour, call statistics higher or lower, and build a cabinet of famous people. Two more, Speed Flags and Capital Quiz, are unlimited practice.` },
      { q: "Do I need an account to play?", a: "No. There are no accounts. Results save on this device. After a daily game you can put a name on the leaderboard if you like." },
      { q: "How does a daily game work?", a: "One board a day per game, the same for everyone, one try. Your result goes on today’s leaderboard until midnight, Berlin time. Practice is unlimited and never counts." },
    ],
    teachers: "Teaching geography? Countrivo works in class without accounts",
    list: "Free geography games",
  },
  de: {
    title: "Kostenlose Geografie-Spiele: jeden Tag neun Runden",
    description: "Kostenlose Geografie-Spiele auf Deutsch: Länder erraten, Flaggen erkennen, Größen und Zahlen schätzen. Jeden Tag neun neue Runden und freies Üben, ohne Konto.",
    h1: "Kostenlose Geografie-Spiele",
    lead: "Neun kurze tägliche Spiele und zwei zum Üben. Alle bekommen dieselben Aufgaben, ein Spiel dauert etwa eine Minute, und niemand braucht ein Konto.",
    today: "Die neun von heute am Stück spielen",
    todayDone: "Alle neun gespielt: zur Bestenliste von heute",
    daily: "Neun tägliche Spiele", dailyLine: "Neu um Mitternacht, Berliner Zeit",
    played: count => `${count} heute gespielt`, best: result => `Bestwert ${result}`, nobody: "Heute noch niemand",
    yours: (result, place, of) => place ? `Dein Ergebnis: ${result}, bisher ${place} von ${of}` : `Dein Ergebnis: ${result}`,
    play: "Spielen", see: "Ergebnis", open: title => `${title} spielen`,
    drills: "Zwei Übungsspiele", drillsLine: "Ohne Limit, ohne Bestenliste", practise: title => `${title} üben`,
    more: "Noch mehr zu spielen",
    rows: {
      practice: { href: "/practice", title: "Üben", meta: "Ein frisches Spiel von jedem, so oft du magst" },
      archive: { href: "/archive", title: "Archiv", meta: "Alle vergangenen Tage mit ihren Antworten" },
      map: { href: "/world-map-quiz", title: "Weltkarten-Quiz", meta: "Länder auf einer leeren Karte finden" },
      quiz: { href: "/quiz", title: "Geografie-Quiz", meta: "Flaggen und Hauptstädte nach Kontinent, mit allen Antworten" },
      like: null,
    },
    questions: "Fragen",
    faq: dailies => [
      { q: "Welche kostenlosen Geografie-Spiele gibt es hier?", a: `Countrivo hat ${dailies} tägliche Geografie-Spiele: ein gesuchtes Land erraten, Flaggen gegen die Uhr erkennen, Länder auf der Karte finden, ihre Größe schätzen, eine Flaggenfarbe mischen, Zahlen vergleichen und ein Kabinett aus berühmten Menschen besetzen. Dazu kommen Speed Flags und Capital Quiz zum freien Üben.` },
      { q: "Brauche ich ein Konto?", a: "Nein. Es gibt keine Konten. Deine Ergebnisse bleiben auf diesem Gerät. Nach einem täglichen Spiel kannst du dich mit einem Namen in die Bestenliste eintragen, wenn du magst." },
      { q: "Wie funktioniert ein tägliches Spiel?", a: "Pro Spiel gibt es jeden Tag eine Aufgabe, für alle dieselbe, mit einem Versuch. Dein Ergebnis steht bis Mitternacht (Berliner Zeit) in der Bestenliste von heute. Üben geht ohne Limit und zählt nie." },
    ],
    teachers: "Geografie im Unterricht? Countrivo läuft in der Klasse ohne Konten",
    list: "Kostenlose Geografie-Spiele",
  },
};

const NUMBER: Localized<readonly string[]> = { en: ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"], de: ["", "ein", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf"] };

export function gamesHubMetadata(locale: Locale): Metadata {
  const t = TEXT[locale];
  return buildPageMetadata({ path: "/games", locale, title: t.title, description: t.description, image: "site" });
}

function DailyCard({ game, index, locale, line, score, known }: { game: GamePresentation; index: number; locale: Locale; line: GameLine | undefined; score: string | undefined; /** Today's table could be read. */ known: boolean }) {
  const t = TEXT[locale];
  const frame = gameClayFrame(game.clay, game.done);
  return <li className="hub-card" data-game={game.slug} data-state={score ? "done" : "open"}>
    <GamePlayLink slug={game.slug} href={gameHref(game.slug)} prefetch={false} ariaLabel={t.open(game.title)} className="hub-card-link">
      <span className="hub-card-art"><b className="num">{index + 1}</b><Clay object={game.clay} state={frame.state} tone={frame.tone} sizes="(min-width: 900px) 96px, 72px" loading={index < 3 ? "eager" : "lazy"} /></span>
      <span className="hub-card-body">
        <h3><GameName>{game.title}</GameName></h3>
        <span className="hub-card-promise">{game.promise}</span>
        <span className="hub-card-facts num">{game.length} · {playTime(game.seconds, locale)}</span>
        {score
          ? <span className="hub-card-own num"><CheckIcon size={14} />{t.yours(fullResult(game.slug, score, locale), line?.you?.rank ? ordinal(line.you.rank, locale) : null, line?.players ?? 0)}</span>
          : !known ? null : <span className="hub-card-day num">{line?.players ? <>{t.played(line.players)}{line.best ? <> · {t.best(boardResult(game.slug, line.best.display, locale))}</> : null}</> : t.nobody}</span>}
      </span>
      <span className="hub-card-go">{score ? t.see : t.play}<ChevronRightIcon size={16} /></span>
    </GamePlayLink>
  </li>;
}

/** A read that may fail while the database is away: the page then shows what it has. */
async function orElse<T>(read: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await read();
  } catch (error) {
    unstable_rethrow(error);
    console.error("[games] a read failed", error);
    return fallback;
  }
}

/**
 * /games: all nine dailies and the two drills, for people and for search. No board stands here (that is the
 * home): every game says what one does in a sentence, how long it takes, and how today is going.
 */
export async function GamesHub({ locale }: { locale: Locale }): Promise<ReactNode> {
  const t = TEXT[locale];
  // The list stands without the database too: then no game says how today is going.
  const [clock, edition, jar] = await Promise.all([getClock(), orElse(getEdition, null), cookies()]);
  const day = await orElse(() => todayView(null), dayView(EMPTY_DAY(clock.dateKey, false), getDailyGames().map(game => game.slug), null));
  // The results this browser remembers, then the ones the server holds for the device.
  const scores: Record<string, string> = edition === null ? {} : { ...readDone(jar, clock.dateKey, edition) };
  if (edition !== null) for (const run of await orElse(() => deviceDailyRows(clock.dateKey, edition), [])) if (run.score_display) scores[run.game_slug] = run.score_display;
  const dailySlugs = new Set(getDailyGames().map(game => game.slug));
  const games = tableGames(locale);
  const daily = games.filter(game => dailySlugs.has(game.slug)), drills = games.filter(game => !dailySlugs.has(game.slug));
  const rows = [t.rows.practice, t.rows.archive, t.rows.map, t.rows.quiz, ...(t.rows.like ? [t.rows.like] : [])];
  const icons = [<ShuffleIcon key="p" size={24} />, <CalendarIcon key="a" size={24} />, <PinIcon key="m" size={24} />, <GlobeIcon key="q" size={24} />, <GlobeIcon key="l" size={24} />];
  const faq = t.faq(NUMBER[locale][daily.length] ?? String(daily.length));
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "ItemList", name: t.list, inLanguage: locale, itemListElement: games.map((game, index) => ({ "@type": "ListItem", position: index + 1, name: game.title, url: `${SITE_URL}${localePath(locale, gameHref(game.slug))}` })) },
      { "@type": "FAQPage", inLanguage: locale, mainEntity: faq.map(item => ({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: item.a } })) },
    ],
  };
  return <><PageMain className="hub-page">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    <header className="hub-top">
      <h1 className="t-h1">{t.h1}</h1>
      <p>{t.lead}</p>
      {daily.every(game => scores[game.slug])
        ? <NavigationLink href="/leaderboard" className="btn btn-primary hub-today">{t.todayDone}</NavigationLink>
        : <NavigationLink href="/" className="btn btn-primary hub-today">{t.today}</NavigationLink>}
    </header>
    <section className="hub-group" aria-labelledby="hub-daily">
      <header className="hub-head"><h2 id="hub-daily">{t.daily}</h2><span>{t.dailyLine}</span></header>
      <ol className="hub-cards">{daily.map((game, index) => <DailyCard key={game.slug} game={game} index={index} locale={locale} line={day.available ? day.games[game.slug] : undefined} score={scores[game.slug]} known={day.available} />)}</ol>
    </section>
    <section className="hub-group" aria-labelledby="hub-drills">
      <header className="hub-head"><h2 id="hub-drills">{t.drills}</h2><span>{t.drillsLine}</span></header>
      <ul className="practice-tiles hub-drills">{drills.map(game => {
        const frame = gameClayFrame(game.clay, game.done);
        return <li key={game.slug} className="practice-tile" data-game={game.slug}>
          <GamePlayLink slug={game.slug} href={gameHref(game.slug, "practice")} prefetch={false} ariaLabel={t.practise(game.title)} className="practice-tile-link">
            <span className="practice-tile-clay"><Clay object={game.clay} state={frame.state} tone={frame.tone} sizes="48px" /></span>
            <span className="practice-tile-copy"><b><GameName>{game.title}</GameName></b><span>{game.promise}</span></span>
            <span className="practice-tile-time num">{playTime(game.seconds, locale)}</span>
          </GamePlayLink>
        </li>;
      })}</ul>
    </section>
    <section className="hub-group ls" aria-labelledby="hub-more">
      <header className="hub-head"><h2 id="hub-more">{t.more}</h2></header>
      {rows.map((row, index) => <GameRow key={row.href} href={row.href} title={row.title} meta={row.meta} lead={icons[index]} />)}
    </section>
    <section className="hub-group" aria-labelledby="hub-questions">
      <header className="hub-head"><h2 id="hub-questions">{t.questions}</h2></header>
      <QaList open="details" items={faq} />
      <p className="hub-teachers"><NavigationLink href="/about#teachers">{t.teachers}</NavigationLink></p>
    </section>
    </PageMain><SiteFoot feedback={false} /></>;
}
