"use client";

/*
 * The host of the two practice drills (Speed Flags, Capital Quiz). Their board is dealt and played in the
 * browser: the page hands over a seed and a sealed ticket, the finished log goes back and is replayed on the
 * server before it is saved (src/app/actions/anonymous-games.ts). That protocol is unchanged.
 *
 * Everything around the board is the frame of every game (shell/play-shell.tsx). A drill has no board of the
 * day and no place: it is measured against this device's own best, which stands in the board's column
 * together with the last runs, and "One more" is the main action after a run.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type RefObject } from "react";
import { beginPracticeRun, submitAnonymousRun } from "@/app/actions/anonymous-games";
import { juice } from "@/hooks/use-juice";
import { useCountryName, useLocale, useText } from "@/i18n/context";
import type { Locale, Localized } from "@/i18n/locale";
import { trackCompletedRun, trackPlay } from "@/lib/play-events";
import { EMPTY_DRILL, withDrillRun, type DrillRecord } from "@/types/drill";
import type { ServerGameRun } from "@/types/server";
import type { Action, GameModule, HostProps } from "@/games/types";
import { persistsByDefault } from "@/games/types";
import { DrillSide, type DrillWords } from "./drill-side";
import { juiceFor, planFor } from "./feedback";
import { boardOwnsKeys, isGameHelpOpen, useWindowKey } from "./keys";
import { replay } from "./replay";
import { PlayShell, type ShellSession } from "./shell/play-shell";
import type { LiveScore, ResultStory, RoundMark, Rounds } from "./shell/types";
import { useTelling } from "./use-telling";

export interface LocalBoardProps<S, A extends Action> {
  state: S;
  dispatch(action: A): void;
  /** True during a feedback window or a timed follow-up: the answers rest. */
  busy: boolean;
  /** This device's best in the set on the board, before this run; null before the first one. */
  best: number | null;
  /** Goes on the board's `PlayStage`, so the keyboard knows where the game is. */
  stage: RefObject<HTMLDivElement | null>;
}

export interface LocalStory {
  host: HostProps;
  locale: Locale;
  /** The best before this run; null when this was the first. */
  best: number | null;
  /** A country's name in the page's language. */
  name(iso3: string, fallback: string): string;
}

/** Everything the host knows about a drill. */
export interface LocalGame<S, A extends Action> {
  module: GameModule<S, A>;
  Board: ComponentType<LocalBoardProps<S, A>>;
  /** Which of the drill's sets is on the board (`europe`), `""` where there is one only. A best belongs to a set. */
  scope(state: S): string;
  /** The figure a best is made of. */
  points(state: S): number;
  /** Out of how many, where a run has a fixed size. */
  of(state: S): number | null;
  /** At least one move of this board is made. */
  started(state: S): boolean;
  rounds?(state: S, locale: Locale): Rounds;
  score(state: S, locale: Locale): LiveScore;
  /** The answer that is being shown, one name per reveal, and how it went. */
  reveal?(state: S): { id: string; mark: RoundMark } | null;
  /** How long a reveal takes until its verdict; a quiz of four answers tells faster than a map. */
  tellMs?: number;
  /** The clock of the game is the wall clock: every action goes to the server with its time. */
  timed?: boolean;
  /** The log a fresh board starts with, so "One more" stays in the set that was played. */
  carry?(state: S): string;
  story(state: S, context: LocalStory): ResultStory;
  side: Localized<DrillWords>;
}

interface BoardKey {
  seed: number;
  log: string;
  startedAt: string;
  ticket: string;
  generation: number;
}

const TEXT: Localized<{ noBoard: string; unsaved: string; saving: string }> = {
  en: { noBoard: "Could not open a new board. Try again.", unsaved: "This run is not saved yet. Check your connection.", saving: "Saving your run…" },
  de: { noBoard: "Ein neues Spiel ließ sich nicht öffnen. Versuch es noch einmal.", unsaved: "Dieses Ergebnis ist noch nicht gespeichert. Prüf deine Verbindung.", saving: "Dein Ergebnis wird gespeichert…" },
};

export function GameHost<S, A extends Action>({ game, host }: { game: LocalGame<S, A>; host: HostProps }) {
  const t = useText(TEXT);
  const [board, setBoard] = useState<BoardKey>({ seed: host.seed, log: host.log, startedAt: host.startedAt, ticket: host.runTicket ?? "", generation: 0 });
  const [record, setRecord] = useState<DrillRecord>(host.drill ?? EMPTY_DRILL);
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState(false);
  const lock = useRef(false);

  const again = useCallback((carry: string) => {
    if (lock.current) return;
    lock.current = true;
    setOpening(true); setFailed(false);
    beginPracticeRun(host.slug)
      .then(fresh => setBoard(old => ({ seed: fresh.seed, log: carry, startedAt: fresh.startedAt, ticket: fresh.ticket, generation: old.generation + 1 })))
      .catch(() => setFailed(true))
      .finally(() => { lock.current = false; setOpening(false); });
  }, [host.slug]);

  return <Session key={board.generation} game={game} host={host} board={board} record={record} opening={opening} openError={failed ? t.noBoard : null}
    onAgain={again} onRun={run => setRecord(old => withDrillRun(old, run))} />;
}

interface SessionProps<S, A extends Action> {
  game: LocalGame<S, A>;
  host: HostProps;
  board: BoardKey;
  record: DrillRecord;
  opening: boolean;
  openError: string | null;
  onAgain(carry: string): void;
  onRun(run: DrillRecord["runs"][number]): void;
}

