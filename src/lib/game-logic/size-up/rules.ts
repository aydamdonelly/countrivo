/*
 * Size Up rules: set the size of a country next to a well-known one, by eye.
 *
 * - Five rounds. Each pairs a reference (a widely known state, drawn at its true size) with a
 *   target that opens at exactly the reference's area. The player moves one slider and locks in.
 * - The slider is a log scale over the target's area relative to the reference: step s means
 *   area = reference x 2^(s / STEPS_PER_DOUBLING), s in -SLIDER_STEPS..SLIDER_STEPS.
 * - Points: round(100 x max(0, 1 - |log10(guess / truth)|)), the Stat Guesser magnitude curve:
 *   twice or half the area scores 70, ten times off scores 0. The last round counts double.
 *   Maximum 4 x 100 + 200 = 600.
 * - Pairs: the target-to-reference ratio lies within [1/MAX_RATIO, MAX_RATIO] and not within
 *   [1/MIN_RATIO, MIN_RATIO], so the equal-area opening is never the answer and the truth is
 *   never beyond step 160 either way: sixteen times is four doublings, and the slider has five,
 *   so 40 steps of room lie past any answer and its ends say nothing. The spread is what the
 *   soft curve needs: with pairs of at most four times the opening itself was worth 40 to 90
 *   points a round, and a board nobody touched could not be told from a mediocre one.
 * - A pair whose smaller country would be too small to judge when both stand at their true
 *   sizes is not dealt at all (TRUE_MIN_SIDE, and trueSide in engine.ts).
 *
 * Data-free on purpose: this file imports nothing, so a client file may import it without
 * pulling the areas (src/data/size-up.json) or the outlines (src/data/size-up-shapes.json)
 * into a chunk. A dealt country carries its own name, area and outline, so the state is
 * self-contained: a frozen daily snapshot replays exactly what was dealt, whatever the data
 * files become later. The dealer that reads the data is engine.ts, which only the server
 * imports (scripts/check-estimate-graph.ts enforces it).
 */

export const ROUNDS = 5;
/** Round 5 counts double. */
export const ROUND_WEIGHTS: readonly number[] = [1, 1, 1, 1, 2];
export const MAX_SCORE = 600;
export const STEPS_PER_DOUBLING = 40;
/** The slider runs from -SLIDER_STEPS to +SLIDER_STEPS: 401 positions, five doublings either way, from about 3 percent to 32 times the first country. */
export const SLIDER_STEPS = 200;
/** The two areas of a pair differ by at most sixteen times (four doublings, step 160) and by at least a quarter. */
export const MAX_RATIO = 16;
export const MIN_RATIO = 1.25;
/** Every round opens at equal area. */
export const START_STEP = 0;
/** Every outline is drawn in units in which it covers OUTLINE_UNITS squared, whatever the country. */
export const OUTLINE_UNITS = 240;
/** Between this many steps under and over the reference's size the stage keeps one scale; beyond them the view moves: back for a larger country, in for a smaller one (viewStep). */
export const STAGE_ENVELOPE_STEP = 50;
/** The stage in its own units: the board's SVG viewBox. */
export const STAGE_W = 360;
export const STAGE_H = 280;
const STAGE_PAD = 6;
const STAGE_GAP = 22;
/**
 * A pair whose two outline boxes cover less of the stage than this at the opening is drawn small: a long, thin
 * country sets the scale and the one beside it shrinks with it (Chile next to Egypt covers 7 percent, the median pair
 * 31). Such a pair is never the round that counts double (the dealer, engine.ts).
 */
export const DOUBLED_MIN_SHARE = 0.15;
/**
 * Its sibling for the true sizes. With both countries of a pair at their true sizes, in the layout a lock at the true
 * size settles in, the longer side of the smaller one's box is at least this many stage units. 31 units are 14 px on
 * the smallest stage a phone gives the board (162 px wide at 320 by 568); under it the country to size is a speck
 * whose size a finger cannot set and an eye cannot read, or the country it is measured by is one. A pair that falls
 * short is not dealt at all (the dealer, engine.ts: trueSide). The measure needs the true area, so it is taken where
 * the truth is known, and nothing of it is in a view.
 */
export const TRUE_MIN_SIDE = 31;

/** An outline in normalised units: an SVG path around the centre of its `w` x `h` box. It says a shape, never a size. */
export interface SizeUpOutline {
  d: string;
  w: number;
  h: number;
}

export interface SizeUpCountry {
  iso3: string;
  iso2: string;
  name: string;
  /** The name inside a sentence: `the United States`, `Germany`. */
  called: string;
  slug: string;
  /** Official area in km². */
  area: number;
  outline: SizeUpOutline;
}

