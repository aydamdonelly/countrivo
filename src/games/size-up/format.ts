/*
 * The words and bands Size Up prints. No React and no country data, so the board, the result,
 * the run detail (a server component) and the module can all import it.
 */

/**
 * The word for one round's points, Size Up's own (Flag Mixer keeps `roundWord` of
 * src/games/estimate-views.ts). A size that is twice the true one still scores 70 here, so
 * "Close" starts at 70 and everything from 20 to 69 reads "Off". Only the word differs: the
 * points, the bands of `pointsTone` below and the share squares are the same as before.
 */
export function sizeWord(points: number): string {
  return points >= 95 ? "Spot on" : points >= 80 ? "Very close" : points >= 70 ? "Close" : points >= 20 ? "Off" : "Far off";
}

/** The two names of a question together, up to here: the longer mark of a doubled round then never costs it a line. */
const SHORT_PAIR = 25;

/**
 * The mark of the round that counts double. The other dailies write "×2"; here every answer is a number of times, so
 * "How big is Belgium next to the Netherlands? ×2" reads as the answer. The mark names points instead. Beside two long
 * names the lines a question has on a small phone are full: such a pair keeps the short mark, and no round is a line
 * taller than another (scripts/check-estimate-ui.mjs measures every pair the dealer can deal).
 */
export function doubledMark(target: string, reference: string): string {
  return target.length + reference.length <= SHORT_PAIR ? "2× points" : "×2";
}

/** From this many points the guess lies on the true outline (guessLook). */
export const NEAR_POINTS = 90;

/**
 * How a reveal draws the guess beside the true size, at one scale (stage.tsx and the key under it). The guess is always
 * the pale shape, the true size the solid one.
 *   over    too big: the pale shape lies under the solid one and stands out around it, with a dashed outline.
 *   under   too small: the pale shape lies on the solid one, which stands out around it. No dashes: along a small coast
 *           they crumble inside a solid shape, and a guess half as big as the truth looked like cracks in it.
 *   near    NEAR_POINTS and more: the two outlines all but meet and a pale shape would cover the answer, so the guess
 *           is the dashes alone.
 */
export type GuessLook = "over" | "under" | "near";

export function guessLook(guessArea: number, truthArea: number, points: number): GuessLook {
  return points >= NEAR_POINTS ? "near" : guessArea >= truthArea ? "over" : "under";
}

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
