/*
 * The bands Flag Mixer prints. No React and no flag data, so the board, the result, the run
 * detail (a server component) and the module can all import it. The words are in
 * src/lib/game-logic/flag-mixer/words.ts, per language.
 */

type PointsTone = "good" | "neutral" | "bad";

/** The bands the reveal and the result rows share: 80 and up reads as a match. */
export function pointsTone(points: number): PointsTone {
  return points >= 80 ? "good" : points >= 50 ? "neutral" : "bad";
}
