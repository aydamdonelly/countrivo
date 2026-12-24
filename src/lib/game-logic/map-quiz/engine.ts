/*
 * Map quiz: ten countries of one set are named one after the other and tapped on the map. A tap is right or
 * wrong at once; what was missed is asked once more when the ten are through. Pure: the set and the RNG are
 * handed in, so the same seed deals the same ten.
 */
import { seededShuffle } from "@/lib/seeded-random";

export const MAP_ROUNDS = 10;

/** The cookie that keeps a browser's best per set: `europe:8.world:5`. */
export const MAP_BEST_COOKIE = "cv_map_best";

type MapPhase = "ask" | "right" | "wrong" | "done";

export interface MapQuizState {
  /** The countries of this run, in the order they are asked. */
  targets: readonly string[];
  /** 1 is the run itself, 2 the second try at what was missed. */
  pass: 1 | 2;
  /** The countries of the pass that is running. */
  queue: readonly string[];
  at: number;
  phase: MapPhase;
  /** The country that was tapped when the answer was wrong. */
  tapped: string | null;
  /** Found at the first try: the score. */
  hits: readonly string[];
  /** Not found at the first try. */
  missed: readonly string[];
  /** Missed first, found at the second try. */
  fixed: readonly string[];
}

type MapQuizAction = { t: "tap"; iso3: string } | { t: "next" };

/** A run of at most ten countries out of `pool`; a smaller pool is asked whole. */
export function createMapQuiz(pool: readonly string[], rng: () => number): MapQuizState {
  const targets = seededShuffle([...new Set(pool)].sort(), rng).slice(0, MAP_ROUNDS);
  return { targets, pass: 1, queue: targets, at: 0, phase: targets.length ? "ask" : "done", tapped: null, hits: [], missed: [], fixed: [] };
}

/** The country that is being asked or was just answered. */
export function mapTarget(state: MapQuizState): string | null {
  return state.phase === "done" ? null : state.queue[state.at] ?? null;
}

export function reduceMapQuiz(state: MapQuizState, action: MapQuizAction): MapQuizState {
  const target = mapTarget(state);
  if (target === null) return state;
  if (action.t === "tap") {
    if (state.phase !== "ask") return state;
    const right = action.iso3 === target;
    if (state.pass === 1) return right ? { ...state, phase: "right", tapped: null, hits: [...state.hits, target] } : { ...state, phase: "wrong", tapped: action.iso3, missed: [...state.missed, target] };
    return right ? { ...state, phase: "right", tapped: null, fixed: [...state.fixed, target] } : { ...state, phase: "wrong", tapped: action.iso3 };
  }
  if (state.phase === "ask") return state;
  if (state.at + 1 < state.queue.length) return { ...state, at: state.at + 1, phase: "ask", tapped: null };
  if (state.pass === 1 && state.missed.length) return { ...state, pass: 2, queue: state.missed, at: 0, phase: "ask", tapped: null };
  return { ...state, phase: "done", tapped: null };
}

/** Countries found at the first try. */
export function mapScore(state: MapQuizState): number {
  return state.hits.length;
}

/** What stands behind the button after an answer. */
export function mapNextStep(state: MapQuizState): "next" | "retry" | "result" {
  if (state.at + 1 < state.queue.length) return "next";
  return state.pass === 1 && state.missed.length ? "retry" : "result";
}
