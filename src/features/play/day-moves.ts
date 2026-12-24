/*
 * What this browser has moved today: `day|slug` to the highest revision the server confirmed to it. It is
 * knowledge about pages (is the one in memory older than my last move?), not the state of a game, and it is
 * gone with a reload, when every page is new anyway. Only the browser writes here: the session hook after a
 * confirmed daily move. See day-fresh.tsx for what reads it.
 */
import { readDayStamp } from "./day-stamp";

const moved = new Map<string, number>();

/** A daily move was confirmed at this revision. */
export function noteDailyMove(dateKey: string, slug: string, revision: number): void {
  const key = `${dateKey}|${slug}`;
  if (revision > (moved.get(key) ?? 0)) moved.set(key, revision);
}

/** The boards of this day on which this browser is further than a page with this stamp shows. */
export function missingMoves(dateKey: string, stamp: string): string[] {
  const seen = readDayStamp(stamp);
  return [...moved].filter(([key, revision]) => key.startsWith(`${dateKey}|`) && (seen.get(key.slice(dateKey.length + 1)) ?? 0) < revision).map(([key]) => key);
}

/** The server was asked and does not know these moves: it is right. */
export function forgetMoves(keys: readonly string[]): void {
  for (const key of keys) moved.delete(key);
}
