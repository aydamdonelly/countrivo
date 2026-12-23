/*
 * The words and bands Flag Mixer prints. No React and no flag data, so the board, the result,
 * the run detail (a server component) and the module can all import it. The word for one
 * round's points is shared with Size Up: `roundWord` in src/games/estimate-views.ts.
 */

export type PointsTone = "good" | "neutral" | "bad";

/** The bands the reveal and the result rows share: 80 and up reads as a match. */
export function pointsTone(points: number): PointsTone {
  return points >= 80 ? "good" : points >= 50 ? "neutral" : "bad";
}

/** The verdict line of the result, read against the Daily target (400 of 600). */
export function gradeWord(total: number): string {
  if (total >= 540) return "Nearly every shade exact.";
  if (total >= 480) return "Sharp eye.";
  if (total >= 400) return "A good eye for colour.";
  if (total >= 300) return "Some shades close, some off.";
  return "The shades got away this time.";
}
