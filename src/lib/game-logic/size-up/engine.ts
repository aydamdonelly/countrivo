/*
 * Size Up: set the size of a country next to a well-known one, by eye.
 *
 * - Five rounds. Each pairs a reference (a widely known state, drawn at a fixed size) with a
 *   target whose outline starts at a seeded wrong size. The player moves one slider and locks in.
 * - The slider is a log scale over the target's area relative to the reference: step s means
 *   area = reference x 2^(s / STEPS_PER_DOUBLING), s in -SLIDER_STEPS..SLIDER_STEPS.
 * - Points: round(100 x max(0, 1 - |log10(guess / truth)|)), the Stat Guesser magnitude curve:
 *   twice or half the area scores 70, ten times off scores 0. The last round counts double.
 *   Maximum 5 x 100 + 100 = 600.
 * - Pairs: the target-to-reference ratio lies within [1/MAX_RATIO, MAX_RATIO] and not within
 *   [1/MIN_RATIO, MIN_RATIO]; no country appears twice in a board; the start is at least one
 *   doubling of area from the truth.
 * - Pool: the current game pool (sovereignIso3) intersected with the outlines that
 *   scripts/build-size-up.mjs could draw honestly, minus an optional exclude list.
 *
 * Pure: every random draw comes from the injected `rng`. The state carries the true areas, which
 * is fine for a local practice board; `sizeUpView` is the projection a server-owned daily would
 * send instead (no target area before the lock).
 */
import { countries, sovereignIso3 } from "@/lib/data/public";
import { sizeUpEntries, type SizeUpEntry } from "@/lib/data/size-up";
import { seededShuffle } from "@/lib/seeded-random";

export const ROUNDS = 5;
export const ROUND_WEIGHTS: readonly number[] = [1, 1, 1, 1, 2];
export const MAX_SCORE = 100 * ROUND_WEIGHTS.reduce((a, b) => a + b, 0);
export const STEPS_PER_DOUBLING = 40;
/** The slider runs from -SLIDER_STEPS to +SLIDER_STEPS: 2.5 doublings, 5.66 x, either way. */
export const SLIDER_STEPS = 100;
export const MAX_RATIO = 4;
export const MIN_RATIO = 1.25;
/** The start is at least this many steps (one doubling of area) from the truth. */
export const MIN_START_GAP = STEPS_PER_DOUBLING;

/** Widely known states, from 41,000 km² to 17.1 million km², so every target has one in range. */
export const REFERENCE_ISO3: readonly string[] = [
  "NLD", "CHE", "IRL", "PRT", "GRC", "GBR", "ITA", "DEU", "JPN", "ESP", "FRA", "TUR",
  "EGY", "ZAF", "MEX", "ARG", "IND", "AUS", "BRA", "USA", "CHN", "CAN", "RUS",
];

export interface SizeUpCountry {
  iso3: string;
  iso2: string;
  name: string;
  /** The name inside a sentence: `the United States`, `Germany`. */
  called: string;
  slug: string;
  area: number;
  /** Outline box in km at the official area. */
  w: number;
  h: number;
}

export interface SizeUpRound {
  reference: SizeUpCountry;
  target: SizeUpCountry;
  /** The slider step the round opens on. */
  start: number;
  /** The locked step, null until locked. */
  guess: number | null;
  /** Points before doubling, null until locked. */
  points: number | null;
}

export type SizeUpPhase = "sizing" | "reveal" | "results";

export interface SizeUpState {
  rounds: SizeUpRound[];
  current: number;
  phase: SizeUpPhase;
  total: number;
}

export interface SizeUpOptions {
  /** iso3 codes never dealt (a daily board's countries, for practice). */
  exclude?: readonly string[];
}

const META = new Map(countries.map((c) => [c.iso3, c]));
/** Names that take `the` inside a sentence. */
const WITH_THE: ReadonlySet<string> = new Set(["ARE", "CAF", "COG", "DOM", "GBR", "GMB", "NLD", "USA"]);

/** `The United States` at the start of a sentence. */
export function sentenceStart(called: string): string {
  return called.charAt(0).toUpperCase() + called.slice(1);
}

function toCountry(entry: SizeUpEntry): SizeUpCountry | null {
  const meta = META.get(entry.iso3);
  if (!meta) return null;
  return { iso3: entry.iso3, iso2: meta.iso2, name: meta.displayName, called: WITH_THE.has(entry.iso3) ? `the ${meta.displayName}` : meta.displayName, slug: meta.slug, area: entry.area, w: entry.w, h: entry.h };
}

/** Every country a Size Up board may show: the game pool with an honest outline. */
export function sizeUpPool(exclude: readonly string[] = []): SizeUpCountry[] {
  const inPool = new Set(sovereignIso3);
  const out = new Set(exclude);
  return sizeUpEntries.flatMap((entry) => {
    if (!inPool.has(entry.iso3) || out.has(entry.iso3)) return [];
    const country = toCountry(entry);
    return country ? [country] : [];
  });
}

