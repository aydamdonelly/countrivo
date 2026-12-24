"use client";

/*
 * The frame of every game (23 December 2026, spec: "one table a day"). Wide screens show three columns: the
 * chain of nine, the game in its colour, today's board. A phone shows the game alone while it runs, and on a
 * result the four answers on one screen: what you did, how the others did, your row, the next game.
 *
 * A game hands over its rounds, its running score, its one button and, at the end, its story. Everything
 * else (chain, race, board, name, next game, share, keyboard and scroll at the end) happens here once.
 */
import { useEffect, useLayoutEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { dailyProgress } from "@/features/play/daily-progress";
import { useSwapGuard } from "@/features/play/press-guard";
import { DayDone, DayDoneMore } from "@/features/play/result/day-done";
import { NextGame } from "@/features/play/result/next-game";
import { ResultHero, ResultRest } from "@/features/play/result/result-screen";
import { SessionNotice } from "@/features/play/session-notice";
import type { GameSession } from "@/features/play/use-session";
import { TOLD, type Telling } from "@/features/play/use-telling";
import type { HostProps } from "@/games/types";
import { useLocale, useLocalePath, useText } from "@/i18n/context";
import type { Localized } from "@/i18n/locale";
import { ReminderAsk } from "@/features/reach/reminder-ask";
import { juice } from "@/hooks/use-juice";
import { withCompletedDay } from "@/lib/daily-activity";
import { gameHref } from "@/lib/game-href";
import { AppReviewPrompt } from "@/ui/app-review-prompt";
import { Button } from "@/ui/button";
import { ChallengeResult } from "@/ui/challenge-result";
import { boardDate } from "@/ui/result-format";
import { DayChain } from "./day-chain";
import { PlayBar } from "./play-bar";
import { RaceLine } from "./race-line";
import { FrameProvider, type FrameState } from "./stage";
import { TodayBoard } from "./today-board";
import type { LiveScore, ResultStory, Rounds } from "./types";
import "@/features/play/board.css";

const TEXT: Localized<{ again: string; opening: string; today: string; past: (day: string) => string }> = {
  en: { again: "One more", opening: "Opening", today: "Play today’s game", past: day => `The board of ${day}. It does not count for today.` },
  de: { again: "Noch einmal", opening: "Kommt", today: "Das Spiel von heute", past: day => `Das Spiel vom ${day}. Es zählt nicht für heute.` },
};

/** What the frame reads from a session, whatever the game's view and actions are. */
export type ShellSession = Pick<GameSession<unknown, unknown>, "run" | "name" | "named" | "finished" | "waiting" | "error" | "retry" | "notice" | "closed" | "generation" | "fresh" | "challenge" | "again">;

export interface PlayShellProps {
  host: HostProps;
  session: ShellSession;
  /** At least one move of this board is made. */
  started: boolean;
  rounds?: Rounds;
  score?: LiveScore;
  /** The line for a move that takes longer than a blink. */
  pendingLabel?: string;
  /** The reveal on screen. Until its verdict is out, `rounds` and `score` are those of the round before. */
  telling?: Telling;
  /** The game while it runs: its `Stage` and its `Dock`. */
  children: ReactNode;
  /** The game once it is over. */
  story: ResultStory | null;
  /** A practice drill has no board of the day: what stands in the board's column instead (the own best, the last runs). */
  side?: ReactNode;
  /**
   * What the game explains in its help sheet beyond the three steps: its bonuses, its scoring. False for a board
   * that borrows a game's colour and is not that game: the bar then shows no rules of that game.
   */
  help?: ReactNode;
}

export function PlayShell({ host, session, started, rounds, score, pendingLabel, telling = TOLD, children, story, side, help }: PlayShellProps) {
  const t = useText(TEXT), locale = useLocale();
  const path = useLocalePath();
  const { slug, mode, dailies } = host;
  const { run, name, finished, error, retry, waiting, notice, closed, fresh, challenge, generation } = session;
  const root = useRef<HTMLDivElement>(null), hero = useRef<HTMLDivElement>(null);
  const before = useRef({ finished, generation });
  // The result stands where the last button stood. A second tap that was on its way to that button is dropped, so
  // it does not open the next game before the player has seen the result of this one.
  const guard = useSwapGuard(), shown = useRef(finished);
  useLayoutEffect(() => {
    if (finished && !shown.current) guard.start();
    shown.current = finished;
  }, [finished, guard]);
  useEffect(() => {
    const last = before.current;
    before.current = { finished, generation };
    // The result takes the place of the board: keyboard, screen reader and eye go on from its first line.
    if (finished && !last.finished) {
      hero.current?.focus({ preventScroll: true });
      const top = hero.current?.getBoundingClientRect().top ?? 0;
      if (top < 0 || top > 140 || window.innerWidth < 1024) hero.current?.scrollIntoView({ block: "start", behavior: "instant" });
      // One strong tick when the final figure has counted up.
      window.setTimeout(() => juice.haptic("heavy"), 500);
    } else if (generation !== last.generation) {
      const top = root.current?.getBoundingClientRect().top ?? 0;
      if (top < 0) root.current?.scrollIntoView({ block: "start", behavior: "instant" });
    }
  }, [finished, generation]);

  const daily = mode === "daily", level = host.embedded ? 2 : 1;
  const day = run?.day ?? host.day;
  const scores: Record<string, string> = { ...host.dayScores, ...(daily && finished && run ? { [slug]: run.scoreDisplay } : {}) };
  const played = new Set(dailies.flatMap(ref => scores[ref.slug] || host.shotToday.includes(ref.slug) || daily && finished && ref.slug === slug ? [ref.slug] : []));
  const progress = dailyProgress({ ...host, shotToday: [...played] }, slug, daily ? run?.scoreDisplay : undefined, locale);
  const next = daily ? finished ? progress.next : undefined : dailies.find(ref => !played.has(ref.slug));
  const streak = host.activity ? played.size ? withCompletedDay(host.activity, host.dateKey).current : host.activity.current : 0;
  const dailyBoard = day?.board ? slug : null;
  // Before the first decided round there is no result: the row on the board holds a dash, not a 0.
  const live: LiveScore | null = daily && !finished ? started && score ? score : { value: "", sort: null } : null;
  const entry = daily && finished && run ? { run, name, onNamed: session.named } : null;
  const chain = <DayChain dailies={dailies} day={day} scores={scores} current={slug} finished={finished || !daily} next={next?.slug} resetAt={host.resetAt} serverNow={host.serverNow} home={host.embedded} intro={host.intro} />;

  /** Today's board is another document: a fresh page, so nothing of the closed one survives. */
  function openToday(event: MouseEvent<HTMLElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    window.location.assign(path(gameHref(slug)));
  }

  const dropStale = finished ? (event: MouseEvent<HTMLElement>) => { if (guard.stale(event)) { event.preventDefault(); event.stopPropagation(); } } : undefined;

  const frame: FrameState = {
    above: <><ChallengeResult challenge={challenge} run={run} />{notice ?? host.note ? <p className="play-notice" role="status">{notice ?? host.note}</p> : host.archived && !started ? <p className="play-notice">{t.past(boardDate(host.dateKey, locale))}</p> : null}</>,
    status: <SessionNotice busy={waiting} error={error} pendingLabel={pendingLabel} onRetry={closed ? undefined : retry} />,
    closed: closed ? <Button block href={gameHref(slug)} onClick={openToday}>{t.today}</Button> : null,
    telling,
  };

  return <div ref={root} className="play" data-game={slug} data-board={slug} data-mode={mode} data-phase={finished ? "done" : "live"} data-started={started || undefined} data-home={host.embedded || undefined} data-telling={!telling.told ? "run" : telling.live ? "done" : undefined}
    onMouseDownCapture={dropStale} onClickCapture={dropStale}>
    <aside className="play-chain">{chain}</aside>
    <section className="play-table">
      {finished && story ? <ResultHero host={host} story={story} run={run} day={day} fresh={fresh} closing={daily && !next} level={level} focus={hero} /> : <>
        <PlayBar slug={slug} title={host.displayTitle ?? host.title} mode={mode} rounds={rounds} score={score} level={level} help={help} />
        {daily ? <RaceLine day={day} score={score} started={started} board={<TodayBoard day={day} slug={dailyBoard} live={live} headingId="race-board-title" />} /> : null}
        <FrameProvider value={frame}>{children}</FrameProvider>
      </>}
      {finished ? <ChallengeResult challenge={challenge} run={run} /> : null}
    </section>
    <aside className="play-board">{side !== undefined ? side : <TodayBoard key={`${generation}-${finished}`} day={day} slug={dailyBoard} live={live} entry={entry} compact={finished} fresh={fresh && finished} />}{host.aside ? <div className="play-aside">{host.aside}</div> : null}</aside>
    {finished ? <div className="play-next" data-next={next?.slug}>
      {daily ? next ? <NextGame next={next} dailies={dailies} played={played} streak={streak} day={day} />
        : <DayDone dailies={dailies} streak={streak} day={day} share={progress.dayShare ?? story?.share ?? ""} resetAt={host.resetAt} serverNow={host.serverNow} source="result" />
        : next ? <NextGame next={next} dailies={dailies} played={played} streak={streak} day={day} quiet><Button block onClick={session.again} disabled={waiting} pending={waiting} pendingLabel={t.opening}>{t.again}</Button></NextGame>
          : <section className="next-game"><Button block onClick={session.again} disabled={waiting} pending={waiting} pendingLabel={t.opening}>{t.again}</Button></section>}
    </div> : null}
    {finished && story ? <section className="play-rest">
      {daily && !next ? <DayDoneMore day={day} /> : null}
      {daily ? <ReminderAsk done={played.size} dateKey={host.dateKey} /> : null}
      <ResultRest host={host} story={story} run={run} day={day} />
      {error ? <SessionNotice busy={false} error={error} onRetry={retry} /> : null}
      {daily ? <AppReviewPrompt dateKey={host.dateKey} done={played.size} /> : null}
    </section> : null}
  </div>;
}
