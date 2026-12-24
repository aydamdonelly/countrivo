import type { Metadata } from "next";
import type { ReactNode } from "react";
import { tableGames, type GamePresentation } from "@/content/table";
import type { Locale, Localized } from "@/i18n/locale";
import { getAllGames, getDailyGames } from "@/lib/data/games";
import { gameHref } from "@/lib/game-href";
import { buildPageMetadata } from "@/lib/seo/page-metadata";
import { Clay, gameClayFrame } from "@/ui/clay";
import { Flag } from "@/ui/flag";
import { GamePlayLink } from "@/ui/game-play-link";
import { GameRow } from "@/ui/game-row";
import { ChevronRightIcon } from "@/ui/icons/chevron-right";
import { PinIcon } from "@/ui/icons/pin";
import { StatIcon } from "@/ui/icons/stat";
import { NavigationLink } from "@/ui/navigation-link";
import { numberWord } from "@/ui/result-format";
import { PageMain } from "@/ui/page-main";
import { SiteFoot } from "@/ui/site-foot";
import "./practice-tiles.css";
import "./practice-page.css";
import { GameName } from "@/ui/game-name";

interface Topic { href: string; title: string; meta: string }

interface Words {
  title: string;
  description: (games: number) => string;
  h1: string;
  lead: (games: string) => string;
  today: string;
  drills: string;
  drillsLine: string;
  dailies: string;
  dailiesLine: string;
  play: (title: string) => string;
  topics: string;
  map: Topic;
  quiz: Topic;
  europe: Topic;
  urban: Topic;
}

/*
 * /practice owns "unlimited geography games" (Search Console, November 2026); /games is the page for
 * "free geography games". The English title stays as it ranks. The count comes from the game list.
 */
const TEXT: Localized<Words> = {
  en: {
    title: "Unlimited Geography Games: Free Practice, No Account",
    description: games => `Unlimited geography games: fresh practice boards for all ${games} Countrivo games, from GeoWordle and Pinpoint to flag and capital quizzes. Free, no account.`,
    h1: "Unlimited geography games",
    lead: games => `Fresh boards of all ${games} games. Nothing counts here.`,
    today: "Today’s nine games",
    drills: "Two drills", drillsLine: "Practice only",
    dailies: "The nine daily games", dailiesLine: "Not today’s boards",
    play: title => `Practice ${title}`,
    topics: "By topic",
    map: { href: "/world-map-quiz", title: "World Map Quiz", meta: "On a blank world map" },
    quiz: { href: "/quiz", title: "Flag and capital quizzes", meta: "By continent, with every answer" },
    europe: { href: "/practice/europe-flags", title: "Flags of Europe", meta: "Four names for each flag" },
    urban: { href: "/practice/urban-geography", title: "How urban is the world?", meta: "Compare countries, then try the ruler" },
  },
  de: {
    title: "Geografie üben: kostenlose Spiele ohne Limit",
    description: games => `Geografie üben, so oft du magst: frische Runden zu allen ${games} Spielen von Countrivo, von GeoWordle bis zu Flaggen und Hauptstädten. Kostenlos, ohne Konto.`,
    h1: "Geografie üben, so oft du magst",
    lead: games => `Frische Aufgaben zu allen ${games} Spielen. Hier zählt nichts.`,
    today: "Die neun Spiele von heute",
    drills: "Zwei Übungsspiele", drillsLine: "Gibt es nur zum Üben",
    dailies: "Die neun täglichen Spiele", dailiesLine: "Andere Aufgaben als heute",
    play: title => `${title} üben`,
    topics: "Nach Thema",
    map: { href: "/world-map-quiz", title: "Weltkarten-Quiz", meta: "Auf der leeren Weltkarte" },
    quiz: { href: "/quiz", title: "Flaggen und Hauptstädte", meta: "Nach Kontinent, mit allen Antworten" },
    europe: { href: "/practice/europe-flags", title: "Flaggen Europas", meta: "Vier Länder zu jeder Flagge" },
    urban: { href: "/practice/urban-geography", title: "Wie städtisch ist die Welt?", meta: "Länder vergleichen, dann schätzen. Auf Englisch" },
  },
};

export function practiceMetadata(locale: Locale): Metadata {
  const t = TEXT[locale];
  return buildPageMetadata({ path: "/practice", locale, title: t.title, description: t.description(getAllGames().length), image: "site" });
}

function PracticeTile({ game, label, far }: { game: GamePresentation; label: string; /** Below the first screen of a phone. */ far: boolean }) {
  const frame = gameClayFrame(game.clay, game.done);
  return <li className="practice-tile" data-game={game.slug}>
    <GamePlayLink slug={game.slug} href={gameHref(game.slug, "practice")} prefetch={false} ariaLabel={label} className="practice-tile-link">
      <span className="practice-tile-clay"><Clay object={game.clay} state={frame.state} tone={frame.tone} sizes="48px" loading={far ? "lazy" : "eager"} /></span>
      <span className="practice-tile-copy"><b><GameName>{game.title}</GameName></b><span>{game.action}</span></span>
    </GamePlayLink>
  </li>;
}

/** The boards of the practice page in their order: the drills that exist for practice only, then the dailies as the registry lists them. */
export function practiceBoards(locale: Locale): { drills: GamePresentation[]; dailies: GamePresentation[] } {
  const daily = new Set(getDailyGames().map(game => game.slug));
  const games = tableGames(locale);
  return { drills: games.filter(game => !daily.has(game.slug)), dailies: games.filter(game => daily.has(game.slug)) };
}

/** Practice: what it is in one line, the eleven boards, and the topic pages. The same for everyone, so it stays static. */
export function PracticePage({ locale }: { locale: Locale }): ReactNode {
  const t = TEXT[locale];
  const { drills, dailies } = practiceBoards(locale), total = drills.length + dailies.length;
  const count = numberWord(total, locale) ?? String(total);
  const group = (id: string, title: string, line: string, list: readonly GamePresentation[]) => <section className="practice-group" aria-labelledby={id}>
    <header className="practice-head"><h2 id={id}>{title}</h2><span>{line}</span></header>
    <ul className="practice-tiles">{list.map((game, index) => <PracticeTile key={game.slug} game={game} label={t.play(game.title)} far={index >= 6} />)}</ul>
  </section>;
  return <><PageMain className="practice-page">
    <header className="practice-top">
      <h1 className="t-h1">{t.h1}</h1>
      <p>{t.lead(count)}</p>
      <NavigationLink href="/" className="practice-today">{t.today}<ChevronRightIcon size={16} /></NavigationLink>
    </header>
    {group("practice-drills", t.drills, t.drillsLine, drills)}
    {group("practice-dailies", t.dailies, t.dailiesLine, dailies)}
    <section className="practice-group ls" aria-labelledby="practice-topics">
      <header className="practice-head"><h2 id="practice-topics">{t.topics}</h2></header>
      <GameRow href={t.map.href} title={t.map.title} meta={t.map.meta} lead={<PinIcon size={24} />} />
      <GameRow href={t.quiz.href} title={t.quiz.title} meta={t.quiz.meta} lead={<Flag iso2="jp" size="xs" alt="" />} />
      <GameRow href={t.europe.href} title={t.europe.title} meta={t.europe.meta} lead={<Flag iso2="fr" size="xs" alt="" />} />
      <GameRow href={t.urban.href} title={t.urban.title} meta={t.urban.meta} lead={<StatIcon slug="urban-population-pct" size={24} />} />
    </section>
    </PageMain><SiteFoot feedback={false} /></>;
}
