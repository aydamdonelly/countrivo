import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { gamePresentation } from "@/content/table";
import { beatQuestion, fullResult } from "@/features/play/shell/board-words";
import type { Locale } from "@/i18n/locale";
import { compareChallenge } from "@/lib/challenges";
import { deviceDailyRows } from "@/server/anonymous-runs";
import { openChallenge } from "@/server/challenges";
import { Clay, gameClayFrame } from "@/ui/clay";
import { GamePlayLink } from "@/ui/game-play-link";
import { ChevronRightIcon } from "@/ui/icons/chevron-right";
import { Link } from "@/ui/link";
import { boardDate } from "@/ui/result-format";
import { PageMain } from "@/ui/page-main";
import { SiteFoot } from "@/ui/site-foot";
import { sharedWords } from "./shared-words";
import "./shared-run.css";

/**
 * A challenge: a score somebody sent, and the same game to beat it on. The link carries the score and the
 * board, never a name, a move or an answer. Once this device has played that board the page shows both results.
 */
export async function ChallengePage({ token, locale }: { token: string; locale: Locale }): Promise<ReactNode> {
  const t = sharedWords(locale);
  const board = await openChallenge(token);
  if (!board) notFound();
  const { challenge } = board;
  const game = gamePresentation(challenge.slug, locale);
  if (!game) notFound();
  const rows = board.available && !board.past ? await deviceDailyRows(challenge.dateKey, challenge.edition).catch(() => []) : [];
  const own = rows.find(row => row.game_slug === challenge.slug && row.score_display !== null && row.score_sort_value !== null);
  const outcome = own ? compareChallenge(challenge, { scoreSortValue: Number(own.score_sort_value) }) : null;
  const frame = gameClayFrame(game.clay, game.done);
  const score = fullResult(challenge.slug, challenge.scoreDisplay, locale);

  return <><PageMain><article className="shr" data-game={game.slug} data-share-game={game.slug}>
    <div className="shr-card">
      <header className="shr-band">
        <Clay object={game.clay} state={frame.state} tone={frame.tone} sizes="44px" loading="eager" />
        <p><b>{game.title}</b><span>{board.past ? boardDate(challenge.dateKey, locale) : `${boardDate(challenge.dateKey, locale)} · ${t.today}`}</span></p>
      </header>
      <div className="shr-body">
        <p className="shr-kicker">{t.challengeKicker}</p>
        <h1>{beatQuestion(challenge.slug, challenge.scoreDisplay, locale)}</h1>
        {own ? <div className="shr-compare" aria-label={t.compare}>
          <p><small>{t.yourResult}</small><b className="num">{fullResult(challenge.slug, own.score_display ?? "", locale)}</b></p>
          <p><small>{t.challenger}</small><b className="num">{score}</b></p>
          <strong>{outcome === "won" ? t.won : outcome === "tied" ? t.tied : t.lost}</strong>
        </div> : <p className="shr-line">{board.href ? t.challengeLine(game.title) : t.gone}</p>}
        {board.href
          ? <GamePlayLink slug={game.slug} href={board.href} className="btn btn-primary shr-go" pendingLabel={t.opening}>{own ? t.seeResult : board.past ? t.playSame : t.beat}</GamePlayLink>
          : <GamePlayLink slug={game.slug} href={`/games/${game.slug}`} className="btn btn-primary shr-go" pendingLabel={t.opening}>{t.playToday}</GamePlayLink>}
        <p className="shr-note">{board.past ? t.samePast : t.sameToday}</p>
      </div>
    </div>
    <nav className="shr-more"><Link href={`/games/${game.slug}`}>{t.about(game.title)}<ChevronRightIcon size={16} /></Link></nav>
  </article></PageMain><SiteFoot /></>;
}
