/*
 * The words and bands Size Up prints. No React and no country data, so the board, the result,
 * the run detail (a server component) and the module can all import it. The word for one
 * round's points is shared with Flag Mixer: `roundWord` in src/games/estimate-views.ts.
 */

export type PointsTone = "good" | "neutral" | "bad";

/** The bands the reveal, the result rows and the share squares use: 80 and up reads as a match. */
export function pointsTone(points: number): PointsTone {
  return points >= 80 ? "good" : points >= 50 ? "neutral" : "bad";
}

/** The verdict line of the result, read against the Daily target (420 of 600). */
export function gradeWord(total: number): string {
  if (total >= 540) return "Nearly every size exact.";
  if (total >= 480) return "Sharp sense of scale.";
  if (total >= 420) return "A good sense of scale.";
  if (total >= 300) return "Some sizes close, some off.";
  return "The sizes got away this time.";
}
