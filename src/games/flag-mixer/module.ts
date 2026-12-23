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
import { distance, hslToRgb, packRgb, pointsFor } from "@/lib/game-logic/flag-mixer/colour";
import { createFlagMixer } from "@/lib/game-logic/flag-mixer/engine";
import { FAMILY_CENTRE, MAX_SCORE, ROUND_WEIGHTS, lockMix, nextRound, targetOf, totalOf, type FlagMixerState } from "@/lib/game-logic/flag-mixer/rules";
import { buildFlagMixerShare } from "@/lib/share/flag-mixer";
import type { GameModule } from "@/games/types";
import { codec, type MixerAction } from "./codec";
import { pointsTone } from "./format";

/** Bump when the meaning of a logged action changes. What a seed deals and how a lock scores is read off the game itself (dealtText). */
const RULES_VERSION = 3;
/** Boards enough to notice a dealer that changed, each flag answered with one plain shade to notice a changed curve. */
const SAMPLE_BOARDS = 48;

/** What the dealer deals and a lock earns, over a few dozen seeds. */
function dealtText(): string {
  return Array.from({ length: SAMPLE_BOARDS }, (_, i) =>
    createFlagMixer(mulberry32(i + 1)).rounds.map((r) => `${r.iso3}${r.slot}:${r.start.h},${r.start.s},${r.start.l}:${pointsFor(distance(hslToRgb({ h: FAMILY_CENTRE[r.family], s: 80, l: 45 }), targetOf(r)))}`).join(),
  ).join(";");
}

let contentVersion: number | null = null;
/**
 * The version of everything a practice ticket is replayed against: the rules as they play and
 * the flag data. A deploy that changes either gives an open practice board a fresh deal
 * instead of a replay against another one. A safe integer of at least 1, which is what a
 * ticket accepts; daily and archived boards ignore it, their state is the frozen snapshot.
 * Taken once, when the first practice ticket asks for it.
 */
function versionOfContent(): number {
  contentVersion ??= 1 + (dateSeed(`${RULES_VERSION}:${JSON.stringify(mixFlags)}:${dealtText()}`) % 2147483646);
  return contentVersion;
}

export function totalScore(s: FlagMixerState): number {
  return totalOf(s.points);
}

export const gameModule: GameModule<FlagMixerState, MixerAction> = {
  slug: "flag-mixer",
  get contentVersion() {
    return versionOfContent();
  },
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
