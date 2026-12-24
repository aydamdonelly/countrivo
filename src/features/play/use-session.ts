'use client';

/*
 * The one way a game talks to its board on the server. The server owns the board; a move goes out, the
 * sanitized view at the new revision comes back. Every daily uses this hook, so a lost connection, a
 * midnight in the middle of a board and a renewed practice behave the same in all of them.
 *
 * Two rules worth knowing. One move at a time: `act` does nothing while another one is out. And a failed
 * reply never moves the board backwards: three failure replies of the session layer carry the first open view
 * at revision 0 (a closed day, a move that could not be stored, a browser that lost its cookie), and taking
 * them would put an unplayed round one on screen in the middle of a board.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { noteDailyMove } from '@/features/play/day-moves';
import { writeDone } from '@/features/play/persist';
import type { HostProps } from '@/games/types';
import { useLocale, useText } from '@/i18n/context';
import type { Locale, Localized } from '@/i18n/locale';
import type { ChallengeTarget } from '@/lib/challenges';
import { trackCompletedRun, trackPlay } from '@/lib/play-events';
import { juice } from '@/hooks/use-juice';
import { useMidnight } from '@/hooks/use-midnight';
import type { ServerGameRun } from '@/types/server';

/** What every session action answers. Structurally the SessionResponse of game-sessions.ts, declared here so no client file imports from src/server. */
export interface SessionReply<V> {
  success: boolean;
  /** A practice board whose content changed was dealt again. */
  reset?: boolean;
  /** The daily of this ticket is over: midnight in Berlin, or a new edition. */
  closed?: boolean;
  /** This browser is not the one that began the board (its cookie is gone): only a new page helps. */
  lost?: boolean;
  view: V;
  sessionToken: string;
  revision: number;
  run?: ServerGameRun;
  publishedName?: string | null;
  error?: string;
}

/** A game's side of its session. Keep it outside the component, or in a memo: the hook reads it on every move. */
export interface SessionSpec<V, A> {
  finished(view: V): boolean;
  commit(input: { sessionToken: string; revision: number; action: A; locale: Locale }): Promise<SessionReply<V>>;
  /** Deals a fresh practice board. */
  again(sessionToken: string, locale: Locale): Promise<SessionReply<V>>;
  /** What to show while this move is still being confirmed: the next open round, never an answer. */
  preview?(view: V, action: A): V | null;
  /** Hears every confirmed move, with the view before it. */
  onConfirmed?(reply: SessionReply<V>, action: A, before: V): void;
}

export interface GameSession<V, A> {
  /** What is on screen: the confirmed board, or the next round while its confirmation is out. */
  view: V;
  /** The board as the server confirmed it. */
  confirmed: V;
  finished: boolean;
  run: ServerGameRun | null;
  name: string | null;
  /** Takes the run a name change answers with. */
  named(run: ServerGameRun, name: string | null): void;
  /** A move is out and nothing covers the wait: controls rest. */
  busy: boolean;
  /** Any move is out: the button that commits waits, a slider does not. */
  waiting: boolean;
  pending: A | null;
  error: string | null;
  retry?: () => void;
  /** A quiet line, such as a practice that was dealt again. */
  notice: string | null;
  closed: boolean;
  /** Counts the boards of this page; a key for everything that must start afresh with a new one. */
  generation: number;
  /** The last move of this board was made here and not before the page was loaded: motion may play. */
  fresh: boolean;
  challenge?: ChallengeTarget;
  act(action: A): void;
  again(): void;
}

const TEXT: Localized<{ failed: string; offline: string; noBoard: string; renewed: string; closed: string; over: string }> = {
  en: { failed: 'Your move could not be saved.', offline: 'Your move was not confirmed. Check your connection.', noBoard: 'Could not open a new board. Try again.',
    renewed: 'Practice was updated. Here is a fresh board.', closed: 'This board closed at midnight, Berlin time. Today’s is ready.', over: 'This board has closed. Today’s is ready.' },
  de: { failed: 'Dein Zug wurde nicht gespeichert.', offline: 'Dein Zug wurde nicht bestätigt. Prüf deine Verbindung.', noBoard: 'Ein neues Spiel ließ sich nicht öffnen. Versuch es noch einmal.',
    renewed: 'Die Übung wurde erneuert. Hier ist ein frisches Spiel.', closed: 'Dieses Spiel ging um Mitternacht zu Ende. Das von heute ist da.', over: 'Dieses Spiel ist vorbei. Das von heute ist da.' },
};

