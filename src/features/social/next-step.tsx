import type { ReactNode } from "react";
import { gamePresentation } from "@/content/table";
import { nextDailyAfter } from "@/features/play/daily-progress";
import { gapAhead } from "@/features/play/result/day-rise";
import type { Locale } from "@/i18n/locale";
import { gameHref } from "@/lib/game-href";
import type { DayTable } from "@/types/day";
import { Clay, gameClayFrame } from "@/ui/clay";
import { Countdown } from "@/ui/countdown";
import { GameName } from "@/ui/game-name";
import { GamePlayLink } from "@/ui/game-play-link";
import { ordinal, playTime } from "@/ui/result-format";
import { boardWords } from "./leaderboard-words";
import "@/features/play/result/next-game.css";

/**
 * The daily to play next. A board whose own game is still open offers that one; otherwise the first open game
 * behind `after` in the order of the day, from the top when there is none.
 */
function nextOpenGame(order: readonly string[], played: ReadonlySet<string>, prefer?: string | null, after?: string | null): string | null {
  if (prefer && order.includes(prefer) && !played.has(prefer)) return prefer;
  const slugs = order.map(slug => ({ slug }));
  return (after && order.includes(after) ? nextDailyAfter(slugs, played, after)?.slug : order.find(slug => !played.has(slug))) ?? null;
}

/** The distance to the nearest player with more points, as it stands now, in the words of the card under a result. Never what a game will bring. */
function gapLine(table: DayTable, locale: Locale): string | null {
  const t = boardWords(locale);
  const at = table.players.findIndex(player => player.you);
  if (at < 0) return null;
  const own = table.players[at];
  if (own.rank === 1) return own.points > 0 && table.players.length > 1 ? t.lead : null;
  const ahead = table.players.slice(0, at).reverse().find(player => player.points > own.points);
  if (!ahead) return null;
  return gapAhead({ gain: ahead.points - own.points + 1, rank: ahead.rank, name: ahead.name, iso2: ahead.iso2 }, locale);
}

interface NextStepProps {
  locale: Locale;
  /** Today's table: the step is always about today, whichever day the page shows. */
  today: DayTable;
  order: readonly string[];
  played: ReadonlySet<string>;
  /** The game of the board on screen. */
  slug?: string | null;
  resetAt: number;
  serverNow: number;
  /** The block's own class; the leaderboard holds it at the bottom edge of a phone. */
  className?: string;
}

/** The way on from a leaderboard: the next game of today in its colour, with the one ink button of the page. */
export function NextStep({ locale, today, order, played, slug, resetAt, serverNow, className = "lbp-next" }: NextStepProps): ReactNode {
  const t = boardWords(locale);
  const next = nextOpenGame(order, played, slug, slug);
  const own = today.players.find(player => player.you);
  if (!next) {
    return <section className={className} aria-label={t.done}>
      <div className="lbp-done">
        <Clay object={own && own.rank <= 3 ? (["cl-20", "cl-21", "cl-22"] as const)[own.rank - 1] : "cl-20"} sizes="56px" loading="eager" />
        <p><b>{t.done}</b>{own ? <span className="num">{t.doneLine(ordinal(own.rank, locale), today.players.length)}</span> : null}</p>
        <Countdown resetAt={resetAt} serverNow={serverNow} label="New boards in" />
      </div>
    </section>;
  }
  const game = gamePresentation(next, locale);
  if (!game) return null;
  const frame = gameClayFrame(game.clay, game.done);
  const line = played.size ? gapLine(today, locale) ?? game.action : t.seat;
  return <section className={`${className} next-game`} aria-label={t.playGame(game.title)}>
    <GamePlayLink slug={next} href={gameHref(next)} prefetch ariaLabel={t.playGame(game.title)} className="next-game-card">
      <span className="next-game-body" data-game={next}>
        <Clay object={game.clay} state={frame.state} tone={frame.tone} sizes="56px" loading="eager" />
        <span className="next-game-copy">
          <small>{played.size ? t.next(played.size + 1, order.length) : t.first} · {playTime(game.seconds, locale)}</small>
          <b><GameName>{game.title}</GameName></b>
          <span className="num">{line}</span>
        </span>
        <span className="next-game-go" aria-hidden="true"><span>{t.play}</span><span>{t.playGame(game.title)}</span></span>
      </span>
    </GamePlayLink>
  </section>;
}
