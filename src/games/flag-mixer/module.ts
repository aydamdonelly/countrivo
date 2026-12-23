/*
 * Flag Mixer adapter: the dealer and the rules of src/lib/game-logic/flag-mixer behind the
 * generic session layer (src/server/game-sessions.ts through src/server/estimate-sessions.ts).
 *
 * The module runs on the server for the daily board and for practice: it deals from the flag
 * data, replays the stored action log and builds the saved payload. No client file imports
 * it (scripts/check-estimate-graph.ts); the board talks to the server through the actions of
 * src/app/actions/estimate-session.ts and only ever sees the sanitized view.
 */
import { dateSeed } from "@/lib/daily-seed";
import { mulberry32 } from "@/lib/seeded-random";
import { mixFlags } from "@/lib/data/flag-mixer";
import { hslToRgb, packRgb } from "@/lib/game-logic/flag-mixer/colour";
import { createFlagMixer } from "@/lib/game-logic/flag-mixer/engine";
import { MAX_SCORE, ROUND_WEIGHTS, lockMix, nextRound, targetOf, totalOf, type FlagMixerState } from "@/lib/game-logic/flag-mixer/rules";
import { buildFlagMixerShare } from "@/lib/share/flag-mixer";
import type { GameModule } from "@/games/types";
import { codec, type MixerAction } from "./codec";
import { pointsTone } from "./format";

/** Bump when rules.ts or the dealer changes what a seed deals or how a lock scores. */
const RULES_VERSION = 2;
/**
 * The version of everything a practice ticket is replayed against: the rules and the flag
 * data. A deploy that changes either gives an open practice board a fresh deal instead of a
 * replay against other data. A safe integer of at least 1, which is what a ticket accepts;
 * daily and archived boards ignore it, their state is the frozen snapshot.
 */
const CONTENT_VERSION = 1 + (dateSeed(`${RULES_VERSION}:${JSON.stringify(mixFlags)}`) % 2147483646);

export function totalScore(s: FlagMixerState): number {
  return totalOf(s.points);
}

export const gameModule: GameModule<FlagMixerState, MixerAction> = {
  slug: "flag-mixer",
  contentVersion: CONTENT_VERSION,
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
    // The board prints the points and the difference itself; the verdict only carries the tone.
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
        // From the palette the round was dealt with, not from today's data file.
        targets: s.rounds.map((r) => packRgb(targetOf(r))),
      },
      startedAt: ctx.startedAt,
    };
  },
  scoreLabel: (s) => `${totalScore(s)} of ${MAX_SCORE}`,
  share: (s, ctx) =>
    buildFlagMixerShare(
      {
        total: totalScore(s),
        max: MAX_SCORE,
        practice: ctx.mode === "practice",
        rounds: s.rounds.map((r, i) => ({ family: r.family, points: s.points[i] ?? 0, weight: ROUND_WEIGHTS[i] ?? 1 })),
      },
      ctx.dateKey,
    ),
  // The board binds Enter itself and prints this line under its button on desktop.
  keyHint: "Arrows mix, Shift for steps of ten, Enter locks",
  keepBoardOnResult: false,
  submits: true,
};
