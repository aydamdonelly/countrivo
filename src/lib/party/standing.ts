/*
 * Who is where in a room: the order of the lanes, the phase the clock is in, the best moment of a player.
 * Pure, and shared by the server (the podium) and the browser (the lanes between two answers of the server).
 */
import { GRACE_MS } from "./games";
import type { PartyMoment, PartyPlayerView, PartyView } from "./types";

/** Most right answers first; among equals whoever got there first, then whoever came into the room first. */
export function rankPlayers<T extends Pick<PartyPlayerView, "id" | "correct" | "reachedAt">>(players: readonly T[]): T[] {
  return [...players].sort((a, b) => b.correct - a.correct
    || (a.reachedAt ?? Number.MAX_SAFE_INTEGER) - (b.reachedAt ?? Number.MAX_SAFE_INTEGER) || a.id - b.id);
}

interface Lane<T> { player: T; place: number }

/**
 * The lanes a small screen has room for: the leaders, and always the reader's own lane. `more` counts the
 * players who are racing but not shown.
 */
export function lanesFor<T extends Pick<PartyPlayerView, "id" | "correct" | "reachedAt">>(players: readonly T[], meId: number, room: number): { lanes: Lane<T>[]; more: number } {
  const all = rankPlayers(players).map((player, index) => ({ player, place: index + 1 }));
  if (all.length <= room) return { lanes: all, more: 0 };
  const mine = all.find(lane => lane.player.id === meId);
  const lanes = !mine || mine.place <= room ? all.slice(0, room) : [...all.slice(0, room - 1), mine];
  return { lanes, more: all.length - lanes.length };
}

export type PartyPhase = "lobby" | "countdown" | "race" | "closing" | "podium";

/** `now` is server time (the browser's clock corrected by what the server last said). */
export function phaseOf(view: Pick<PartyView, "status" | "startsAt" | "endsAt">, now: number): PartyPhase {
  if (view.status === "lobby") return "lobby";
  if (view.status === "finished") return "podium";
  if (view.startsAt !== null && now < view.startsAt) return "countdown";
  if (view.endsAt !== null && now >= view.endsAt) return "closing";
  return "race";
}

/** When the server will have settled a race. */
export function settledAt(view: Pick<PartyView, "endsAt">): number | null {
  return view.endsAt === null ? null : view.endsAt + GRACE_MS;
}

/** The best thing in a round: no miss, else a run of right answers, else the fastest one. */
export function bestMoment(player: { correct: number; wrong: number; bestStreak: number; fastestMs: number | null }, what: string | null): PartyMoment | null {
  if (player.correct >= 5 && player.wrong === 0) return { kind: "clean", n: player.correct };
  if (player.bestStreak >= 4) return { kind: "streak", n: player.bestStreak };
  if (player.fastestMs !== null && player.correct > 0) return { kind: "fast", ms: player.fastestMs, what };
  return null;
}

/** `1:07`, `0:08`. */
export function clockText(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** The seconds of a fastest answer with one decimal, before the decimal mark of the language is set: `0.8`. */
export function secondsOf(ms: number): string {
  return (Math.max(100, ms) / 1000).toFixed(1);
}