export function useGameSession<V, A>(p: HostProps, initial: V, spec: SessionSpec<V, A>): GameSession<V, A> {
  const locale = useLocale();
  const t = useText(TEXT);
  const [board, setBoard] = useState(() => ({ view: initial, token: p.sessionToken ?? '', revision: p.sessionRevision ?? 0 }));
  const [run, setRun] = useState<ServerGameRun | null>(p.savedRun ?? null);
  const [name, setName] = useState<string | null>(p.publishedName ?? null);
  const [challenge, setChallenge] = useState(p.challenge);
  const [waiting, setWaiting] = useState(false);
  const [pending, setPending] = useState<A | null>(null);
  const [preview, setPreview] = useState<V | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState<A | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refused, setRefused] = useState(false);
  const [lost, setLost] = useState(false);
  const [generation, setGeneration] = useState(0);
  const [fresh, setFresh] = useState(false);
  const lock = useRef(false), started = useRef(false);
  const latest = useRef(spec);
  useEffect(() => { latest.current = spec; });

  const { mode, slug, dateKey, edition, resetAt } = p;
  // Midnight closes a board that is not finished, also when nobody has touched it since: the server would refuse the
  // next move. A board that was not begun, and a finished one, make way for the new day when their player comes back.
  const finished = spec.finished(board.view);
  const midnight = useMidnight({ resetAt, serverNow: p.serverNow, off: mode !== 'daily', resting: finished || board.revision === 0 }) && !finished;
  // Refused before midnight: the owner has dealt the day again, and the old board is closed at any hour.
  const closed = refused || midnight;
  const act = useCallback(async (action: A) => {
    const game = latest.current;
    if (lock.current || closed) return;
    lock.current = true;
    // Every move answers under the finger at once; how it went is felt with the verdict (use-telling.ts).
    juice.haptic('light');
    setWaiting(true); setPending(action); setError(null); setFailed(null);
    setPreview(game.preview?.(board.view, action) ?? null);
    try {
      const reply = await game.commit({ sessionToken: board.token, revision: board.revision, action, locale });
      const backwards = !reply.success && !reply.reset && reply.revision < board.revision;
      if (!backwards) setBoard({ view: reply.view, token: reply.sessionToken, revision: reply.revision });
      if (reply.closed) { setRefused(true); }
      else if (reply.reset) {
        setGeneration(n => n + 1); setRun(null); setName(null); setChallenge(undefined); setNotice(t.renewed); setFresh(false);
        started.current = false;
      } else if (reply.success) {
        setNotice(null); setFresh(true);
        // A page the router remembers must not show this board as it was before this move (day-fresh.tsx).
        if (mode === 'daily') noteDailyMove(dateKey, slug, reply.revision);
        if (!started.current) { started.current = true; trackPlay('play_start', slug, mode); }
        game.onConfirmed?.(reply, action, board.view);
        if (reply.run) {
          setRun(reply.run); setName(reply.publishedName ?? null);
          if (mode === 'daily') writeDone(dateKey, edition, slug, reply.run.scoreDisplay, Math.max(60, (resetAt - Date.now()) / 1000));
          trackCompletedRun(slug, mode, reply.run.id);
        }
      } else { setError(reply.error ?? t.failed); setFailed(() => action); setLost(reply.lost === true); }
    } catch { setError(t.offline); setFailed(() => action); }
    finally { lock.current = false; setWaiting(false); setPending(null); setPreview(null); }
  }, [board, closed, locale, mode, slug, dateKey, edition, resetAt, t]);

  const again = useCallback(async () => {
    if (lock.current) return;
    lock.current = true;
    setWaiting(true); setError(null); setFailed(null);
    try {
      const reply = await latest.current.again(board.token, locale);
      setBoard({ view: reply.view, token: reply.sessionToken, revision: reply.revision });
      setRun(reply.run ?? null); setName(null); setNotice(null); setRefused(false); setChallenge(undefined); setFresh(false);
      setGeneration(n => n + 1);
      started.current = false;
    } catch { setError(t.noBoard); }
    finally { lock.current = false; setWaiting(false); }
  }, [board.token, locale, t]);

  // The answer to a name carries no all-time standing: the server does not read every result again for it, and a name changes none.
  const named = useCallback((next: ServerGameRun, nextName: string | null) => {
    setRun(previous => !next.crowd && previous?.crowd && previous.id === next.id ? { ...next, crowd: previous.crowd } : next);
    setName(nextName);
  }, []);
  return {
    view: preview ?? board.view, confirmed: board.view, finished, run, name, named,
    busy: waiting && preview === null, waiting, pending, error: closed && !finished ? midnight ? t.closed : t.over : error, retry: failed === null || closed ? undefined : lost ? () => location.reload() : () => void act(failed),
    notice, closed, generation, fresh, challenge, act: action => void act(action), again: () => void again(),
  };
}
