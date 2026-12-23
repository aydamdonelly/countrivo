import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  ROUND_WEIGHTS,
  SLIDER_STEPS,
  STAGE_H,
  STAGE_W,
  areaForStep,
  factLine,
  formatArea,
  guessLine,
  proportions,
  stageLayout,
  type SizeUpRound,
} from "@/lib/game-logic/size-up/engine";
import type { SizeUpShape } from "@/lib/data/size-up";
import type { BoardProps } from "@/games/types";
import { isGameHelpOpen } from "@/features/play/keys";
import { Button } from "@/ui/button";
import { Flag } from "@/ui/flag";
import type { SizeUpAction, SizeUpState } from "./module";
import { useShapes } from "./shapes";
import "./size-up.css";

/** Few digits, so the style the server writes is the style the browser reads back at hydration. */
const fixed = (n: number, digits: number) => Number(n.toFixed(digits));

/** An outline standing on the ground line at `x`, `k` stage units per outline unit. */
function Outline({ shape, x, ground, k, className }: { shape: SizeUpShape; x: number; ground: number; k: number; className: string }) {
  return (
    <g className={className} style={{ transform: `translate(${fixed(x, 2)}px, ${fixed(ground, 2)}px) scale(${fixed(k, 5)})` }}>
      <path d={shape.d} transform={`translate(0 ${-shape.h / 2})`} fillRule="evenodd" vectorEffect="non-scaling-stroke" />
    </g>
  );
}

function Stage({ round, step, reveal }: { round: SizeUpRound; step: number; reveal: boolean }) {
  const { shape } = useShapes();
  const ref = shape(round.reference.iso3);
  const target = shape(round.target.iso3);
  const layout = stageLayout(round.reference, proportions(round.target));
  const guessArea = areaForStep(round.reference.area, round.guess ?? step);
  const truthK = target ? layout.scale * target.u : 0;
  const guessK = truthK * Math.sqrt(guessArea / round.target.area);
  return (
    <svg className="su-stage" viewBox={`0 0 ${STAGE_W} ${STAGE_H}`} role="img" aria-label={reveal ? `${round.target.name} beside ${round.reference.name}, your size and the true size` : `${round.target.name} beside ${round.reference.name}, at your size`}>
      <line className="su-ground" x1={0} x2={STAGE_W} y1={layout.ground} y2={layout.ground} />
      {ref ? <Outline shape={ref} x={layout.refX} ground={layout.ground} k={layout.scale * ref.u} className="su-ref" /> : null}
      {target ? (
        <>
          {reveal ? <Outline shape={target} x={layout.targetX} ground={layout.ground} k={guessK} className="su-ghost" /> : null}
          <Outline shape={target} x={layout.targetX} ground={layout.ground} k={reveal ? truthK : guessK} className="su-guess" />
          {reveal ? <Outline shape={target} x={layout.targetX} ground={layout.ground} k={truthK} className="su-truth" /> : null}
        </>
      ) : null}
    </svg>
  );
}

/**
 * Size Up: the reference and the target side by side on one ground line, one slider that sets
 * the target's size on a log scale, Lock in; then the true size dashed over yours, the points,
 * one fact and Next. The board renders entirely from `state` and the outlines the page sent, so
 * the first HTML is the first round.
 */
