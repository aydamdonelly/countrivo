import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { getDailySummary, getRunDetail } from "@/app/actions/game-runs";
import { gamePresentation } from "@/content/table";
import { fullResult, isChosenName } from "@/features/play/shell/board-words";
import { RUN_DETAILS, isPlayable } from "@/games/registry";
import type { Locale } from "@/i18n/locale";
import { getTodayDateKey } from "@/lib/daily-seed";
import { isDailyGame } from "@/lib/game-href";
import { deviceHistory } from "@/server/you";
import { Clay, gameClayFrame } from "@/ui/clay";
import { GamePlayLink } from "@/ui/game-play-link";
import { ChevronRightIcon } from "@/ui/icons/chevron-right";
import { Link } from "@/ui/link";
import { boardDate, ordinal } from "@/ui/result-format";
import { PageMain } from "@/ui/page-main";
import { SiteFoot } from "@/ui/site-foot";
import { ReportName } from "./report-name";
import { sharedWords } from "./shared-words";
import "./shared-run.css";

export interface RunPageProps {
  slug: string;
  runId: string;
  locale?: Locale;
}

/**
 * One shared run, the first page a friend sees: who played which game on which day, how good that was among
 * everyone, and one button to play the same game. Today's moves of somebody else stay hidden, so the page
 * gives nothing away. Noindex; a run that does not belong to the game is not found.
 */
export async function RunPage({ slug, runId, locale = "en" }: RunPageProps): Promise<ReactNode> {
  const t = sharedWords(locale);
  const id = Number(runId);
  const run = Number.isSafeInteger(id) && isDailyGame(slug) ? await getRunDetail(id) : null;
  // Only daily runs have a page; the null guard keeps a row without a date from printing one.
  if (!run || run.gameSlug !== slug || !run.dailyDate) notFound();
  const game = gamePresentation(slug, locale);
  if (!game) notFound();

  const today = getTodayDateKey(), day = String(run.dailyDate).slice(0, 10), live = day === today;
  const [summary, history] = await Promise.all([getDailySummary(slug, day), run.isOwn ? null : deviceHistory()]);
  const mine = history?.runs.find(one => one.slug === slug && one.dateKey === day) ?? null;
  const name = run.isOwn ? t.you : isChosenName(run.displayName) ? run.displayName : t.guest;
  const frame = gameClayFrame(game.clay, game.done);
  const players = summary.playerCount;
  const Detail = isPlayable(slug) ? RUN_DETAILS[slug] : null;
  const playHref = live ? `/games/${slug}` : `/games/${slug}/play?date=${day}`;
  const boardHref = `/games/${slug}/leaderboard${live ? "" : `?date=${day}`}`;
  const outcome = mine ? mine.sort > run.scoreSortValue ? t.won : mine.sort === run.scoreSortValue ? t.tied : t.lost : null;

  return <><PageMain><article className="shr" data-game={slug}>
    <div className="shr-card">
      <header className="shr-band">
        <Clay object={game.clay} state={frame.state} tone={frame.tone} sizes="44px" loading="eager" />
        <p><b>{game.title}</b><span>{live ? `${boardDate(day, locale)} · ${t.today}` : boardDate(day, locale)}</span></p>
        {!run.isOwn ? <ReportName runId={run.runId} name={name} /> : null}
      </header>
      <div className="shr-body">
        <h1>{run.isOwn ? t.yours(game.title) : t.theirs(name, game.title)}</h1>
        <p className="shr-score num">{fullResult(slug, run.scoreDisplay, locale)}</p>
        <p className="shr-place num">{run.rankDaily && players > 1 ? t.placed(ordinal(run.rankDaily, locale), players) : players ? t.field(players) : null}</p>
        {mine ? <div className="shr-compare" aria-label={t.compare}>
          <p><small>{t.yourResult}</small><b className="num">{fullResult(slug, mine.display, locale)}</b></p>
          <p><small>{t.theirResult(name)}</small><b className="num">{fullResult(slug, run.scoreDisplay, locale)}</b></p>
          <strong>{outcome}</strong>
        </div> : null}
        {run.isOwn || mine
          ? <Link className="btn btn-primary shr-go" href={boardHref}>{t.board}</Link>
          : <GamePlayLink slug={slug} href={playHref} className="btn btn-primary shr-go" pendingLabel={t.opening}>{live ? t.beat : t.playSame}</GamePlayLink>}
        <p className="shr-note">{live ? t.sameToday : t.samePast}</p>
      </div>
    </div>
    <section className="shr-detail" aria-label={t.how(name)}>
      {Detail && run.resultJson ? <><h2>{run.isOwn ? t.yours(game.title) : t.how(name)}</h2><Detail run={run} locale={locale} /></>
        : <p className="shr-hidden">{mine ? t.hiddenPlayed : t.hidden}</p>}
    </section>
    <nav className="shr-more">
      {run.isOwn || mine ? null : <Link href={boardHref}>{t.board}<ChevronRightIcon size={16} /></Link>}
      <Link href={`/games/${slug}`}>{t.about(game.title)}<ChevronRightIcon size={16} /></Link>
    </nav>
  </article></PageMain><SiteFoot /></>;
}