function Session<S, A extends Action>({ game, host, board, record, opening, openError, onAgain, onRun }: SessionProps<S, A>) {
  const locale = useLocale();
  const t = useText(TEXT);
  const name = useCountryName();
  const { module } = game;
  const { slug, mode, dateKey } = host;
  const [initial] = useState(() => replay(module, board.seed, mode, dateKey, board.log));
  const [state, setState] = useState<S>(initial.state);
  /** The board before the last move: what the bar shows until a reveal has told its verdict. */
  const [before, setBefore] = useState<S>(initial.state);
  const stateRef = useRef<S>(initial.state);
  const actions = useRef<A[]>(initial.actions);
  const timed = useRef<A[]>([]);
  const over = useRef(false);
  const [moved, setMoved] = useState(false);
  const [run, setRun] = useState<ServerGameRun | null>(null);
  const [saving, setSaving] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  /** The best this run was played against, fixed when it ends. */
  const [bestAtEnd, setBestAtEnd] = useState<number | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const finished = module.done(state);
  const scope = game.scope(state);
  const best = record.best[scope] ?? null;

  const submit = useCallback(async () => {
    setSaving(true); setUnsaved(false);
    try {
      const reply = await submitAnonymousRun({ ticket: board.ticket, log: module.codec.enc(actions.current), timedActions: game.timed ? timed.current : undefined });
      if (reply.success && reply.run) { setRun(reply.run); trackCompletedRun(slug, mode, reply.run.id); }
      else setUnsaved(true);
    } catch { setUnsaved(true); }
    setSaving(false);
  }, [board.ticket, module, game.timed, slug, mode]);

  const apply = useCallback((action: A, forced: boolean) => {
    if (over.current) return;
    const prev = stateRef.current;
    if (!forced && !action.ui && action.t !== "tick") {
      const plan = planFor(module, prev);
      if (plan && plan.busy !== false) return;
    }
    const next = module.reduce(prev, action);
    const verdict = module.verdict(prev, next, action);
    // A game with a told reveal gets one tick under the finger and the haptic of its verdict from the telling.
    if (verdict) { if (game.reveal) juice.haptic("light"); else juiceFor(verdict); }
    if (next === prev) return;
    const real = !forced && !action.ui && action.t !== "tick";
    if (real) {
      setBefore(prev);
      if (!actions.current.length && !timed.current.length) trackPlay("play_start", slug, mode);
      setMoved(true);
    }
    stateRef.current = next;
    setState(next);
    if (game.timed) timed.current = [...timed.current, action];
    if (module.persist ? module.persist(action) : persistsByDefault(action)) actions.current = [...actions.current, action];
    if (module.done(next)) {
      over.current = true;
      const points = game.points(next), set = game.scope(next);
      setBestAtEnd(record.best[set] ?? null);
      onRun({ score: points, of: game.of(next), scope: set, day: dateKey });
      if (module.submits) void submit();
    }
  }, [module, game, slug, mode, dateKey, record.best, onRun, submit]);

  const dispatch = useCallback((action: A) => apply(action, false), [apply]);

  // The timed follow-up of the board as it stands: the short reveal of a sprint, the lock of a new flag.
  const plan = useMemo(() => (finished ? null : planFor(module, state)), [module, state, finished]);
  const busy = plan !== null && plan.busy !== false;
  useEffect(() => {
    if (!plan) return;
    const id = window.setTimeout(() => apply(plan.then, true), plan.ms);
    return () => window.clearTimeout(id);
  }, [plan, apply]);

  const reveal = finished ? null : game.reveal?.(state) ?? null;
  const telling = useTelling({ id: reveal ? `${board.generation}:${reveal.id}` : null, live: moved, mark: reveal?.mark, ms: game.tellMs });
  const shown = telling.told ? state : before;

  // The keys of the game belong to it only while the board is where the player is.
  useWindowKey(event => {
    if (finished || !module.keys || busy || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
    if (!boardOwnsKeys(stage.current) || isGameHelpOpen()) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
    // Enter and Space on a focused button already press it.
    if ((event.key === "Enter" || event.key === " ") && target instanceof HTMLElement && target.closest("button, a, summary")) return;
    const press = module.keys(stateRef.current, dispatch)[event.key];
    if (!press) return;
    event.preventDefault();
    if (telling.armed()) press();
    else telling.skip();
  });

  // "One more" deals a fresh board in place of the result: the eye goes back to its top.
  useEffect(() => {
    const frame = board.generation > 0 ? stage.current?.closest(".play") : null;
    if (frame && frame.getBoundingClientRect().top < 0) frame.scrollIntoView({ block: "start", behavior: "instant" });
  }, [board.generation]);

  const carry = game.carry?.(state) ?? "";
  const session: ShellSession = {
    run, name: null, named: () => undefined, finished, waiting: opening, closed: false, notice: null, challenge: undefined,
    error: openError ?? (finished && unsaved && !saving ? t.unsaved : null),
    retry: openError ? () => onAgain(carry) : finished && unsaved && !saving ? () => void submit() : undefined,
    generation: board.generation, fresh: moved, again: () => onAgain(carry),
  };

  return <PlayShell host={host} session={session} started={game.started(state)} telling={telling}
    rounds={game.rounds?.(shown, locale)} score={game.score(shown, locale)} pendingLabel={t.saving}
    story={finished ? game.story(state, { host, locale, best: bestAtEnd, name }) : null}
    side={<DrillSide slug={slug} record={record} scope={scope} words={game.side[locale]} today={dateKey} />}>
    <game.Board state={state} dispatch={dispatch} busy={busy} best={best} stage={stage} />
  </PlayShell>;
}
