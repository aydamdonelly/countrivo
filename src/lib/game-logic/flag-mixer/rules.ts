/*
 * Flag Mixer rules: five flags, each with one of its flat colours swapped for a wrong one. The
 * player mixes that colour back with three sliders and locks it; the mix is scored by how far
 * it looks from the shade in our flag set. Points per round 0 to 100, round 5 counts double,
 * 600 is the maximum and 400 is par.
 *
 * Data-free on purpose: this file imports the colour maths and nothing else, so a client file
 * may import it without pulling the flag data (src/data/flag-mixer.json) into a chunk. A round
 * carries its own name, template and palette, so the state is self-contained: a frozen daily
 * snapshot replays exactly what was dealt, whatever the data file becomes later. The dealer
 * that reads the data is engine.ts, which only the server imports
 * (scripts/check-estimate-graph.ts enforces it).
 */
import { chromaOf, distance, hslToRgb, hueOf, isHsl, oklab, pointsFor, unpackRgb, type Hsl, type HueWord, type MixFamily, type Rgb } from "./colour";

export const ROUNDS = 5;
/** Round 5 counts double. */
export const ROUND_WEIGHTS: readonly number[] = [1, 1, 1, 1, 2];
export const MAX_SCORE = 600;
export const PAR = 400;

/** Every round opens on a mid-tone of a seeded hue: clearly a colour, clearly not the answer. */
export const START_S = 60;
export const START_L = 50;
/** The opening colour keeps at least this distance from every other colour of the same flag. */
export const START_CLEAR = 0.15;
/** The opening hue keeps at least this many degrees from the centre of the asked family, whatever the flag. */
export const START_MARGIN = 105;
/** Where each colour name sits on the slider's hue circle. */
export const FAMILY_CENTRE: Readonly<Record<MixFamily, number>> = { red: 0, orange: 30, yellow: 52, green: 130, blue: 220 };
/** No opening colour may be worth more than this. A bound for the check, measured highest: 27. */
export const START_MAX_POINTS = 30;

export interface MixerRound {
  iso3: string;
  /** Lower case, for the flag image after the lock. */
  iso2: string;
  name: string;
  /** Index into `palette`: the colour to mix. */
  slot: number;
  family: MixFamily;
  /** The flag as a template that paints slots only (art.ts). */
  art: string;
  /** Packed RGB of every slot, the one to mix included. Server only. */
  palette: readonly number[];
  /** Where the sliders start. */
  start: Hsl;
}

export type MixerPhase = "mixing" | "reveal" | "results";

export interface FlagMixerState {
  rounds: MixerRound[];
  current: number;
  phase: MixerPhase;
  /** The locked mix per round. */
  guesses: (Hsl | null)[];
  /** Points per round before doubling, 0 to 100. */
  points: (number | null)[];
}

/** The shade a round asks for. */
export function targetOf(round: Pick<MixerRound, "palette" | "slot">): Rgb {
  const packed = round.palette[round.slot];
  if (packed === undefined) throw new Error(`flag-mixer: the palette has no colour ${round.slot}`);
  return unpackRgb(packed);
}

function hueGap(a: number, b: number): number {
  return Math.abs(((a - b + 540) % 360) - 180);
}

/**
 * The opening colour of a round, from public inputs only: the colour name in the prompt, the
 * other colours of the flag (they are on screen) and a seeded hue. It never looks at the shade
 * to mix, so it says nothing about it. The seeded hue is turned in steps of 30 degrees; turns
 * inside the asked family's arc are skipped; the first turn that is clear of every other colour
 * of the flag wins, else the clearest.
 */
export function startFor(family: MixFamily, others: readonly Rgb[], hue: number): Hsl {
  const centre = FAMILY_CENTRE[family];
  let best: Hsl | null = null;
  let bestClear = -1;
  for (let turn = 0; turn < 360; turn += 30) {
    const candidate: Hsl = { h: (hue + turn) % 360, s: START_S, l: START_L };
    if (hueGap(candidate.h, centre) < START_MARGIN) continue;
    const rgb = hslToRgb(candidate);
    const clear = others.length ? Math.min(...others.map((other) => distance(rgb, other))) : 1;
    if (clear >= START_CLEAR) return candidate;
    if (clear > bestClear) {
      best = candidate;
      bestClear = clear;
    }
  }
  // The arc is 210 degrees wide, so at least four turns lie outside it; this line exists for the type.
  return best ?? { h: (centre + 180) % 360, s: START_S, l: START_L };
}

