/*
 * What the three quick games (Higher or Lower, Flag Quiz, Stat Guesser) send to a browser. A view carries
 * data, not sentences: a country a player already sees comes with its name in the reader's language and its
 * codes, a value comes as a number, and each board writes its own lines from them in English or German.
 * A country, a value or an answer that is still to be found is never in a view.
 */
import type { HoLStat } from "@/lib/game-logic/higher-or-lower/stats";
import type { GuessStat } from "@/lib/game-logic/stat-guesser/anchors";
import type { Mode } from "@/ui/types";
import type { SeenCountry } from "./quick-words";

export type QuickSlug = "higher-or-lower" | "flag-quiz" | "stat-guesser";
/** `start` and `finish` belong to the Flag Quiz sprint: the server stamps their time on receipt. */
export type QuickAction = { t: "guess"; c: "higher" | "lower" } | { t: "answer"; i: number } | { t: "lock"; i: number } | { t: "next" } | { t: "start" } | { t: "finish" };

export interface QuickBase {
  kind: QuickSlug;
  mode: Mode;
  phase: "playing" | "reveal" | "finished";
  /** The round on screen, from 0. */
  round: number;
  total: number;
  /** Only the next unanswered challenge; never an unconfirmed result. */
  nextView?: QuickView;
}

export type HigherCall = "higher" | "lower";
/** A country of a pair with its value; the value of the asked country is null until the call is made. */
export interface HigherCard extends SeenCountry { value: number | null }
export interface HigherShown extends SeenCountry { value: number }
/** One call that is made and revealed. */
export interface HigherRow {
  left: HigherShown;
  right: HigherShown;
  call: HigherCall;
  ok: boolean;
  /** Daily points of this call: 0, 1 or 2. Practice is a streak and has none. */
  points: number;
  doubled: boolean;
}
export interface HigherQuickView extends QuickBase {
  kind: "higher-or-lower";
  stat: HoLStat;
  /** The year of the figures and who published them. */
  year: number;
  source: string;
  left: HigherShown;
  right: HigherCard;
  chosen: HigherCall | null;
  correct: boolean | null;
  doubled: boolean;
  /** Daily points and the streak, the call on screen included once it is revealed. */
  points: number;
  streak: number;
  /** Every revealed call, oldest first. */
  calls: HigherRow[];
}

/** One answered flag of the ten-flag quiz. */
export interface FlagRow {
  iso2: string;
  name: string;
  /** The name that was picked. */
  guess: string;
  correct: boolean;
  points: number;
  doubled: boolean;
}
/** The ten-flag quiz (boards frozen before the sprint, and the regional flag practice). */
export interface FlagQuickView extends QuickBase {
  kind: "flag-quiz";
  format?: "quiz";
  flagSrc: string;
  options: string[];
  picked: number | null;
  correctIndex: number | null;
  /** A line about a lookalike family, English only: boards of that time were written in English. */
  fact: string | null;
  source: string | null;
  doubled: boolean;
  points: number;
  max: number;
  rows: FlagRow[];
}

/** One flag the sprint showed, for the result list. Only sent once the run is over. */
export interface FlagSprintSeen {
  iso2: string;
  name: string;
  /** The picked name; null for the flag the clock ran out on. */
  guess: string | null;
  correct: boolean;
}

/**
 * The Flag Quiz sprint. While the clock runs the view carries only the flag on screen and its
 * four names: never a later flag, never the right answer. `deadline` and `serverNow` are server
 * epoch ms, so the client counts down from the server clock rather than its own.
 */
export interface FlagSprintView extends QuickBase {
  kind: "flag-quiz";
  format: "sprint";
  stage: "ready" | "running" | "finished";
  /** The opaque flag on screen; null before the start and after the end. */
  flagSrc: string | null;
  options: string[];
  correct: number;
  wrong: number;
  seconds: number;
  penaltySeconds: number;
  target: number;
  deadline: number | null;
  serverNow: number;
  /** The previous answer: right or wrong, whose flag it was, the right name, and the name in a sentence (`That was the Netherlands`). */
  last: { correct: boolean; iso2: string; answer: string; told: string } | null;
  seen: FlagSprintSeen[];
  /** This device has finished a sprint before: the ready screen says less. */
  known?: boolean;
}

export interface StatRuler { min: number; max: number; steps: number[]; coarse: number[]; kind: "magnitude" | "percent" }
export interface StatPlace extends SeenCountry { value: number }
/** One locked round of Stat Guesser. */
export interface StatRow {
  country: SeenCountry;
  stat: GuessStat;
  guess: number;
  actual: number;
  /** Points before the last round's double: 0 to 100. */
  points: number;
  doubled: boolean;
}
export interface StatQuickView extends QuickBase {
  kind: "stat-guesser";
  country: SeenCountry;
  stat: GuessStat;
  year: number | null;
  ruler: StatRuler;
  refs: StatPlace[];
  actualValue: number | null;
  guessValue: number | null;
  /** Points of the round on screen before a double, null until it is locked. */
  points: number | null;
  /** Countries close to the true value, once it is out. */
  context: SeenCountry[];
  doubled: boolean;
  /** Points so far, doubles counted. */
  sum: number;
  max: number;
  rows: StatRow[];
}
export type QuickView = HigherQuickView | FlagQuickView | FlagSprintView | StatQuickView;

export function isFlagSprint(view: QuickView): view is FlagSprintView {
  return view.kind === "flag-quiz" && view.format === "sprint";
}
