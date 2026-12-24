import { gamePresentation } from "@/content/table";
import { boardResult } from "@/features/play/shell/board-words";
import type { DailyRef } from "@/games/types";
import type { Locale, Localized } from "@/i18n/locale";
import { gameHref } from "@/lib/game-href";
import type { DayView } from "@/types/day";
import { Clay, gameClayFrame } from "@/ui/clay";
import { GamePlayLink } from "@/ui/game-play-link";
import { CheckIcon } from "@/ui/icons/check";
import { ordinal, playTime } from "@/ui/result-format";
import { GameName } from "@/ui/game-name";

interface Words {
  played: (count: number) => string;
  best: (result: string) => string;
  nobody: string;
  /** GeoWordle on a day on which no one has got there. */
  unfound: string;
  place: (place: string, of: number) => string;
  now: string;
  resume: string;
  open: (title: string) => string;
  result: (title: string, result: string) => string;
}

const TEXT: Localized<Words> = {
  en: {
    played: count => `${count} played today`, best: result => `best ${result}`, nobody: "Nobody yet today", unfound: "not found yet",
    place: (place, of) => `${place} of ${of} so far`, now: "On the board above", resume: "Started. Go on",
    open: title => `Play today’s ${title}`, result: (title, result) => `${title}, your result: ${result}`,
  },
  de: {
    played: count => `${count} gespielt`, best: result => `Bestwert ${result}`, nobody: "Heute noch niemand", unfound: "noch nicht gefunden",
    place: (place, of) => `bisher ${place} von ${of}`, now: "Liegt oben bereit", resume: "Angefangen. Weiter",
    open: title => `${title} von heute spielen`, result: (title, result) => `${title}, dein Ergebnis: ${result}`,
  },
};

interface GameTilesProps {
  locale: Locale;
  dailies: readonly DailyRef[];
  day: DayView;
  /** This device's finished scores today by slug, as stored. */
  scores: Readonly<Record<string, string>>;
  /** Dailies of this device with a move made and no result yet. */
  open: ReadonlySet<string>;
  /** The game on the board above the tiles. */
  current?: string;
}

/**
 * The nine games of the day as tiles in their own colours: the clay object, what one does, how long it
 * really takes, how many played it today and the best result so far. A finished game shows the own result
 * and place in its stead.
 */
export function GameTiles({ locale, dailies, day, scores, open, current }: GameTilesProps) {
  const t = TEXT[locale];
  return <ol className="home-tiles">{dailies.map(daily => {
    const game = gamePresentation(daily.slug, locale);
    if (!game) return null;
    const line = day.available ? day.games[daily.slug] : undefined;
    const score = scores[daily.slug];
    const own = score ? boardResult(daily.slug, score, locale) : null;
    const state = score ? "done" : daily.slug === current ? "now" : open.has(daily.slug) ? "progress" : "open";
    const frame = gameClayFrame(game.clay, game.done);
    return <li key={daily.slug} className="home-tile" data-game={daily.slug} data-state={state}>
      <GamePlayLink slug={daily.slug} href={gameHref(daily.slug)} ariaLabel={own ? t.result(game.title, own) : t.open(game.title)} className="home-tile-link">
        <Clay object={game.clay} state={frame.state} tone={frame.tone} sizes="(min-width: 900px) 84px, 68px" />
        <span className="home-tile-copy">
          <b className="home-tile-title"><GameName>{game.title}</GameName></b>
          <span className="home-tile-action">{state === "now" ? t.now : state === "progress" ? t.resume : game.action}</span>
          {own
            ? <span className="home-tile-own num"><CheckIcon size={14} /><b>{own}</b>{line?.you?.rank ? <span>{t.place(ordinal(line.you.rank, locale), line.players)}</span> : null}</span>
            : day.available ? <span className="home-tile-day num">{line?.players ? <>{t.played(line.players)}{line.best ? <> · {t.best(boardResult(daily.slug, line.best.display, locale))}</> : daily.slug === "geo-wordle" ? <> · {t.unfound}</> : null}</> : t.nobody}</span> : null}
        </span>
        <span className="home-tile-time num">{playTime(game.seconds, locale)}</span>
      </GamePlayLink>
    </li>;
  })}</ol>;
}
