/*
 * Flag Mixer: five flags, each with one of its flat colours swapped for a wrong one. The
 * player mixes that colour back with three sliders and locks it; the mix is scored by how far
 * it looks from the shade in our flag set. Points per round 0 to 100, round 5 counts double,
 * 600 is the maximum and 400 is par.
 *
 * Pure: the board is a function of the injected RNG and the generated data file
 * (src/data/flag-mixer.json), so one seed deals the same board on the client and the server.
 * `mixerView` is the only thing a renderer needs; it never carries a later round or a target
 * that is not locked yet, so a server-owned daily can send the same view and keep the state.
 */
import { mixFlag, mixFlags, type MixFlag } from "@/lib/data/flag-mixer";
import { chromaOf, distance, hslToRgb, hueOf, isHsl, oklab, packRgb, pointsFor, unpackRgb, type Hsl, type MixFamily, type Rgb } from "./colour";

export const ROUNDS = 5;
/** Round 5 counts double. */
export const ROUND_WEIGHTS: readonly number[] = [1, 1, 1, 1, 2];
export const MAX_SCORE = 600;
export const PAR = 400;

/** The tiers each round draws from: well-known flags in everyday shades first, unusual shades last. */
export const ROUND_TIERS: readonly (readonly number[])[] = [[1], [1, 2], [2, 3], [3, 4], [5]];

/** Every round opens on a mid-tone of a seeded hue: clearly a colour, clearly not the answer. */
export const START_S = 60;
export const START_L = 50;
/** The opening colour keeps at least this distance from every other colour of the same flag. */
export const START_CLEAR = 0.15;

/** One colour of one flag that a round can ask for. */
export interface MixerCandidate {
  iso3: string;
  slot: number;
  family: MixFamily;
  tier: number;
}

export const CANDIDATES: readonly MixerCandidate[] = mixFlags.flatMap((flag) =>
  flag.slots.map((slot) => ({ iso3: flag.iso3, slot: slot.i, family: slot.family, tier: slot.tier })),
);

const POOLS: readonly (readonly MixerCandidate[])[] = ROUND_TIERS.map((tiers) => CANDIDATES.filter((c) => tiers.includes(c.tier)));