/** The guessed area for a slider step. */
export function areaForStep(reference: number, step: number): number {
  return reference * 2 ** (step / STEPS_PER_DOUBLING);
}

/** The exact (fractional) slider position of the truth. */
export function truthStep(round: Pick<SizeUpRound, "reference" | "target">): number {
  return STEPS_PER_DOUBLING * Math.log2(round.target.area / round.reference.area);
}

/** 0..100: the Stat Guesser magnitude curve on the area ratio. */
export function pointsFor(guessArea: number, trueArea: number): number {
  if (!(guessArea > 0) || !(trueArea > 0)) return 0;
  // |log2 g - log2 t| is exactly symmetric in floating point, so half and double always tie.
  const off = Math.abs(Math.log2(guessArea) - Math.log2(trueArea)) * Math.LOG10E * Math.LN2;
  return Math.round(100 * Math.max(0, 1 - off));
}

export function clampStep(step: number): number {
  if (!Number.isFinite(step)) return 0;
  return Math.max(-SLIDER_STEPS, Math.min(SLIDER_STEPS, Math.round(step)));
}

function pairable(reference: SizeUpCountry, target: SizeUpCountry): boolean {
  const ratio = target.area / reference.area;
  return ratio <= MAX_RATIO && ratio >= 1 / MAX_RATIO && (ratio >= MIN_RATIO || ratio <= 1 / MIN_RATIO);
}

/** A start step at least one doubling of area from the truth, anywhere else on the slider. */
function startFor(truth: number, rng: () => number): number {
  const options: number[] = [];
  for (let s = -SLIDER_STEPS; s <= SLIDER_STEPS; s += 1) if (Math.abs(s - truth) >= MIN_START_GAP) options.push(s);
  return options[Math.floor(rng() * options.length)];
}

export function createSizeUp(rng: () => number, options: SizeUpOptions = {}): SizeUpState {
  const pool = sizeUpPool(options.exclude);
  const references = pool.filter((c) => REFERENCE_ISO3.includes(c.iso3));
  const used = new Set<string>();
  const rounds: SizeUpRound[] = [];
  for (const target of seededShuffle(pool, rng)) {
    if (rounds.length >= ROUNDS) break;
    if (used.has(target.iso3)) continue;
    const fits = references.filter((r) => r.iso3 !== target.iso3 && !used.has(r.iso3) && pairable(r, target));
    if (!fits.length) continue;
    const reference = fits[Math.floor(rng() * fits.length)];
    used.add(target.iso3);
    used.add(reference.iso3);
    const round = { reference, target };
    rounds.push({ ...round, start: startFor(truthStep(round), rng), guess: null, points: null });
  }
  if (rounds.length < ROUNDS) throw new Error("size-up: pool too small for a board");
  return { rounds, current: 0, phase: "sizing", total: 0 };
}

/** Lock the round on screen at `step`; the reveal stays until `next`. */
export function lock(state: SizeUpState, step: number): SizeUpState {
  if (state.phase !== "sizing" || !Number.isInteger(step) || step < -SLIDER_STEPS || step > SLIDER_STEPS) return state;
  const round = state.rounds[state.current];
  const points = pointsFor(areaForStep(round.reference.area, step), round.target.area);
  const rounds = state.rounds.slice();
  rounds[state.current] = { ...round, guess: step, points };
  return { ...state, rounds, phase: "reveal", total: state.total + points * ROUND_WEIGHTS[state.current] };
}

export function next(state: SizeUpState): SizeUpState {
  if (state.phase !== "reveal") return state;
  if (state.current + 1 >= state.rounds.length) return { ...state, phase: "results" };
  return { ...state, current: state.current + 1, phase: "sizing" };
}

/** Points per locked round before doubling, in board order. */
export function roundPoints(state: SizeUpState): number[] {
  return state.rounds.flatMap((r) => (r.points === null ? [] : [r.points]));
}

/** `2.38 million km²`, `357,114 km²`. Deterministic: no locale. */
export function formatArea(km2: number): string {
  if (km2 >= 1_000_000) return `${(km2 / 1_000_000).toFixed(2).replace(/\.?0+$/, "")} million km²`;
  return `${String(Math.round(km2)).replace(/\B(?=(\d{3})+(?!\d))/g, ",")} km²`;
}

/** `6.7`, `12`, `1.3`. */
export function formatTimes(ratio: number): string {
  return ratio >= 10 ? String(Math.round(ratio)) : ratio.toFixed(1).replace(/\.0$/, "");
}

