/**
 * The shape and arithmetic check for a Flag Mixer result, for `validateGameResult`
 * (src/app/actions/game-runs.ts) and its mirror in scripts/check-contracts.ts.
 *
 * No run depends on it: the session layer (src/server/estimate-sessions.ts) applies every move on
 * the server and stores the payload the module builds there. This check only keeps the stored shape honest:
 * five rounds, every round's points recomputed from the stored mix and the stored target, round 5
 * doubled, and the sum equal to both `total` and `scoreRaw`.
 */
import { distance, isMixFamily, pointsFor, unpackRgb } from "./colour";

/** Spelled out here, like the engine's constants, so the validator does not load the flag data. */
const ROUNDS = 5;
const ROUND_WEIGHTS: readonly number[] = [1, 1, 1, 1, 2];
const MAX_SCORE = 600;

const WHITE = 0xffffff;

/** The payload's resultJson, version 1. Colours are packed sRGB (r * 65536 + g * 256 + b). */
export interface FlagMixerResultJson {
  v: 1;
  total: number;
  /** Points per round before doubling, 0 to 100. */
  points: number[];
  /** ISO 3166-1 alpha-3 per round. */
  flags: string[];
  /** The palette index of the mixed colour per round. */
  slots: number[];
  families: string[];
  /** The locked mix and the shade in our flag set, per round. */
  guesses: number[];
  targets: number[];
}

function intArray(value: unknown, length: number, lo: number, hi: number): number[] | null {
  if (!Array.isArray(value) || value.length !== length) return null;
  const out: number[] = [];
  for (const x of value) {
    if (typeof x !== "number" || !Number.isInteger(x) || x < lo || x > hi) return null;
    out.push(x);
  }
  return out;
}

function stringArray(value: unknown, length: number, test: (s: string) => boolean): string[] | null {
  if (!Array.isArray(value) || value.length !== length) return null;
  const out: string[] = [];
  for (const x of value) {
    if (typeof x !== "string" || !test(x)) return null;
    out.push(x);
  }
  return out;
}

/** Returns an error code for `validateGameResult`, or null when the run adds up. */
export function checkFlagMixerShape(scoreRaw: number, scoreMax: number, resultJson: Record<string, unknown>): string | null {
  if (resultJson.v !== 1) return "invalid_result";
  if (scoreMax !== MAX_SCORE) return "invalid_result";
  const points = intArray(resultJson.points, ROUNDS, 0, 100);
  const guesses = intArray(resultJson.guesses, ROUNDS, 0, WHITE);
  const targets = intArray(resultJson.targets, ROUNDS, 0, WHITE);
  const slots = intArray(resultJson.slots, ROUNDS, 0, 31);
  const flags = stringArray(resultJson.flags, ROUNDS, (s) => /^[A-Z]{3}$/.test(s));
  const families = stringArray(resultJson.families, ROUNDS, isMixFamily);
  if (!points || !guesses || !targets || !slots || !flags || !families) return "invalid_result";
  if (new Set(flags).size !== ROUNDS) return "invalid_result";
  for (let i = 0; i < ROUNDS; i += 1) {
    if (pointsFor(distance(unpackRgb(guesses[i] ?? 0), unpackRgb(targets[i] ?? 0))) !== points[i]) return "score_mismatch";
  }
  const total = points.reduce((sum, p, i) => sum + p * (ROUND_WEIGHTS[i] ?? 1), 0);
  if (resultJson.total !== total || scoreRaw !== total) return "score_mismatch";
  if (scoreRaw < 0 || scoreRaw > MAX_SCORE) return "score_exceeds_total";
  return null;
}
