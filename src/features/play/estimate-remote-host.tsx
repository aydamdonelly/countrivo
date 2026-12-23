'use client';

/*
 * The one client host of the two estimation games (Flag Mixer, Size Up): the Pinpoint host
 * made generic. The server owns the board; this file sends a move, shows the sanitized view
 * that comes back and renders the result. It never computes a score, never sees a seed and
 * imports nothing from src/server, an engine or a data file: what it knows about a game
 * arrives through the `game` object (scripts/check-estimate-graph.ts holds it to that).
 *
 * One deliberate difference from the Pinpoint host: a failed reply that would move the board
 * backwards is not taken. Two failure replies of the session layer carry the first open view
 * at revision 0 (a closed day, a move that could not be stored); taking them would put an
 * unlocked round one on screen in the middle of a board.
 */
import { useEffect, useRef, useState, type ComponentType, type MouseEvent, type ReactNode } from 'react';
import { dailyProgress } from '@/features/play/daily-progress';
import { writeDone } from '@/features/play/persist';
import { ResultFeedback, ResultFollowup } from '@/features/play/result-followup';
import { SessionNotice } from '@/features/play/session-notice';
import type { EstimateResponse, EstimateViewBase } from '@/games/estimate-views';
import type { HostProps } from '@/games/types';
import { trackCompletedRun, trackPlay } from '@/lib/play-events';
import type { ServerGameRun } from '@/types/server';
import { Button } from '@/ui/button';
import { ChallengeResult } from '@/ui/challenge-result';
import { DailyHabit } from '@/ui/daily-habit';
import { Progress } from '@/ui/progress';
import { ResultPanel, runRank } from '@/ui/result-panel';

export interface EstimateBoardProps<V, A> {
  view: V;
  /** True while a commit is in flight and no preview covers it: controls rest. */
  busy: boolean;
  /** True while any commit is in flight: the lock button waits, the sliders do not. */
  commitBusy: boolean;
  act(action: A): void;
}

export interface EstimateGame<V extends EstimateViewBase & { nextView?: V }, A> {
  /** "Flag Mixer": the result region label, the ResultPanel game. */
  title: string;
  /** "of 600": the Progress extra. */
  extra: string;
  rounds: number;
  commit(input: { sessionToken: string; revision: number; action: A }): Promise<EstimateResponse<V>>;
  startPractice(): Promise<EstimateResponse<V>>;
  next: A;
  isNext(action: A): boolean;
  Board: ComponentType<EstimateBoardProps<V, A>>;
  /** The answers review inside the result: every round with the guess, the truth and the points. */
  Review: ComponentType<{ view: V }>;
  reviewSummary: string;
  outcome(total: number): string;
  share(view: V, dateKey: string, practice: boolean): string;
  /** Status lines: a lock in flight, a next that opens another round, the next that opens the result. */
  pending: { lock: string; next: string; result: string };
  failure: string;
}

const PRACTICE_RESET = 'Practice was updated. Here is a fresh board.';