/** Locks the mix of the current round and scores it. Ignored outside the mixing phase and for values no slider can hold. */
export function lockMix(state: FlagMixerState, mix: Hsl): FlagMixerState {
  const round = state.rounds[state.current];
  if (state.phase !== "mixing" || !round || !isHsl(mix)) return state;
  const guess: Hsl = { h: mix.h, s: mix.s, l: mix.l };
  const points = pointsFor(distance(hslToRgb(guess), targetOf(round)));
  return {
    ...state,
    phase: "reveal",
    guesses: state.guesses.map((g, i) => (i === state.current ? guess : g)),
    points: state.points.map((p, i) => (i === state.current ? points : p)),
  };
}

/** Closes the reveal: the next round, or the results after the last one. */
export function nextRound(state: FlagMixerState): FlagMixerState {
  if (state.phase !== "reveal") return state;
  if (state.current + 1 >= state.rounds.length) return { ...state, phase: "results" };
  return { ...state, current: state.current + 1, phase: "mixing" };
}

export function totalOf(points: readonly (number | null)[]): number {
  return points.reduce<number>((sum, p, i) => sum + (p ?? 0) * (ROUND_WEIGHTS[i] ?? 1), 0);
}

// --- the difference in words ---------------------------------------------------

/** The two neighbours of a colour family on the hue circle: towards a smaller and a larger hue angle. */
const TOWARD: Readonly<Record<MixFamily, readonly [HueWord, HueWord]>> = {
  red: ["pink", "orange"],
  orange: ["red", "yellow"],
  yellow: ["orange", "green"],
  green: ["yellow", "blue"],
  blue: ["turquoise", "violet"],
};
/** Where a difference in one direction starts to be named, and how strongly. */
const STEPS: readonly number[] = [0.015, 0.035, 0.07, 0.15];
/** A mix far round the hue circle is "a different colour" only under these points. */
const DIFFERENT_BELOW = 30;

function sizeOf(delta: number): number {
  const v = Math.abs(delta);
  return STEPS.filter((step) => v >= step).length;
}

/** One way a mix is off: how strongly (1 a touch, 2 a little, 3 plainly, 4 much) and in which direction. */
export interface MixPart {
  amount: 1 | 2 | 3 | 4;
  way: "lighter" | "darker" | "vivid" | "dull" | HueWord;
}

/**
 * How a mix differs from the target, as data: the sentences of both languages are written from it
 * (words.ts). `parts` holds at most the two largest differences, the largest first.
 */
export type MixDifference =
  | { kind: "different" }
  /** Nothing to name: `exact` when the mix scored 100. */
  | { kind: "same"; exact: boolean }
  | { kind: "parts"; parts: readonly MixPart[] };

const amountOf = (size: number): MixPart["amount"] => (size >= 4 ? 4 : size === 3 ? 3 : size === 2 ? 2 : 1);

export function differenceParts(guess: Rgb, target: Rgb, family: MixFamily, points: number): MixDifference {
  const g = oklab(guess);
  const t = oklab(target);
  const chroma = chromaOf(g);
  const dL = g[0] - t[0];
  const dC = chroma - chromaOf(t);
  const dH = Math.sqrt(Math.max(0, (g[1] - t[1]) ** 2 + (g[2] - t[2]) ** 2 - dC * dC));
  const turn = ((hueOf(g) - hueOf(t) + 540) % 360) - 180;
  // Only a mix that also scores little is called another colour: a very dark mix can turn far
  // round the hue circle and still look like the shade.
  if (chroma >= 0.04 && Math.abs(turn) >= 60 && points < DIFFERENT_BELOW) return { kind: "different" };
  const parts: { size: number; part: MixPart }[] = [];
  if (sizeOf(dL) > 0) parts.push({ size: Math.abs(dL), part: { amount: amountOf(sizeOf(dL)), way: dL > 0 ? "lighter" : "darker" } });
  // A grey mix has no hue to be off.
  if (chroma >= 0.02 && sizeOf(dH) > 0) parts.push({ size: dH, part: { amount: amountOf(sizeOf(dH)), way: TOWARD[family][turn < 0 ? 0 : 1] } });
  if (sizeOf(dC) > 0) parts.push({ size: Math.abs(dC), part: { amount: amountOf(sizeOf(dC)), way: dC > 0 ? "vivid" : "dull" } });
  if (parts.length === 0) return { kind: "same", exact: points === 100 };
  parts.sort((a, b) => b.size - a.size);
  return { kind: "parts", parts: parts.slice(0, 2).map((entry) => entry.part) };
}
