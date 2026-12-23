/*
 * What the two estimation games (Flag Mixer, Size Up) share with their one client host
 * (src/features/play/estimate-remote-host.tsx). Data-free: types and one word list, so a
 * client file and a server file can both import it.
 */
import type { ServerGameRun } from "@/types/server";

/** What the shared estimate host reads from a view, whatever the game. */
export interface EstimateViewBase {
  /** "results" ends the board, "reveal" shows a locked round; any other value is the open round. */
  phase: string;
  /** Points so far, from locked rounds only. */
  total: number;
  /** One row per locked round. */
  history: readonly unknown[];
}

/** The reply of every estimate action. Structurally the SessionResponse of game-sessions.ts, declared here so a client file never imports from src/server. */
export interface EstimateResponse<V> {
  success: boolean;
  reset?: boolean;
  view: V;
  sessionToken: string;
  revision: number;
  run?: ServerGameRun;
  publishedName?: string | null;
  error?: string;
  /** Set by the estimate actions only: the daily board of this ticket is over (midnight Berlin passed, or the edition was rerolled). */
  closed?: boolean;
}

/** The word for one round's points in Flag Mixer. Size Up has a list of its own for its curve: `sizeWord` in src/games/size-up/format.ts. */
export function roundWord(points: number): string {
  return points >= 95 ? "Spot on" : points >= 80 ? "Very close" : points >= 50 ? "Close" : points >= 20 ? "Off" : "Far off";
}
