/**
 * Size Up share text. Practice only, so no date. Spoiler-free: the score and one square per
 * round by points, never a country.
 *
 *   Countrivo Size Up practice
 *   431 of 600
 *   🟩🟩🟨🟩🟥
 *   https://countrivo.com/games/size-up?via=share
 */
import { gameShareUrl } from "./share-utils";

export interface SizeUpShareInput {
  total: number;
  max: number;
  /** Points per round before doubling, 0 to 100. */
  points: readonly number[];
}

export function buildSizeUpShare(input: SizeUpShareInput): string {
  return [
    "Countrivo Size Up practice",
    `${input.total} of ${input.max}`,
    input.points.map((p) => (p >= 80 ? "🟩" : p >= 50 ? "🟨" : "🟥")).join(""),
    gameShareUrl("size-up"),
  ].join("\n");
}