export function EstimateRemoteHost<V extends EstimateViewBase & { nextView?: V }, A>(p: HostProps & { game: EstimateGame<V, A>; initialView: V | undefined }): ReactNode {
  const game = p.game;
  const [clockOrigin] = useState(() => ({ serverNow: p.serverNow, clientNow: Date.now() }));
  const [challenge, setChallenge] = useState(p.challenge);
  const [view, setView] = useState(p.initialView);
  const [token, setToken] = useState(p.sessionToken ?? '');
  const [revision, setRevision] = useState(p.sessionRevision ?? 0);
  const [run, setRun] = useState<ServerGameRun | null>(p.savedRun ?? null);
  const [name, setName] = useState(p.publishedName ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generation, setGeneration] = useState(0);
  /** The next round, shown while its confirmation is still out. */
  const [preview, setPreview] = useState<V | null>(null);
  const [failedAction, setFailedAction] = useState<A | null>(null);
  /** The practice reset line; it goes with the next move that is saved. */
  const [notice, setNotice] = useState<string | null>(null);
  /** A daily board that ended under the player (midnight in Berlin, or a new edition). */
  const [closed, setClosed] = useState(false);
  /** The action in flight, for the wording of the status line. */
  const [pendingAction, setPendingAction] = useState<A | null>(null);
  const lock = useRef(false), started = useRef(false);
  const resultRef = useRef<HTMLDivElement>(null), previousPhase = useRef(view?.phase);
  const closedRef = useRef<HTMLDivElement>(null);
  const stackRef = useRef<HTMLDivElement>(null), boardGeneration = useRef(generation);
  useEffect(() => {
    const before = previousPhase.current;
    previousPhase.current = view?.phase;
    if (before && before !== 'results' && view?.phase === 'results') {
      resultRef.current?.focus({ preventScroll: true });
      resultRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }, [view?.phase]);
  // A fresh board ("One more", or a practice that was reset under the player) replaces the one that held the focus:
  // the button that was pressed is gone, and the keyboard would start again at the top of the page. The first slider
  // of the new board takes it. No scrolling, and no ring for a mouse or a finger: the browser decides that.
  useEffect(() => {
    if (boardGeneration.current === generation) return;
    boardGeneration.current = generation;
    const first = stackRef.current?.querySelector('input[type="range"]');
    if (first instanceof HTMLInputElement) first.focus({ preventScroll: true });
  }, [generation]);
  // The way to today's board sits under the status row, below the first screen of a phone: bring it into view,
  // towards the middle, so the page ends on screen with its padding and the link does not sit on the bottom edge.
  // Focus stays where it is: a key still held from the move that met the closed day must not follow the link.
  useEffect(() => {
    if (closed) closedRef.current?.scrollIntoView({ block: 'center', behavior: 'instant' });
  }, [closed]);

  if (!view) return <p className="t-body">This board could not be opened. <a href={`/games/${p.slug}/play?mode=${p.mode}`}>Try again</a></p>;
  const finished = view.phase === 'results';

  async function commit(action: A) {
    if (lock.current || closed || !view) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    setFailedAction(null);
    setPendingAction(action);
    // The next round is already here, unlocked: show it while the server confirms the step.
    if (game.isNext(action) && view.nextView !== undefined) setPreview(view.nextView);
    try {
      const response = await game.commit({ sessionToken: token, revision, action });
      // A failure that carries the first board instead of the committed one leaves this board as it stands.
      const backwards = !response.success && !response.reset && response.revision < revision;
      if (!backwards) {
        setView(response.view);
        setToken(response.sessionToken);
        setRevision(response.revision);
      }
      if (response.closed) {
        setClosed(true);
        setError(response.error ?? game.failure);
      } else if (response.reset) {
        setGeneration((n) => n + 1);
        setRun(null);
        setName(null);
        setNotice(PRACTICE_RESET);
        started.current = false;
      } else if (response.success) {
        setNotice(null);
        if (!started.current) {
          trackPlay('play_start', p.slug, p.mode);
          started.current = true;
        }
        if (response.run) {
          setRun(response.run);
          setName(response.publishedName ?? null);
          if (p.mode === 'daily') writeDone(p.dateKey, p.edition, p.slug, response.run.scoreDisplay, Math.max(60, (p.resetAt - Date.now()) / 1000));
          trackCompletedRun(p.slug, p.mode, response.run.id);
        }
      } else {
        setError(response.error ?? game.failure);
        setFailedAction(action);
      }
    } catch {
      setError('Your move was not confirmed. Check your connection.');
      setFailedAction(action);
    } finally {
      setBusy(false);
      lock.current = false;
      // In every failure the preview goes, so the board returns to the committed reveal.
      setPreview(null);
      setPendingAction(null);
    }
  }

  async function newBoard() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    setFailedAction(null);
    try {
      const response = await game.startPractice();
      setView(response.view);
      setToken(response.sessionToken);
      setRevision(response.revision);
      setRun(null);
      setName(null);
      setError(null);
      setNotice(null);
      setClosed(false);
      setGeneration((n) => n + 1);
      setChallenge(undefined);
      started.current = false;
    } catch {
      setError('Could not open a new board. Try again.');
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }

  /** Today's board is another document: a fresh page, so nothing of the closed board's state survives. */
  function openToday(event: MouseEvent<HTMLElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    window.location.assign(`/games/${p.slug}/play`);
  }

  const shown = preview ?? view;
  const score = `${view.total} ${game.extra}`;
  const label = pendingAction === null ? 'Opening a new board…' : !game.isNext(pendingAction) ? game.pending.lock : preview ? game.pending.next : game.pending.result;
  return <div ref={stackRef} className="play-stack" data-phase={finished ? 'settled' : 'live'}>
    <ChallengeResult challenge={challenge} run={run} />
    {!finished ? <>
      <Progress done={view.history.length} total={game.rounds} label="score" value={String(view.total)} extra={game.extra}
        current={shown.phase === 'reveal' || shown.phase === 'results' ? null : shown.history.length} />
      {notice ? <p className="t-meta text-mute" role="status">{notice}</p> : null}
      <game.Board key={generation} view={shown} busy={(busy && !preview) || closed} commitBusy={busy || closed} act={(action) => void commit(action)} />
    </> : <div ref={resultRef} tabIndex={-1} role="region" aria-label={`${game.title} result`} className="est-result scroll-mt-4">
      <ResultPanel feedback={<ResultFeedback slug={p.slug} />} slug={p.slug} dateKey={p.mode === 'daily' ? p.dateKey : undefined}
        daily={p.mode === 'daily' ? { ...dailyProgress(p, p.slug, run?.scoreDisplay ?? String(view.total)), resetAt: p.resetAt, serverNow: clockOrigin.serverNow, clientStartedAt: clockOrigin.clientNow } : undefined}
        mode={p.mode} game={game.title} rank={runRank(run)}
        primaryAction={<ResultFollowup slug={p.slug} mode={p.mode} score={score} run={run} publishedName={name} onPublished={setRun} />}
        score={score} animateScore
        share={{ text: game.share(view, p.dateKey, p.mode === 'practice'), challengeUrl: run?.challengeUrl, onShare: () => trackPlay('share', p.slug, p.mode) }}
        outcome={game.outcome(view.total)}
        actions={p.mode === 'practice' ? <Button onClick={() => void newBoard()} disabled={busy} pending={busy} pendingLabel="Opening" block>One more</Button> : undefined}
        actionsFirst={p.mode === 'practice'}
        review={<details className="est-answers" open><summary>{game.reviewSummary}<span className="disclosure-count">{score}</span></summary><game.Review view={view} /></details>}>
        {p.mode === 'daily' ? <details className="result-week"><summary>Your week</summary><DailyHabit dateKey={p.dateKey} activity={p.activity} reminder={false} /></details> : null}
      </ResultPanel>
    </div>}
    <SessionNotice busy={busy} error={error} pendingLabel={label} onRetry={failedAction && !closed ? () => void commit(failedAction) : undefined} />
    {closed ? <div ref={closedRef}><Button variant="secondary" block href={`/games/${p.slug}/play`} onClick={openToday}>Open today’s board</Button></div> : null}
  </div>;
}
