import "server-only";

import shapesData from "@/data/size-up-shapes.json";
import { gameModule as sizeUp } from "@/games/size-up/module";
import type { SizeUpShape } from "@/lib/data/size-up";

const SHAPES: Readonly<Record<string, SizeUpShape>> = shapesData;

/**
 * The ten outlines of the Size Up board dealt from `seed`, for the play page's first HTML.
 * Later boards fetch their own outlines from public/size-up, so only a board's own shapes
 * ever reach the browser.
 */
export function sizeUpShapesFor(seed: number): Record<string, SizeUpShape> {
  const state = sizeUp.create(seed, "practice", "");
  const out: Record<string, SizeUpShape> = {};
  for (const round of state.rounds) {
    for (const iso3 of [round.reference.iso3, round.target.iso3]) {
      const shape = SHAPES[iso3];
      if (shape) out[iso3] = shape;
    }
  }
  return out;
}
