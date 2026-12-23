/*
 * Size Up adapter: the dealer and the rules of src/lib/game-logic/size-up behind the generic
 * session layer (src/server/game-sessions.ts through src/server/estimate-sessions.ts).
 *
 * The module runs on the server for the daily board and for practice: it deals from the areas
 * and the outlines, replays the stored action log and builds the saved payload. No client
 * file imports it (scripts/check-estimate-graph.ts); the board talks to the server through
 * the actions of src/app/actions/estimate-session.ts and only ever sees the sanitized view.
 * The slider position is board state until the lock; only `lock` and `next` are actions.
 */
import { dateSeed } from "@/lib/daily-seed";
import { mulberry32 } from "@/lib/seeded-random";
import { shapesFingerprint, sizeUpEntries } from "@/lib/data/size-up";
import { REFERENCE_ISO3, createSizeUp } from "@/lib/game-logic/size-up/engine";
import { MAX_SCORE, ROUND_WEIGHTS, areaForStep, lock, next, pointsFor, roundPoints, type SizeUpState } from "@/lib/game-logic/size-up/rules";
import { buildSizeUpShare } from "@/lib/share/size-up";
import type { GameModule } from "@/games/types";
import { codec, type SizeUpAction } from "./codec";
import { pointsTone } from "./format";

/** Bump when the meaning of a logged action changes. What a seed deals and how a lock scores is read off the game itself (dealtText). */
const RULES_VERSION = 5;
/** Boards and locks enough to notice a dealer or a curve that changed: the smallest change of a rule tried so far moves one board in nine. */
const SAMPLE_BOARDS = 48;
const SAMPLE_STEP = 37;

/** What the dealer deals and a lock earns, over a few dozen seeds. */
function dealtText(): string {
  return Array.from({ length: SAMPLE_BOARDS }, (_, i) =>
    createSizeUp(mulberry32(i + 1)).rounds.map((r) => `${r.reference.iso3}${r.target.iso3}${pointsFor(areaForStep(r.reference.area, SAMPLE_STEP), r.target.area)}`).join(),
  ).join(";");
}

let contentVersion: number | null = null;
/**
 * The version of everything a practice ticket is replayed against: the rules as they play, the
 * areas, the reference list and the outlines. A deploy that changes any of them gives an open
 * practice board a fresh deal instead of a replay against another one. A safe integer of at
 * least 1, which is what a ticket accepts; daily and archived boards ignore it, their state is
 * the frozen snapshot. Taken once, when the first practice ticket asks for it.
 */
function versionOfContent(): number {
  contentVersion ??= 1 + (dateSeed(`${RULES_VERSION}:${JSON.stringify(sizeUpEntries)}:${JSON.stringify(REFERENCE_ISO3)}:${shapesFingerprint}:${dealtText()}`) % 2147483646);
  return contentVersion;
}

/** Round indices that scored under 50 (an ember pip). */
function misses(s: SizeUpState): number[] {
  return s.rounds.flatMap((r, i) => (r.points !== null && r.points < 50 ? [i] : []));
}

export const gameModule: GameModule<SizeUpState, SizeUpAction> = {
  slug: "size-up",
  get contentVersion() {
    return versionOfContent();
  },

  create(seed) {
    return createSizeUp(mulberry32(seed));
  },

  reduce(s, a) {
    if (a.t === "lock") return lock(s, a.s);
    if (a.t === "next") return next(s);
    return s;
  },

  codec,

  done: (s) => s.phase === "results",

  progress(s) {
    return {
      done: s.rounds.filter((r) => r.guess !== null).length,
      total: s.rounds.length,
      label: "score",
      value: String(s.total),
      extra: `of ${MAX_SCORE}`,
      misses: misses(s),
      // The pair being sized is current; during its reveal it is answered, so none is.
      current: s.phase === "sizing" ? s.current : null,
    };
  },

  // The board prints the points and the fact itself; the verdict only carries the tone.
  verdict(prev, nextState, a) {
    if (a.t !== "lock" || nextState === prev) return null;
    return { tone: pointsTone(nextState.rounds[nextState.current]?.points ?? 0), text: "" };
  },

  payload(s, ctx) {
    const points = roundPoints(s);
    return {
      gameSlug: "size-up",
      mode: ctx.mode,
      dateKey: ctx.dateKey,
      scoreRaw: s.total,
      scoreMax: MAX_SCORE,
      scoreSortValue: s.total,
      scoreDisplay: `${s.total} of ${MAX_SCORE}`,
      resultJson: {
        v: 1,
        total: s.total,
        points,
        weights: ROUND_WEIGHTS.slice(0, points.length),
        guesses: s.rounds.map((r) => r.guess),
        references: s.rounds.map((r) => r.reference.iso3),
        targets: s.rounds.map((r) => r.target.iso3),
        // From the board that was dealt, not from today's data file: the run page states the true relation from these two.
        areas: s.rounds.map((r) => r.target.area),
        referenceAreas: s.rounds.map((r) => r.reference.area),
      },
      startedAt: ctx.startedAt,
    };
  },

  scoreLabel: (s) => `${s.total} of ${MAX_SCORE}`,

  share: (s, ctx) => buildSizeUpShare({ total: s.total, max: MAX_SCORE, practice: ctx.mode === "practice", points: roundPoints(s) }, ctx.dateKey),

  // The board binds Enter itself and prints this line under its button on desktop.
  keyHint: "Arrows size, Shift for steps of ten, Enter locks",
  keepBoardOnResult: false,
  submits: true,
};
