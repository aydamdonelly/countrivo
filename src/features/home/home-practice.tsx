import { tableGames } from "@/content/table";
import type { Locale, Localized } from "@/i18n/locale";
import { getDailyGames, getDrillGames } from "@/lib/data/games";
import { gameHref } from "@/lib/game-href";
import { Clay, gameClayFrame } from "@/ui/clay";
import { GamePlayLink } from "@/ui/game-play-link";
import { ChevronRightIcon } from "@/ui/icons/chevron-right";
import { NavigationLink } from "@/ui/navigation-link";
import { numberWord, playTime } from "@/ui/result-format";
import "./practice-tiles.css";
import { GameName } from "@/ui/game-name";

interface Words {
  title: string;
  line: string;
  all: (count: string) => string;
  allLine: string;
  play: (title: string) => string;
}

const TEXT: Localized<Words> = {
  en: { title: "Practice", line: "Does not count. As often as you like.", all: count => `Practice all ${count}`, allLine: "A fresh board of every daily game", play: title => `Practice ${title}` },
  de: { title: "Üben", line: "Zählt nicht. So oft du magst.", all: count => `Alle ${count} üben`, allLine: "Ein frisches Spiel von jedem der neun", play: title => `${title} üben` },
};

/** Practice on the home: the two drills that exist only as practice, and the way to a practice board of every daily. */
export function HomePractice({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const drills = new Set(getDrillGames().map(game => game.slug));
  const count = getDailyGames().length;
  return <section className="home-block" aria-labelledby="home-practice">
    <header className="home-head"><h2 id="home-practice" className="home-h">{t.title}</h2><span className="home-count">{t.line}</span></header>
    <ul className="practice-tiles home-practice">
      {tableGames(locale).filter(game => drills.has(game.slug)).map(game => {
        const frame = gameClayFrame(game.clay, game.done);
        return <li key={game.slug} className="practice-tile" data-game={game.slug}>
          <GamePlayLink slug={game.slug} href={gameHref(game.slug, "practice")} prefetch={false} ariaLabel={t.play(game.title)} className="practice-tile-link">
            <span className="practice-tile-clay"><Clay object={game.clay} state={frame.state} tone={frame.tone} sizes="48px" /></span>
            <span className="practice-tile-copy"><b><GameName>{game.title}</GameName></b><span>{game.action}</span></span>
            <span className="practice-tile-time num">{playTime(game.seconds, locale)}</span>
          </GamePlayLink>
        </li>;
      })}
      <li className="practice-tile practice-tile-all">
        <NavigationLink href="/practice" prefetch={false} className="practice-tile-link">
          <span className="practice-tile-copy"><b>{t.all(numberWord(count, locale) ?? String(count))}</b><span>{t.allLine}</span></span>
          <ChevronRightIcon size={20} />
        </NavigationLink>
      </li>
    </ul>
  </section>;
}