/** The live line under the slider: `about 2.4 times Germany`, `about a third of Germany`. */
export function guessLine(reference: SizeUpCountry, step: number): string {
  const ratio = 2 ** (step / STEPS_PER_DOUBLING);
  if (ratio >= 0.95 && ratio <= 1.05) return `about the size of ${reference.called}`;
  if (ratio > 1) return `about ${formatTimes(ratio)} times ${reference.called}`;
  return `about ${Math.round(ratio * 100)}% of ${reference.called}`;
}

/** The one fact after the lock: `Algeria is 2.38 million km², 6.7 times Germany.` */
export function factLine(round: Pick<SizeUpRound, "reference" | "target">): string {
  const { reference, target } = round;
  const ratio = target.area / reference.area;
  const size = `${sentenceStart(target.called)} is ${formatArea(target.area)}`;
  return ratio >= 1 ? `${size}, ${formatTimes(ratio)} times ${reference.called}.` : `${size}. ${sentenceStart(reference.called)} is ${formatTimes(1 / ratio)} times as big.`;
}

/** What a server-owned daily would send: the target's area only once the round is locked. */
export interface SizeUpRoundView {
  reference: SizeUpCountry;
  target: Omit<SizeUpCountry, "area" | "w" | "h"> & { area: number | null; w: number | null; h: number | null; wn: number; hn: number };
  start: number;
  guess: number | null;
  points: number | null;
}

export function sizeUpView(state: SizeUpState): SizeUpRoundView[] {
  return state.rounds.slice(0, state.current + 1).map((r) => {
    const shown = r.guess !== null;
    return {
      reference: r.reference,
      target: { iso3: r.target.iso3, iso2: r.target.iso2, name: r.target.name, called: r.target.called, slug: r.target.slug, ...proportions(r.target), area: shown ? r.target.area : null, w: shown ? r.target.w : null, h: shown ? r.target.h : null },
      start: r.start,
      guess: r.guess,
      points: r.points,
    };
  });
}

/** The stage in its own units: the board's SVG viewBox. */
export const STAGE_W = 360;
export const STAGE_H = 280;
const STAGE_PAD = 6;
const STAGE_GAP = 22;

export interface StageLayout {
  /** px (stage units) per km, shared by both outlines. */
  scale: number;
  /** The ground line both outlines stand on. */
  ground: number;
  /** Centre x of the reference, and of the target column. */
  refX: number;
  targetX: number;
  /** The share of the stage width each column takes, for the labels above it. */
  refShare: number;
}

/**
 * One scale for the round, fixed while the player sizes: the reference at its true size and
 * the target at the largest size the slider allows must both fit. It depends on the reference's
 * box and the target's proportions (box over the square root of its area), never on the
 * target's true area, so it gives nothing away.
 */
export function stageLayout(reference: Pick<SizeUpCountry, "w" | "h" | "area">, targetShape: { wn: number; hn: number }): StageLayout {
  const maxSide = Math.sqrt(areaForStep(reference.area, SLIDER_STEPS));
  const tw = targetShape.wn * maxSide;
  const th = targetShape.hn * maxSide;
  const scale = Math.min((STAGE_W - 2 * STAGE_PAD - STAGE_GAP) / (reference.w + tw), (STAGE_H - 2 * STAGE_PAD) / Math.max(reference.h, th));
  const used = (reference.w + tw) * scale + STAGE_GAP;
  const left = (STAGE_W - used) / 2;
  const refWidth = reference.w * scale;
  return {
    scale,
    ground: STAGE_H - STAGE_PAD,
    refX: left + refWidth / 2,
    targetX: left + refWidth + STAGE_GAP + (tw * scale) / 2,
    refShare: (left + refWidth + STAGE_GAP / 2) / STAGE_W,
  };
}

/** A target's proportions: its box over the square root of its area (the same at any size). */
export function proportions(country: Pick<SizeUpCountry, "w" | "h" | "area">): { wn: number; hn: number } {
  const side = Math.sqrt(country.area);
  return { wn: country.w / side, hn: country.h / side };
}

/**
 * The shape and arithmetic check for a saved Size Up run: five integer round points in 0..100,
 * the last doubled, summed into `total` = scoreRaw, maximum 600. Null when the run adds up.
 */
export function sizeUpShapeError(scoreRaw: number, scoreMax: number, resultJson: Record<string, unknown>): string | null {
  const points = resultJson.points;
  if (resultJson.v !== 1 || scoreMax !== MAX_SCORE) return "invalid_result";
  if (!Array.isArray(points) || points.length !== ROUNDS || points.some((p) => typeof p !== "number" || !Number.isInteger(p) || p < 0 || p > 100)) return "invalid_result";
  const total = points.reduce<number>((sum, p, i) => sum + (typeof p === "number" ? p : 0) * ROUND_WEIGHTS[i], 0);
  if (resultJson.total !== total || scoreRaw !== total) return "score_mismatch";
  return null;
}
