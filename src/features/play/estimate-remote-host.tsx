'use client';

/*
 * The one client host of the two estimation games (Flag Mixer, Size Up). The server owns the board; the
 * session hook sends a move and shows the sanitized view that comes back, the frame shows everything around
 * it. This file computes no score, never sees a seed and imports nothing from src/server, an engine or a data
 * file: what it knows about a game arrives through the `game` object (scripts/check-estimate-graph.ts holds it
 * to that).
 */
import { useMemo, type ComponentType, type ReactNode } from 'react';
import { PlayShell } from '@/features/play/shell/play-shell';
import type { ResultStory, RoundMark } from '@/features/play/shell/types';
import { useGameSession, type SessionSpec } from '@/features/play/use-session';
import { useTelling } from '@/features/play/use-telling';
import type { EstimateResponse, EstimateViewBase } from '@/games/estimate-views';
import type { HostProps } from '@/games/types';
import { useLocale } from '@/i18n/context';
import { localePath, type Locale, type Localized } from '@/i18n/locale';
import { gameHref } from '@/lib/game-href';

export interface EstimateBoardProps<V, A> {
  view: V;
  /** True while a commit is in flight and no preview covers it: controls rest. */
  busy: boolean;
  /** True while any commit is in flight: the lock button waits, the sliders do not. */
  commitBusy: boolean;
  act(action: A): void;
}

interface EstimateWords {
  /** The row of round marks for a screen reader: `Pair 3 of 5`. */
  round(index: number, total: number): string;
  /** Status lines: a lock in flight, a next that opens another round, the next that opens the result. */
  lock: string;
  next: string;
  result: string;
}

export interface EstimateGame<V extends EstimateViewBase & { nextView?: V }, A> {
  rounds: number;
  /** The rounds that count double, by index. */
  doubled: readonly number[];
  max: number;
  commit(input: { sessionToken: string; revision: number; action: A; locale: Locale }): Promise<EstimateResponse<V>>;
  startPractice(locale: Locale): Promise<EstimateResponse<V>>;
  isNext(action: A): boolean;
  /** How every locked round went, in order. */
  marks(view: V): readonly RoundMark[];
  Board: ComponentType<EstimateBoardProps<V, A>>;
  story(view: V, host: HostProps, locale: Locale): ResultStory;
  words: Localized<EstimateWords>;
}

const TEXT: Localized<{ closed: string; again: string; of: (max: number) => string }> = {
  en: { closed: 'This board could not be opened.', again: 'Try again', of: max => `of ${max}` },
  de: { closed: 'Dieses Spiel ließ sich nicht öffnen.', again: 'Noch einmal versuchen', of: max => `von ${max}` },
};

interface EstimateHostProps<V extends EstimateViewBase & { nextView?: V }, A> {
  host: HostProps;
  game: EstimateGame<V, A>;
  view: V | undefined;
}

export function EstimateRemoteHost<V extends EstimateViewBase & { nextView?: V }, A>({ host, game, view }: EstimateHostProps<V, A>): ReactNode {
  const locale = useLocale();
  const t = TEXT[locale];
  if (!view) return <p className="t-body">{t.closed} <a href={localePath(locale, gameHref(host.slug, host.mode))}>{t.again}</a></p>;
  return <Session host={host} game={game} view={view} />;
}

function Session<V extends EstimateViewBase & { nextView?: V }, A>({ host, game, view: initial }: EstimateHostProps<V, A> & { view: V }): ReactNode {
  const locale = useLocale();
  const words = game.words[locale];
  const spec = useMemo((): SessionSpec<V, A> => ({
    finished: view => view.phase === 'results',
    commit: game.commit,
    again: (_token, language) => game.startPractice(language),
    // The next round is already here, unlocked: it shows while the server confirms the step.
    preview: (view, action) => game.isNext(action) ? view.nextView ?? null : null,
  }), [game]);
  const session = useGameSession(host, initial, spec);
  const { view, confirmed, pending } = session;
  const locked = confirmed.history.length, marks = game.marks(confirmed);
  const telling = useTelling({ id: confirmed.phase === 'reveal' ? `${session.generation}:${locked}` : null, live: session.fresh, mark: marks[locked - 1] });
  const open = view.phase === 'reveal' || view.phase === 'results' ? locked - 1 : view.history.length;
  // Until the verdict is out the bar and the board still show the round before.
  const points = telling.told ? confirmed.total : confirmed.total - confirmed.history[locked - 1].points * (game.doubled.includes(locked - 1) ? 2 : 1);
  return <PlayShell host={host} session={session} started={locked > 0} telling={telling}
    rounds={{ total: game.rounds, done: telling.told ? locked : locked - 1, doubled: game.doubled, marks, label: words.round(Math.min(open + 1, game.rounds), game.rounds) }}
    score={{ value: String(points), of: TEXT[locale].of(game.max), sort: points }}
    pendingLabel={pending === null ? undefined : !game.isNext(pending) ? words.lock : view === confirmed ? words.result : words.next}
    story={session.finished ? game.story(confirmed, host, locale) : null}>
    <game.Board key={session.generation} view={view} busy={session.busy || session.closed} commitBusy={session.waiting || session.closed} act={session.act} />
  </PlayShell>;
}
