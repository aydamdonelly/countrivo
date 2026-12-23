/*
 * Size Up adapter: the pure engine in src/lib/game-logic/size-up.
 *
 * Practice only. The whole board is local, like Capital Quiz: a finished run is sent with its
 * log and replayed on the server from the ticket's seed before it is saved. The slider position
 * is board state until the lock; only `lock` and `next` are actions.
 */
import { mulberry32 } from "@/lib/seeded-random";
import {
  MAX_SCORE,
  ROUND_WEIGHTS,
  createSizeUp,
  lock,
  next,
  roundPoints,
  type SizeUpState,
} from "@/lib/game-logic/size-up/engine";
import { buildSizeUpShare } from "@/lib/share/size-up";
import type { GameModule } from "@/games/types";
import { codec } from "./codec";

export type { SizeUpState };
export type SizeUpAction = { t: "lock"; s: number } | { t: "next" };

/** Round indices that scored under 50 (an ember pip). */
function misses(s: SizeUpState): number[] {
  return s.rounds.flatMap((r, i) => (r.points !== null && r.points < 50 ? [i] : []));
}

export const gameModule: GameModule<SizeUpState, SizeUpAction> = {
  slug: "size-up",

  create(seed) {
    return createSizeUp(mulberry32(seed));
  },

  reduce(s, a) {
    switch (a.t) {
      case "lock":
        return lock(s, a.s);
      case "next":
        return next(s);
      default:
        return s;
    }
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
    };
  },

  // The board prints the points and the fact; the tone still drives the juice.
  verdict(prev, nextState, a) {
    if (a.t !== "lock" || nextState.phase !== "reveal" || prev.phase !== "sizing") return null;
    const points = nextState.rounds[nextState.current].points ?? 0;
    return { tone: points >= 80 ? "good" : points >= 50 ? "neutral" : "bad", text: "" };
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
        areas: s.rounds.map((r) => r.target.area),
      },
      startedAt: ctx.startedAt,
    };
  },

  scoreLabel: (s) => `${s.total} of ${MAX_SCORE}`,

  share: (s) => buildSizeUpShare({ total: s.total, max: MAX_SCORE, points: roundPoints(s) }),

  // The board binds its own keys: the slider owns the arrows, Enter locks in or goes on.
  keyHint: "Arrows size · Enter lock in",
  keepBoardOnResult: false,
  submits: true,
};
