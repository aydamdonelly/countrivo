import type { ReactNode } from "react";
import { STAGE_H, STAGE_W, areaForStep, stageLayout, truthStep, unitKm, type SizeUpOutline } from "@/lib/game-logic/size-up/rules";

/*
 * The Size Up stage: the reference and the second country standing on one ground line, drawn
 * from normalised outlines at one scale. No directive and no hook, so the board (a client
 * component through its host) and the form without JavaScript (a server component) both render
 * it, and the first HTML holds the drawing.
 *
 * It imports the data-free rules only. While sizing it knows the reference's area, the two
 * outlines and a slider position; the true area arrives with the lock and is drawn only then.
 */

export interface StageProps {
  reference: { area: number; outline: SizeUpOutline };
  target: { outline: SizeUpOutline };
  /** The slider position while sizing; the locked step in a reveal. */
  step: number;
  /** null while sizing. */
  truthArea: number | null;
  /** In a reveal: false draws the first frame (the sizing layout, the solid shape still at the guess), true the final one. Ignored while sizing. */
  settled: boolean;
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
  /** The trace of the guess is drawn twice: a paper line under the ember dashes, so it reads on paper and on the solid shape alike. */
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

export function Stage({ reference, target, step, truthArea, settled, label }: StageProps): ReactNode {
  const reveal = truthArea !== null;
  const final = reveal && settled;
  // While sizing the stage follows the slider; the settled reveal holds the guess and the truth.
  const layout = stageLayout(reference.area, reference.outline, target.outline, final ? Math.max(step, truthStep(reference.area, truthArea)) : step);
  const guessK = layout.scale * unitKm(areaForStep(reference.area, step));
  const solidK = final ? layout.scale * unitKm(truthArea) : guessK;
  // A guess under the true size lies inside the solid shape: its pale copy would show only in the gaps of an archipelago, as noise.
  const under = reveal && step < truthStep(reference.area, truthArea);
  return (
    <svg className="su-stage" viewBox={`0 0 ${STAGE_W} ${STAGE_H}`} role="img" aria-label={label} data-guess={reveal ? (under ? "under" : "over") : undefined}>
      <line className="su-ground" x1={0} x2={STAGE_W} y1={layout.ground} y2={layout.ground} />
      <Outline key="ref" shape={reference.outline} x={layout.refX} ground={layout.ground} k={layout.scale * unitKm(reference.area)} className="su-ref" />
      {/* The guess stays behind twice: as a pale shape under the solid one, which shows where a guess was too big, */}
      {reveal ? <Outline key="wash" shape={target.outline} x={layout.targetX} ground={layout.ground} k={guessK} className="su-ghost su-ghost-wash" /> : null}
      {/* The solid shape is one element before and after the lock: only its transform changes, which is what lets it travel from the guess to the true size. */}
      <Outline key="guess" shape={target.outline} x={layout.targetX} ground={layout.ground} k={solidK} className="su-guess" />
      {/* and as a dashed trace above it, so a guess that was too small still shows inside the solid shape. */}
      {reveal ? <Outline key="ghost" shape={target.outline} x={layout.targetX} ground={layout.ground} k={guessK} className="su-ghost su-ghost-trace" twice /> : null}
    </svg>
  );
}
