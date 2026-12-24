"use client";

/*
 * Pinpoint in the frame of every game. The server owns the five countries; the session hook sends a pin and
 * shows the sanitized view that comes back. This file measures nothing and never sees where a country is
 * before its pin is dropped.
 */
import { commitPinpointSession, startPinpointPractice } from "@/app/actions/geography-session";
import { PlayShell } from "@/features/play/shell/play-shell";
import { useGameSession, type SessionSpec } from "@/features/play/use-session";
import { useTelling } from "@/features/play/use-telling";
import { MapDefs } from "@/games/_shared/map-defs";
import type { HostProps } from "@/games/types";
import { useLocale, useText } from "@/i18n/context";
import { formatPlain } from "@/i18n/format";
import { localePath } from "@/i18n/locale";
import { gameHref } from "@/lib/game-href";
import type { PinpointView } from "@/lib/game-logic/pinpoint/engine";
import { Board } from "./board";
import type { PinpointAction } from "./module";
import { pinpointStory } from "./story";
import { PIN_TEXT, ROUNDS, pinMark } from "./text";

const SPEC: SessionSpec<PinpointView, PinpointAction> = {
  finished: view => view.phase === "finished",
  commit: commitPinpointSession,
  again: (_token, locale) => startPinpointPractice(locale),
  // The next country is only a name: it shows while the server confirms the step.
  preview: (view, action) => action.t === "next" ? view.nextView ?? null : null,
};

export function PinpointHost(p: HostProps) {
  const locale = useLocale(), t = useText(PIN_TEXT);
  if (!p.pinpointView) return <p className="t-body">{t.closed} <a href={localePath(locale, gameHref(p.slug, p.mode))}>{t.again}</a></p>;
  return <Session host={p} view={p.pinpointView} />;
}

function Session({ host, view: initial }: { host: HostProps; view: PinpointView }) {
  const locale = useLocale(), t = useText(PIN_TEXT);
  const session = useGameSession(host, initial, SPEC);
  const { view, confirmed, pending, generation } = session;
  const dropped = confirmed.results.length, marks = confirmed.results.map(r => pinMark(r.basePoints));
  const telling = useTelling({ id: confirmed.phase === "reveal" ? `${generation}:${dropped}` : null, live: session.fresh, mark: marks[dropped - 1] });
  // Until the verdict is out the bar still shows the round before.
  const points = telling.told ? confirmed.score : confirmed.score - (confirmed.results[dropped - 1]?.points ?? 0);
  return <>
    <MapDefs borders={confirmed.phase !== "placing"} />
    <PlayShell host={host} session={session} started={dropped > 0} telling={telling}
      rounds={{ total: ROUNDS, done: telling.told ? dropped : dropped - 1, doubled: [ROUNDS - 1], marks, label: t.round(Math.min(view.round + 1, ROUNDS)) }}
      score={{ value: formatPlain(points, locale), of: t.of, sort: points }}
      pendingLabel={pending === null ? undefined : pending.t === "drop" ? t.dropping : view === confirmed ? t.openingResult : t.opening}
      story={session.finished ? pinpointStory(confirmed, host, locale) : null}>
      <Board key={`${generation}:${view.round}`} view={view} busy={session.busy || session.closed} waiting={session.waiting || session.closed} act={session.act} />
    </PlayShell>
  </>;
}