export interface SizeUpRound {
  reference: SizeUpCountry;
  target: SizeUpCountry;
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

/** Names that take `the` inside a sentence. */
const WITH_THE: ReadonlySet<string> = new Set(["ARE", "CAF", "COG", "DOM", "GBR", "GMB", "NLD", "USA"]);

/** `the United States`, `Germany`: a country's name inside a sentence. */
export function calledName(iso3: string, name: string): string {
  return WITH_THE.has(iso3) ? `the ${name}` : name;
}

/** `The United States` at the start of a sentence. */
export function sentenceStart(called: string): string {
  return called.charAt(0).toUpperCase() + called.slice(1);
}

/** The guessed area for a slider step. */
export function areaForStep(reference: number, step: number): number {
  return reference * 2 ** (step / STEPS_PER_DOUBLING);
}

/** The exact (fractional) slider position of the truth. */
export function truthStep(referenceArea: number, targetArea: number): number {
  return STEPS_PER_DOUBLING * Math.log2(targetArea / referenceArea);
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

/** Lock the round on screen at `step`; the reveal stays until `next`. */
export function lock(state: SizeUpState, step: number): SizeUpState {
  if (state.phase !== "sizing" || !Number.isInteger(step) || step < -SLIDER_STEPS || step > SLIDER_STEPS) return state;
  const round = state.rounds[state.current];
  if (!round) return state;
  const points = pointsFor(areaForStep(round.reference.area, step), round.target.area);
  const rounds = state.rounds.slice();
  rounds[state.current] = { ...round, guess: step, points };
  return { ...state, rounds, phase: "reveal", total: state.total + points * (ROUND_WEIGHTS[state.current] ?? 1) };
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

/**
 * `2.38 million km²`, `17.1 million km²`, `357,114 km²`. Millions carry three digits that count: at the slider's upper
 * end a size runs to hundreds of millions, and `547.14 million km²` would claim a care nobody has and run off a small
 * phone. Deterministic: no locale. The number and its unit are held together by no-break spaces, so no line of a
 * sentence starts with the unit.
 */
export function formatArea(km2: number): string {
  if (km2 >= 1_000_000) {
    const millions = km2 / 1_000_000;
    const digits = millions >= 100 ? 0 : millions >= 10 ? 1 : 2;
    const written = millions.toFixed(digits);
    return `${digits ? written.replace(/\.?0+$/, "") : written}\u00a0million\u00a0km²`;
  }
  return `${String(Math.round(km2)).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}\u00a0km²`;
}

/** `6.7`, `12`, `1.3`. */
export function formatTimes(ratio: number): string {
  return ratio >= 10 ? String(Math.round(ratio)) : ratio.toFixed(1).replace(/\.0$/, "");
}

/**
 * A size the slider states, `755,000 km²` for 755,087: three digits that count, as in the millions. It is a guess, and
 * six digits would claim to know it to the kilometre. An official area keeps all of its digits (formatArea).
 */
export function formatGuess(km2: number): string {
  if (!(km2 >= 1000)) return formatArea(km2);
  const unit = 10 ** (Math.floor(Math.log10(km2)) - 2);
  return formatArea(Math.round(km2 / unit) * unit);
}

/**
 * What a slider step says of the first country, without naming it: `about 2.4 times`, `about 35% of`, `about the size
 * of`. A share is written like a number of times, with two digits that count: whole from ten percent, one decimal
 * under it (`about 6.3% of`). Written whole, the last doubling of the slider would read `about 4% of` for fifteen
 * steps in a row, and two sizes of the form without JavaScript would carry the same words.
 */
export function guessRelation(step: number): string {
  const ratio = 2 ** (step / STEPS_PER_DOUBLING);
  if (ratio >= 0.95 && ratio <= 1.05) return "about the size of";
  if (ratio > 1) return `about ${formatTimes(ratio)} times`;
  return `about ${formatTimes(ratio * 100)}% of`;
}

/** The live line under the slider: `about 2.4 times Germany`, `about 35% of Germany`. */
export function guessLine(called: string, step: number): string {
  return `${guessRelation(step)} ${called}`;
}

/** `6.7 times`, the number held to its word by a no-break space so that no line of a sentence starts with "times". */
export function timesWord(ratio: number): string {
  return `${formatTimes(ratio)}\u00a0times`;
}

/** `the United Kingdom` with each article held to the word after it by a no-break space, so that no line of a sentence ends with "the". */
export function heldName(called: string): string {
  return called.replace(/\b(the) /gi, "$1\u00a0");
}

/** The one fact after the lock: `Algeria is 2.38 million km², 6.7 times Germany.` */
export function factLine(reference: { called: string; area: number }, target: { called: string; area: number }): string {
  const ratio = target.area / reference.area;
  const size = `${sentenceStart(heldName(target.called))} is ${formatArea(target.area)}`;
  return ratio >= 1 ? `${size}, ${timesWord(ratio)} ${heldName(reference.called)}.` : `${size}. ${sentenceStart(heldName(reference.called))} is ${timesWord(1 / ratio)} as big.`;
}

/**
 * The shape and arithmetic check for a saved Size Up run: five integer round points in 0..100,
 * the last doubled, summed into `total` = scoreRaw, maximum 600. Null when the run adds up.
 */
export function sizeUpShapeError(scoreRaw: number, scoreMax: number, resultJson: Record<string, unknown>): string | null {
  const points = resultJson.points;
  if (resultJson.v !== 1 || scoreMax !== MAX_SCORE) return "invalid_result";
  if (!Array.isArray(points) || points.length !== ROUNDS || points.some((p) => typeof p !== "number" || !Number.isInteger(p) || p < 0 || p > 100)) return "invalid_result";
  const total = points.reduce<number>((sum, p, i) => sum + (typeof p === "number" ? p : 0) * (ROUND_WEIGHTS[i] ?? 1), 0);
  if (resultJson.total !== total || scoreRaw !== total) return "score_mismatch";
  return null;
}

// --- the stage ---------------------------------------------------------------

/** How many km one unit of an outline stands for when the outline is drawn at `area` km². */
export function unitKm(area: number): number {
  return Math.sqrt(area) / OUTLINE_UNITS;
}

export interface StageLayout {
  /** Stage units per km, shared by both outlines. */
  scale: number;
  /** The ground line both outlines stand on. */
  ground: number;
  /** Centre x of the reference, and of the target column. */
  refX: number;
  targetX: number;
  /** The share of the stage width the reference's column takes, for the labels above it. */
  refShare: number;
}

/**
 * The size the view makes room for, as a slider step, when the sizes from `smallest` to `largest` are on the stage. While
 * they stay near the reference's size it is always the envelope, so nothing but the country itself changes under the
 * slider. A larger one makes the view pull back, by as much as it needs. A smaller one makes it move in, or a country a
 * tenth of the reference would be a few pixels in the corner of a stage that is kept free for a large one: from step
 * -STAGE_ENVELOPE_STEP on, the free room follows the slider down.
 */
export function viewStep(smallest: number, largest: number): number {
  return Math.max(largest, Math.min(STAGE_ENVELOPE_STEP, smallest + 2 * STAGE_ENVELOPE_STEP));
}

/**
 * One scale for both outlines: the reference at its true size and the target with the room viewStep gives the sizes from
 * `smallest` to `largest`: one size while the slider moves, the guess and the truth in a reveal. Every input is public
 * before the lock: the reference's area and box, the target's box in normalised units (its proportions, nothing else)
 * and a slider position. The target's true area is no argument, so the layout gives nothing away.
 */
export function stageLayout(referenceArea: number, reference: { w: number; h: number }, target: { w: number; h: number }, smallest: number, largest: number = smallest): StageLayout {
  const refU = unitKm(referenceArea);
  const fitU = unitKm(areaForStep(referenceArea, viewStep(smallest, largest)));
  // The reference's box in km, and the target's at the largest size that must fit.
  const rw = reference.w * refU;
  const rh = reference.h * refU;
  const tw = target.w * fitU;
  const th = target.h * fitU;
  const scale = Math.min((STAGE_W - 2 * STAGE_PAD - STAGE_GAP) / (rw + tw), (STAGE_H - 2 * STAGE_PAD) / Math.max(rh, th));
  const used = (rw + tw) * scale + STAGE_GAP;
  const left = (STAGE_W - used) / 2;
  const refWidth = rw * scale;
  return {
    scale,
    ground: STAGE_H - STAGE_PAD,
    refX: left + refWidth / 2,
    targetX: left + refWidth + STAGE_GAP + (tw * scale) / 2,
    refShare: (left + refWidth + STAGE_GAP / 2) / STAGE_W,
  };
}

/**
 * How large a pair is drawn: the share of the stage its two outline boxes cover at the opening, where both stand at
 * the reference's area. From the reference's area and the two boxes alone, as the layout: it says nothing about the
 * size to find.
 */
export function openingShare(reference: { area: number; outline: { w: number; h: number } }, target: { outline: { w: number; h: number } }): number {
  const layout = stageLayout(reference.area, reference.outline, target.outline, START_STEP);
  const unit = layout.scale * unitKm(areaForStep(reference.area, START_STEP));
  return ((reference.outline.w * reference.outline.h + target.outline.w * target.outline.h) * unit * unit) / (STAGE_W * STAGE_H);
}
