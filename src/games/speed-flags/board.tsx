"use client";

import { useEffect, type CSSProperties } from "react";
import type { LocalBoardProps } from "@/features/play/game-host";
import { PlayDock, PlayStage } from "@/features/play/shell/stage";
import { useCountryName, useText } from "@/i18n/context";
import type { Localized } from "@/i18n/locale";
import type { SpeedFlagsState } from "@/lib/game-logic/speed-flags/engine";
import { Button } from "@/ui/button";
import { Clay } from "@/ui/clay";
import { CheckIcon } from "@/ui/icons/check";
import { CloseIcon } from "@/ui/icons/close";
import { HOT_SECONDS, PENALTY_LABEL, SPEED_SECONDS, TICK_MS, type SpeedAction } from "./module";
import "@/features/play/board.css";

/** How many flags ahead the board warms the image cache: a flag lives for under half a second. */
const PRELOAD_AHEAD = 3;

const flagSrc = (iso2: string): string => `/clay-flags/${iso2.toLowerCase()}.webp`;

interface Words {
  seconds: (count: number) => string;
  rule: string;
  best: (count: number) => string;
  start: string;
  which: string;
  flag: string;
  left: (count: number) => string;
}

const TEXT: Localized<Words> = {
  en: {
    seconds: count => `${count} seconds`, rule: "Two names per flag. A wrong answer costs 3 seconds.", best: count => `Your best: ${count}`,
    start: "Start", which: "Which country is this?", flag: "Flag to identify", left: count => `${count} seconds left`,
  },
  de: {
    seconds: count => `${count} Sekunden`, rule: "Zwei Namen pro Flagge. Ein Fehler kostet 3 Sekunden.", best: count => `Dein Bestwert: ${count}`,
    start: "Los", which: "Welches Land ist das?", flag: "Flagge zum Benennen", left: count => `Noch ${count} Sekunden`,
  },
};

/**
 * Speed Flags: thirty seconds on the wall clock, one flag, two names under the thumb. The board renders
 * entirely from `state`, so the hourglass and its Start button are in the first HTML. The short reveal and
 * the lock of a new flag are timed by the host; while either is open the names ignore input.
 */
export function Board({ state, dispatch, busy, best, stage }: LocalBoardProps<SpeedFlagsState, SpeedAction>) {
  const t = useText(TEXT);
  const name = useCountryName();
  const playing = state.phase === "playing";

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => dispatch({ t: "tick", now: Date.now(), ui: true }), TICK_MS);
    return () => window.clearInterval(id);
  }, [playing, dispatch]);

  // Warm the next few flags so a new one is painted the frame it is dealt.
  const { queue, currentIdx } = state;
  useEffect(() => {
    for (let ahead = 0; ahead <= PRELOAD_AHEAD; ahead += 1) {
      const next = queue[currentIdx + ahead];
      if (!next) break;
      new Image().src = flagSrc(next.country.iso2);
    }
  }, [queue, currentIdx]);

  if (state.phase === "results") return null;

  if (state.phase === "ready") {
    return <>
      <PlayStage ref={stage} className="sf" data-phase="ready">
        <div className="sf-ready">
          <Clay object="cl-08" state="full" className="sf-hourglass" sizes="128px" loading="eager" />
          <p className="sf-big num">{t.seconds(SPEED_SECONDS)}</p>
          <p className="sf-rule">{t.rule}</p>
          {best !== null ? <p className="sf-best num">{t.best(best)}</p> : null}
        </div>
      </PlayStage>
      <PlayDock><Button block className="sf-start" onClick={() => dispatch({ t: "start", now: Date.now() })}>{t.start}</Button></PlayDock>
    </>;
  }

  const question = queue[currentIdx];
  const reveal = state.reveal;
  return <>
    <PlayStage ref={stage} className="sf" data-phase="playing" data-hot={state.timeLeft <= HOT_SECONDS || undefined}>
      <p className="sf-clock" role="timer" aria-label={t.left(state.timeLeft)}>
        <span className="sf-bar" aria-hidden="true"><i style={{ "--left": state.timeLeft / SPEED_SECONDS } as CSSProperties} /></span>
        <b className="num" aria-hidden="true">{state.timeLeft} s</b>
        <em className="num" aria-hidden="true" data-on={state.penaltyUntil !== null || undefined}>{PENALTY_LABEL}</em>
      </p>
      <div className="sf-flag">
        {/* eslint-disable-next-line @next/next/no-img-element -- pre-rendered clay flag, painted the frame it is dealt */}
        <img key={question.country.iso3} src={flagSrc(question.country.iso2)} alt={t.flag} width={480} height={360} decoding="sync" loading="eager" />
      </div>
    </PlayStage>
    <PlayDock>
      <div className="sf-opts play-dock-row" role="group" aria-label={t.which} data-busy={busy || undefined}>
        {question.options.map((country, index) => {
          const shown = reveal && reveal.chosen === index ? (reveal.right ? "right" : "wrong") : "idle";
          return <button key={country.iso3} type="button" className="sf-opt" data-state={shown} onClick={() => dispatch({ t: "answer", i: index, now: Date.now() })}>
            <span className="lbl">{name(country.iso3, country.displayName)}</span>
            {shown === "right" ? <CheckIcon size={18} /> : shown === "wrong" ? <CloseIcon size={18} /> : <kbd aria-hidden="true">{index + 1}</kbd>}
          </button>;
        })}
      </div>
    </PlayDock>
  </>;
}
