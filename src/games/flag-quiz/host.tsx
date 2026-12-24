"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { PlayShell } from "@/features/play/shell/play-shell";
import { useQuickSession } from "@/features/play/use-quick-session";
import type { SessionReply } from "@/features/play/use-session";
import { useTelling } from "@/features/play/use-telling";
import { isFlagSprint, type FlagQuickView, type FlagSprintView, type QuickAction, type QuickView } from "@/games/quick-views";
import type { HostProps } from "@/games/types";
import { useLocale } from "@/i18n/context";
import { localePath } from "@/i18n/locale";
import { clayFlagSrc } from "@/lib/flag-assets";
import { gameHref } from "@/lib/game-href";
import { GameHelpTopic } from "@/ui/game-help";
import { Board } from "./board";
import { Board as QuizBoard } from "./legacy-board";
import { flagQuizStory, flagSprintStory } from "./story";
import { flagWords } from "./words";

/** The cookie a browser keeps once it has finished a sprint; src/server/quick-sessions.ts reads it for the ready screen. */
const SEEN_COOKIE = "cv_flag_sprint_seen";
/** The ten-flag quiz tells a pick fast: the right name is all there is to tell. */
const QUIZ_TOLD_MS = 300;
const DOUBLED = [7, 8, 9] as const;

export function FlagQuizHost(p: HostProps): ReactNode {
  const locale = useLocale(), t = flagWords(locale);
  const view = p.quickView;
  if (!view || view.kind !== "flag-quiz" || !p.sessionToken) return <p className="t-body">{t.closed} <a href={localePath(locale, gameHref(p.slug, p.mode))}>{t.again}</a></p>;
  return isFlagSprint(view) ? <Sprint host={p} initial={view} /> : <Quiz host={p} initial={view} />;
}

function median(values: readonly number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b), mid = sorted.length >> 1;
  return Math.round(sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2);
}

function Sprint({ host, initial }: { host: HostProps; initial: FlagSprintView }) {
  const locale = useLocale(), t = flagWords(locale);
  // How long each answer of this run took to come back. The score is the server's and does not read it: it is
  // the number that says what a slow connection cost, kept in the page for whoever measures it.
  const sentAt = useRef(0);
  const [trips, setTrips] = useState<readonly number[]>([]);
  const onConfirmed = useCallback((reply: SessionReply<QuickView>, action: QuickAction) => {
    if (action.t === "answer" && sentAt.current) setTrips(list => [...list, performance.now() - sentAt.current]);
    if (action.t === "start") setTrips([]);
    if (isFlagSprint(reply.view) && reply.view.stage === "finished") document.cookie = `${SEEN_COOKIE}=1; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
  }, []);
  const session = useQuickSession(host, initial, { onConfirmed });
  const view = isFlagSprint(session.view) ? session.view : initial;
  const { act: send, pending } = session;
  const act = useCallback((action: QuickAction) => { if (action.t === "answer") sentAt.current = performance.now(); send(action); }, [send]);
  const roundTrip = median(trips);
  return <PlayShell host={host} session={session} started={view.stage !== "ready"}
    score={{ value: String(view.correct), of: t.unit(view.correct), sort: view.correct }}
    pendingLabel={pending?.t === "start" ? t.starting : pending?.t === "finish" ? t.result : ""}
    story={session.finished ? flagSprintStory(view, host, locale, session.run?.day ?? host.day, roundTrip) : null}>
    <Board key={session.generation} view={view} busy={session.waiting || session.closed} pendingChoice={pending?.t === "answer" ? pending.i : null} roundTrip={roundTrip} act={act} />
  </PlayShell>;
}

function quiz(view: QuickView, fallback: FlagQuickView): FlagQuickView {
  return view.kind === "flag-quiz" && !isFlagSprint(view) ? view : fallback;
}

function Quiz({ host, initial }: { host: HostProps; initial: FlagQuickView }) {
  const locale = useLocale(), t = flagWords(locale);
  const session = useQuickSession(host, initial);
  const view = quiz(session.view, initial), confirmed = quiz(session.confirmed, initial);
  const answered = confirmed.rows.length + (confirmed.phase === "reveal" ? 1 : 0);
  const right = confirmed.phase === "reveal" && confirmed.picked === confirmed.correctIndex;
  const telling = useTelling({ id: confirmed.phase === "reveal" ? `${session.generation}:${confirmed.round}` : null, live: session.fresh, mark: right ? "good" : "miss", ms: QUIZ_TOLD_MS });
  // The pick on screen is counted by the server with the Next that follows it; the bar counts it with its verdict.
  const marks = [...confirmed.rows.map(row => row.correct ? "good" as const : "miss" as const), ...(confirmed.phase === "reveal" ? [right ? "good" as const : "miss" as const] : [])];
  const shown = telling.told ? answered : answered - 1;
  const points = confirmed.points + (confirmed.phase === "reveal" && right && telling.told ? confirmed.doubled ? 2 : 1 : 0);
  // The next flag is fetched while its predecessor is still being read.
  const nextFlag = confirmed.phase === "reveal" && confirmed.nextView?.kind === "flag-quiz" && !isFlagSprint(confirmed.nextView) ? confirmed.nextView.flagSrc : null;
  useEffect(() => {
    if (!nextFlag) return;
    const image = new Image();
    image.src = clayFlagSrc(nextFlag);
  }, [nextFlag]);
  const pending = session.pending;
  // Ten flags with a Next between them: the steps of the sprint would explain another game.
  return <GameHelpTopic value="flag-ten"><PlayShell host={host} session={session} started={answered > 0} telling={telling}
    rounds={{ total: confirmed.total, done: shown, doubled: DOUBLED, marks, label: t.round(Math.min(view.round + 1, view.total), view.total) }}
    score={{ value: String(points), of: t.of(confirmed.max), sort: points }}
    pendingLabel={pending === null ? undefined : pending.t !== "next" ? t.checking : view === confirmed ? t.result : t.opening}
    story={session.finished ? flagQuizStory(confirmed, host, locale) : null}>
    <QuizBoard key={session.generation} view={view} busy={session.waiting || session.closed} pendingChoice={pending?.t === "answer" ? pending.i : null} act={session.act} />
  </PlayShell></GameHelpTopic>;
}
