/*
 * What the two estimation games (Flag Mixer, Size Up) share with their one client host
 * (src/features/play/estimate-remote-host.tsx). Data-free: types and the bands of a round, so a
 * client file and a server file can both import it.
 */
import type { RoundMark } from "@/features/play/shell/types";
import type { ServerGameRun } from "@/types/server";

/** What the shared estimate host reads from a view, whatever the game. */
export interface EstimateViewBase {
  /** "results" ends the board, "reveal" shows a locked round; any other value is the open round. */
  phase: string;
  /** Points so far, from locked rounds only. */
  total: number;
  /** One row per locked round, with its points before a double counts. */
  history: readonly { points: number }[];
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
  /** The daily board of this ticket is over (midnight in Berlin passed, or the edition was rerolled). */
  closed?: boolean;
  /** The browser that asks is not the one that began the board: its cookie is gone. */
  lost?: boolean;
}

/** The bands the round marks, the review rows and the share squares use: 80 points and up is a hit, 50 and up is close. */
export function estimateMark(points: number): RoundMark {
  return points >= 80 ? "good" : points >= 50 ? "near" : "miss";
}
