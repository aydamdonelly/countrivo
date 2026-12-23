/*
 * Flag Mixer adapter: the pure engine in src/lib/game-logic/flag-mixer behind the generic host.
 *
 * Practice only. The whole board is local, like Capital Quiz and Speed Flags: a finished run is
 * sent with its action log and replayed on the server from the ticket's seed before it is saved,
 * so the client never sends a score.
 */
import { mulberry32 } from "@/lib/seeded-random";
import { hslToRgb, packRgb } from "@/lib/game-logic/flag-mixer/colour";
import {
  MAX_SCORE,
  ROUND_WEIGHTS,
  createFlagMixer,
  lockMix,
  nextRound,
  targetOf,
  totalOf,
  type FlagMixerState,
} from "@/lib/game-logic/flag-mixer/engine";
import { buildFlagMixerShare } from "@/lib/share/flag-mixer";
import type { GameModule } from "@/games/types";
import { codec } from "./codec";
import { pointsTone } from "./format";

/** `lock` carries the three slider values; `next` closes the reveal. */
export type MixerAction = { t: "lock"; h: number; s: number; l: number } | { t: "next" };

export function totalScore(s: FlagMixerState): number {
  return totalOf(s.points);
}

export const gameModule: GameModule<FlagMixerState, MixerAction> = {
  slug: "flag-mixer",
  create(seed) {
    return createFlagMixer(mulberry32(seed));
  },
  reduce(s, a) {
    if (a.t === "lock") return lockMix(s, { h: a.h, s: a.s, l: a.l });
    if (a.t === "next") return nextRound(s);
    return s;
  },
  codec,
  done: (s) => s.phase === "results",
  progress(s) {
    return {
      done: s.points.filter((p) => p !== null).length,
      total: s.rounds.length,
      label: "score",
      value: String(totalScore(s)),
      extra: `of ${MAX_SCORE}`,
      // The flag being mixed is current; during its reveal it is answered, so none is.
      current: s.phase === "mixing" ? s.current : null,
    };
  },
  verdict(prev, next, a) {
    if (a.t !== "lock" || next === prev) return null;
    // The board prints the points and the difference itself; the verdict only carries the juice.
    return { tone: pointsTone(next.points[next.current] ?? 0), text: "" };
  },
  payload(s, ctx) {
    const total = totalScore(s);
    return {
      gameSlug: "flag-mixer",
      mode: ctx.mode,
      dateKey: ctx.dateKey,
      scoreRaw: total,
      scoreMax: MAX_SCORE,
      scoreSortValue: total,
      scoreDisplay: `${total} of ${MAX_SCORE}`,
      resultJson: {
        v: 1,
        total,
        points: s.points.map((p) => p ?? 0),
        flags: s.rounds.map((r) => r.iso3),
        slots: s.rounds.map((r) => r.slot),
        families: s.rounds.map((r) => r.family),
        guesses: s.guesses.map((g) => (g ? packRgb(hslToRgb(g)) : 0)),
        targets: s.rounds.map((r) => packRgb(targetOf(r))),
      },
      startedAt: ctx.startedAt,
    };
  },
  scoreLabel: (s) => `${totalScore(s)} of ${MAX_SCORE}`,
  share: (s) =>
    buildFlagMixerShare({
      total: totalScore(s),
      max: MAX_SCORE,
      rounds: s.rounds.map((r, i) => ({ family: r.family, points: s.points[i] ?? 0, weight: ROUND_WEIGHTS[i] ?? 1 })),
    }),
  // The board binds Enter itself: it holds the mix that a lock sends.
  keyHint: "Arrows mix, Shift for steps of ten, Enter locks",
  keepBoardOnResult: false,
  submits: true,
};
