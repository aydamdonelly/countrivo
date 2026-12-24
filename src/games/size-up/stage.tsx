import type { ReactNode } from "react";
import type { Locale } from "@/i18n/locale";
import { STAGE_H, STAGE_W, areaForStep, stageLayout, truthStep, unitKm, type SizeUpOutline } from "@/lib/game-logic/size-up/rules";
import { SIZE_WORDS, guessAreaText } from "@/lib/game-logic/size-up/words";
import { cn } from "@/lib/utils";
import { guessLook } from "./format";

/*
 * The Size Up stage: the reference and the second country standing on one ground line, drawn
 * from normalised outlines at one scale. No directive and no hook, so the board (a client
 * component through its host) and the form without JavaScript (a server component) both render
 * it, and the first HTML holds the drawing.
 *
 * It imports the data-free rules only. While sizing it knows the reference's area, the two
 * outlines and a slider position; the true area arrives with the lock and is drawn only then.
 */

interface StageProps {
  reference: { area: number; outline: SizeUpOutline };
  target: { outline: SizeUpOutline };
  /** The slider position while sizing; the locked step in a reveal. */
  step: number;
  /** null while sizing. */
  truthArea: number | null;
  /** In a reveal: false draws the first frame (the sizing layout, the solid shape still at the guess), true the final one. Ignored while sizing. */
  settled: boolean;
  /** The points of the lock, in a reveal: from 90 on the guess lies on the true outline and is drawn as a trace alone (format.ts, guessLook). */
  points?: number;
  label: string;
}

/** Few digits, so the style the server writes is the style the browser reads back at hydration. */
const fixed = (n: number, digits: number) => Number(n.toFixed(digits));

interface OutlineProps {
  shape: SizeUpOutline;
  x: number;
  ground: number;
  /** Stage units per outline unit. */
  k: number;
  className: string;
  /** The trace of the guess is drawn twice: paper under ember, so its line and its pale tone read on the page and on the solid shape alike. */
  twice?: boolean;
}

/** An outline standing on the ground line at `x`. Every transform goes through `fixed`. */
function Outline({ shape, x, ground, k, className, twice }: OutlineProps) {
  const lift = `translate(0 ${-shape.h / 2})`;
  return (
    <g className={className} aria-hidden="true" style={{ transform: `translate(${fixed(x, 2)}px, ${fixed(ground, 2)}px) scale(${fixed(k, 5)})` }}>
      {twice ? <path className="su-ghost-base" d={shape.d} transform={lift} fillRule="evenodd" vectorEffect="non-scaling-stroke" /> : null}
      <path d={shape.d} transform={lift} fillRule="evenodd" vectorEffect="non-scaling-stroke" />
    </g>
  );
}

export function Stage({ reference, target, step, truthArea, settled, points = 0, label }: StageProps): ReactNode {
  const reveal = truthArea !== null;
  const final = reveal && settled;
  // While sizing the stage follows the slider; the settled reveal holds the guess and the truth.
  const truth = final ? truthStep(reference.area, truthArea) : step;
  const layout = stageLayout(reference.area, reference.outline, target.outline, Math.min(step, truth), Math.max(step, truth));
  const guessK = layout.scale * unitKm(areaForStep(reference.area, step));
  const solidK = final ? layout.scale * unitKm(truthArea) : guessK;
  const guessArea = areaForStep(reference.area, step);
  const look = reveal ? guessLook(guessArea, truthArea, points) : undefined;
  // Under the true size the guess lies inside the solid shape: a pale copy below that shape would show only in the straits of an archipelago, as noise.
  const over = reveal && guessArea >= truthArea;
  return (
    <svg className="su-stage" viewBox={`0 0 ${STAGE_W} ${STAGE_H}`} preserveAspectRatio="xMidYMax meet" role="img" aria-label={label} data-guess={look}>
      <line className="su-ground" x1={0} x2={STAGE_W} y1={layout.ground} y2={layout.ground} />
      <Outline key="ref" shape={reference.outline} x={layout.refX} ground={layout.ground} k={layout.scale * unitKm(reference.area)} className="su-ref" />
      {/* The guess stays behind. Too big, it is a pale shape under the solid one, which shows by how much. */}
      {over ? <Outline key="wash" shape={target.outline} x={layout.targetX} ground={layout.ground} k={guessK} className="su-ghost su-ghost-wash" /> : null}
      {/* The solid shape is one element before and after the lock: only its transform changes, which is what lets it travel from the guess to the true size. */}
      <Outline key="guess" shape={target.outline} x={layout.targetX} ground={layout.ground} k={solidK} className="su-guess" />
      {/* And above both a trace of it: dashes, or the whole pale shape where the guess was too small and lies inside the solid one (size-up.css). */}
      {reveal ? <Outline key="ghost" shape={target.outline} x={layout.targetX} ground={layout.ground} k={guessK} className="su-ghost su-ghost-trace" twice /> : null}
    </svg>
  );
}

/**
 * The key under a reveal: what the two marks on the stage are, the guess marked as the stage draws it. It is also the
 * one place that says how big the guess was, in km²: while the slider moves no area is written, the eye decides.
 */
export function StageKey({ guessArea, truthArea, points, locale }: { guessArea: number; truthArea: number; points: number; locale: Locale }): ReactNode {
  const look = guessLook(guessArea, truthArea, points), t = SIZE_WORDS[locale];
  return (
    <p className="su-key t-meta">
      <span className="su-key-item"><i className="su-key-truth" aria-hidden="true" />{t.trueSize}</span>
      <span className="su-key-item"><i className={cn("su-key-ghost", look !== "near" && "su-key-pale", look === "over" && "su-key-over")} aria-hidden="true" />{t.guess} <span className="num">{guessAreaText(guessArea, locale)}</span></span>
    </p>
  );
}