export interface MixerRound {
  iso3: string;
  /** Index into the flag's palette: the colour to mix. */
  slot: number;
  family: MixFamily;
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

function flagOf(iso3: string): MixFlag {
  const flag = mixFlag(iso3);
  if (!flag) throw new Error(`flag-mixer: no flag ${iso3}`);
  return flag;
}

/** The shade a round asks for. */
export function targetOf(round: Pick<MixerRound, "iso3" | "slot">): Rgb {
  const packed = flagOf(round.iso3).palette[round.slot];
  if (packed === undefined) throw new Error(`flag-mixer: ${round.iso3} has no colour ${round.slot}`);
  return unpackRgb(packed);
}

/** An opening colour scores at most this; nearly always nothing (scripts/check-flag-mixer.ts walks every candidate and every hue). */
export const START_MAX_POINTS = 5;

/**
 * The opening colour of a round: the seeded hue, turned in steps of 30 degrees until the colour
 * scores nothing against the target and cannot be taken for another colour of the same flag.
 * When no turn scores nothing (one deep shade in the shipped data), the turn farthest from the
 * target that stays clear of the flag's other colours; the last fallback only keeps a future
 * data file from throwing.
 */
export function startFor(target: Rgb, others: readonly Rgb[], hue: number): Hsl {
  let clearest: { start: Hsl; d: number } | null = null;
  let farthest: { start: Hsl; d: number } | null = null;
  for (let turn = 0; turn < 360; turn += 30) {
    const start: Hsl = { h: (hue + turn) % 360, s: START_S, l: START_L };
    const rgb = hslToRgb(start);
    const d = distance(rgb, target);
    const clear = others.every((other) => distance(rgb, other) >= START_CLEAR);
    if (clear && pointsFor(d) === 0) return start;
    if (clear && (!clearest || d > clearest.d)) clearest = { start, d };
    if (!farthest || d > farthest.d) farthest = { start, d };
  }
  return (clearest ?? farthest ?? { start: { h: hue % 360, s: START_S, l: START_L } }).start;
}

const NO_COUNTRIES: ReadonlySet<string> = new Set();

/**
 * Deals a board. Per round, in this order and with exactly three RNG calls: a country from the
 * round's tiers, one of its eligible colours, a start hue. A country appears once per board; a
 * colour family never comes twice in a row and at most twice per board while the pool allows.
 * `exclude` keeps countries off the board (a practice board beside a daily one).
 */
export function createFlagMixer(rng: () => number, exclude: ReadonlySet<string> = NO_COUNTRIES): FlagMixerState {
  const used = new Set<string>(exclude);
  const dealt = new Map<MixFamily, number>();
  const rounds: MixerRound[] = [];
  for (let r = 0; r < ROUNDS; r += 1) {
    const pool = (POOLS[r] ?? []).filter((c) => !used.has(c.iso3));
    const previous = rounds[r - 1]?.family;
    const fresh = pool.filter((c) => c.family !== previous && (dealt.get(c.family) ?? 0) < 2);
    const spare = pool.filter((c) => (dealt.get(c.family) ?? 0) < 2);
    const from = fresh.length > 0 ? fresh : spare.length > 0 ? spare : pool;
    // The country first, then one of its colours: a flag with three eligible colours is not dealt three times as often.
    const countries = [...new Set(from.map((c) => c.iso3))];
    const iso3 = countries[Math.floor(rng() * countries.length)];
    const own = from.filter((c) => c.iso3 === iso3);
    const pick = own[Math.floor(rng() * own.length)];
    const hue = Math.floor(rng() * 360);
    if (!pick) throw new Error(`flag-mixer: no candidate for round ${r + 1}`);
    used.add(pick.iso3);
    dealt.set(pick.family, (dealt.get(pick.family) ?? 0) + 1);
    const palette = flagOf(pick.iso3).palette;
    const others = palette.filter((_, i) => i !== pick.slot).map(unpackRgb);
    rounds.push({ iso3: pick.iso3, slot: pick.slot, family: pick.family, start: startFor(targetOf(pick), others, hue) });
  }
  return { rounds, current: 0, phase: "mixing", guesses: rounds.map(() => null), points: rounds.map(() => null) };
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
const TOWARD: Readonly<Record<MixFamily, readonly [string, string]>> = {
  red: ["pink", "orange"],
  orange: ["red", "yellow"],
  yellow: ["orange", "green"],
  green: ["yellow", "blue"],
  blue: ["turquoise", "violet"],
};
/** Where a difference in one direction starts to be named, and how strongly. */
const STEPS: readonly number[] = [0.015, 0.035, 0.07, 0.15];
const AMOUNT: readonly string[] = ["", "a touch ", "a little ", "", "much "];
/** A mix far round the hue circle is "a different colour" only under these points. */
const DIFFERENT_BELOW = 30;

function sizeOf(delta: number): number {
  const v = Math.abs(delta);
  return STEPS.filter((step) => v >= step).length;
}

/**
 * One factual sentence about how a mix differs from the target: lighter or darker, more vivid or
 * duller, and which way the hue is off. At most the two largest differences are named.
 */
export function differenceOf(guess: Rgb, target: Rgb, family: MixFamily, points: number): string {
  const g = oklab(guess);
  const t = oklab(target);
  const chroma = chromaOf(g);
  const dL = g[0] - t[0];
  const dC = chroma - chromaOf(t);
  const dH = Math.sqrt(Math.max(0, (g[1] - t[1]) ** 2 + (g[2] - t[2]) ** 2 - dC * dC));
  const turn = ((hueOf(g) - hueOf(t) + 540) % 360) - 180;
  // Only a mix that also scores little is called another colour: a very dark mix can turn far
  // round the hue circle and still look like the shade.
  if (chroma >= 0.04 && Math.abs(turn) >= 60 && points < DIFFERENT_BELOW) return "Your mix is a different colour.";
  const parts: { size: number; text: string }[] = [];
  if (sizeOf(dL) > 0) parts.push({ size: Math.abs(dL), text: `${AMOUNT[sizeOf(dL)]}${dL > 0 ? "lighter" : "darker"}` });
  // A grey mix has no hue to be off.
  if (chroma >= 0.02 && sizeOf(dH) > 0) parts.push({ size: dH, text: `${AMOUNT[sizeOf(dH)]}more ${TOWARD[family][turn < 0 ? 0 : 1]}` });
  if (sizeOf(dC) > 0) parts.push({ size: Math.abs(dC), text: `${AMOUNT[sizeOf(dC)]}${dC > 0 ? "more vivid" : "duller"}` });
  if (parts.length === 0) return points === 100 ? "No visible difference." : "Almost the same shade.";
  parts.sort((a, b) => b.size - a.size);
  return `Your mix is ${parts.slice(0, 2).map((part) => part.text).join(" and ")}.`;
}

// --- the view ------------------------------------------------------------------

/** The round on the table, as a renderer may know it. */
export interface MixerRoundView {
  index: number;
  /** How many rounds the board has. */
  total: number;
  doubled: boolean;
  iso3: string;
  iso2: string;
  name: string;
  family: MixFamily;
  /** The flag template; see src/lib/game-logic/flag-mixer/art.ts. */
  art: string;
  /** Packed colours per paint slot; the colour to mix is -1 so the target is not in the view. */
  palette: number[];
  mixSlot: number;
  start: Hsl;
  /** The locked mix; null while mixing. */
  guess: Hsl | null;
  /** The target, packed; null until the mix is locked. */
  target: number | null;
  /** Points before doubling; null until the mix is locked. */
  points: number | null;
  difference: string | null;
}

/** A finished round, for the result rows. */
export interface MixerHistoryRow {
  iso3: string;
  iso2: string;
  name: string;
  family: MixFamily;
  /** The locked mix and the target, packed. */
  guess: number;
  target: number;
  /** Points before doubling, and the round's weight. */
  points: number;
  weight: number;
}

export interface MixerView {
  phase: MixerPhase;
  total: number;
  /** null once the board is done. */
  round: MixerRoundView | null;
  /** The locked rounds, in order. */
  history: MixerHistoryRow[];
}

export function mixerView(state: FlagMixerState): MixerView {
  const history: MixerHistoryRow[] = [];
  state.rounds.forEach((round, i) => {
    const guess = state.guesses[i];
    const points = state.points[i];
    if (!guess || points === null || points === undefined) return;
    const flag = flagOf(round.iso3);
    history.push({
      iso3: flag.iso3,
      iso2: flag.iso2,
      name: flag.name,
      family: round.family,
      guess: packRgb(hslToRgb(guess)),
      target: packRgb(targetOf(round)),
      points,
      weight: ROUND_WEIGHTS[i] ?? 1,
    });
  });
  const live = state.phase === "results" ? undefined : state.rounds[state.current];
  if (!live) return { phase: state.phase, total: totalOf(state.points), round: null, history };
  const flag = flagOf(live.iso3);
  const guess = state.guesses[state.current] ?? null;
  const points = state.points[state.current] ?? null;
  const locked = guess !== null && points !== null;
  const target = targetOf(live);
  return {
    phase: state.phase,
    total: totalOf(state.points),
    round: {
      index: state.current,
      total: state.rounds.length,
      doubled: (ROUND_WEIGHTS[state.current] ?? 1) > 1,
      iso3: flag.iso3,
      iso2: flag.iso2,
      name: flag.name,
      family: live.family,
      art: flag.art,
      palette: flag.palette.map((colour, i) => (i === live.slot ? -1 : colour)),
      mixSlot: live.slot,
      start: live.start,
      guess,
      target: locked ? packRgb(target) : null,
      points,
      difference: locked ? differenceOf(hslToRgb(guess), target, live.family, points) : null,
    },
    history,
  };
}
