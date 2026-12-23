/*
 * The words and bands Flag Mixer prints. No React and no flag data, so the board, the result,
 * the run detail (a server component) and the module can all import it.
 */

export type PointsTone = "good" | "neutral" | "bad";

/** The bands the verdict juice and the result rows share: 80 and up reads as a match. */
export function pointsTone(points: number): PointsTone {
  return points >= 80 ? "good" : points >= 50 ? "neutral" : "bad";
}

/** The read against par (400 of 600) on the result. */
export function gradeWord(total: number): string {
  if (total >= 500) return "Sharp eye.";
  if (total >= 400) return "Beat par.";
  return "Short of par.";
}