export function Board({ state, dispatch, busy }: BoardProps<SizeUpState, SizeUpAction>) {
  const { want } = useShapes();
  const round = state.rounds[Math.min(state.current, state.rounds.length - 1)];
  const [slider, setSlider] = useState({ round: state.current, step: round.start });
  const step = slider.round === state.current ? slider.step : round.start;
  const reveal = state.phase === "reveal";
  const roundIndex = state.current;
  const last = state.current + 1 >= state.rounds.length;
  const doubled = ROUND_WEIGHTS[state.current] > 1;
  const rangeRef = useRef<HTMLInputElement>(null);
  const outRef = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const hintId = useId();

  const isos = state.rounds.flatMap((r) => [r.reference.iso3, r.target.iso3]).join(",");
  useEffect(() => { want(isos.split(",")); }, [isos, want]);

  // Keep keyboard focus on the control of the moment once the player has used the board.
  useEffect(() => {
    if (!moved.current) return;
    if (reveal) outRef.current?.querySelector("button")?.focus({ preventScroll: true });
    else rangeRef.current?.focus({ preventScroll: true });
  }, [reveal, roundIndex]);

  const lockIn = () => {
    if (busy || reveal) return;
    moved.current = true;
    dispatch({ t: "lock", s: step });
  };
  const goOn = () => {
    if (busy || !reveal) return;
    moved.current = true;
    dispatch({ t: "next" });
  };

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (busy || isGameHelpOpen() || event.metaKey || event.ctrlKey || event.altKey || event.key !== "Enter" || event.repeat) return;
      const target = event.target;
      if (target instanceof HTMLButtonElement || target instanceof HTMLAnchorElement) return;
      if (target instanceof HTMLElement && (target.isContentEditable || /^(TEXTAREA|SELECT)$/.test(target.tagName))) return;
      if (target instanceof HTMLInputElement && target !== rangeRef.current) return;
      event.preventDefault();
      if (reveal) goOn();
      else lockIn();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (state.phase === "results") return null;
  const points = round.points ?? 0;
  // The name columns follow the outlines, but never so narrow that a name breaks inside a word.
  const share = Math.min(0.62, Math.max(0.38, stageLayout(round.reference, proportions(round.target)).refShare));

  const onRangeKey = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    // Page Up and Page Down move a quarter doubling; the arrows move one fine step.
    if (event.key === "PageUp" || event.key === "PageDown") {
      event.preventDefault();
      const delta = event.key === "PageUp" ? 10 : -10;
      setSlider({ round: state.current, step: Math.max(-SLIDER_STEPS, Math.min(SLIDER_STEPS, step + delta)) });
    }
  };

  return (
    <div className="su" data-phase={state.phase}>
      <div className="su-ask">
        <h2 className="su-title t-h2">How big is {round.target.called}?</h2>
        {doubled ? <span className="su-double t-meta" aria-label="This round counts double">×2</span> : null}
      </div>

      <div className="su-frame">
        <Stage round={round} step={step} reveal={reveal} />
        <div className="su-names" style={{ gridTemplateColumns: `${fixed(share, 3)}fr ${fixed(1 - share, 3)}fr` }}>
          <p className="su-name">
            <span className="su-name-line"><Flag iso2={round.reference.iso2} size="xs" alt="" eager /><b>{round.reference.name}</b></span>
            <span className="su-area t-meta num">{formatArea(round.reference.area)}</span>
          </p>
          <p className="su-name su-name-target">
            <span className="su-name-line"><Flag iso2={round.target.iso2} size="xs" alt="" eager /><b>{round.target.name}</b></span>
            <span className="su-area t-meta num">{reveal ? formatArea(round.target.area) : "?"}</span>
          </p>
        </div>
      </div>

      {reveal ? (
        <div className="su-out" ref={outRef}>
          <p className="su-points"><b className="t-score-l num">{points * ROUND_WEIGHTS[state.current]}</b><span className="t-body">of {100 * ROUND_WEIGHTS[state.current]}</span></p>
          <p className="su-fact t-body" role="status">{factLine(round)}</p>
          <p className="su-key t-meta"><i className="su-key-truth" aria-hidden="true" />true size<i className="su-key-ghost" aria-hidden="true" />your size</p>
          <Button block onClick={goOn} disabled={busy}>{last ? "See result" : "Next"}</Button>
        </div>
      ) : (
        <div className="su-controls">
          <p className="su-live t-body" id={hintId} aria-live="polite">{guessLine(round.reference, step)}</p>
          <div className="su-range">
            <span className="t-meta" aria-hidden="true">Smaller</span>
            <input
              ref={rangeRef}
              type="range"
              min={-SLIDER_STEPS}
              max={SLIDER_STEPS}
              step={1}
              value={step}
              aria-label={`Size of ${round.target.name}`}
              aria-valuetext={guessLine(round.reference, step)}
              aria-describedby={hintId}
              disabled={busy}
              onChange={(event) => { moved.current = true; setSlider({ round: state.current, step: Number(event.target.value) }); }}
              onKeyDown={onRangeKey}
            />
            <span className="t-meta" aria-hidden="true">Larger</span>
          </div>
          <Button block onClick={lockIn} disabled={busy}>Lock in</Button>
        </div>
      )}
    </div>
  );
}
