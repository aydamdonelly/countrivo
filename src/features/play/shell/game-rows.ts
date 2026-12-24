import type { BoardScore, BoardView, Cut } from "@/types/day";
import type { LiveScore } from "./types";

export type GameRow = { kind: "score"; key: string; row: Cut<BoardScore> }
  /** `gap`: how many rows of a long board stand between this one and the last one the server sent. */
  | { kind: "you"; key: string; rank: number | null; value: string | null; gap: number }
  | { kind: "missed"; count: number; more: boolean };

/**
 * The rows of a game's board: a running game takes its place among them, and those who never found the country share
 * one line. Pure: scripts/check-day-table.ts holds the places.
 */
export function rowsOf(board: BoardView, live: LiveScore | null | undefined): GameRow[] {
  const missed = (row: BoardScore) => row.display.startsWith("X");
  const lost = board.rows.filter(row => missed(row) && !row.you);
  const running = live && !board.rows.some(row => row.you) ? live : null, sort = running?.sort ?? null;
  // Whoever you have passed moves down one place: 5th with 9 points and 5th with 8 right below cannot both be true.
  const place = (row: Cut<BoardScore>): Cut<BoardScore> => sort !== null && row.rank !== null && row.sort < sort ? { ...row, rank: row.rank + 1 } : row;
  // A row is known by where it stands among the others, so it stays the same row while yours moves through them.
  const rows: GameRow[] = board.rows.filter(row => !missed(row) || row.you).map((row, index) => ({ kind: "score", key: `row-${index}`, row: place(row) }));
  if (running) {
    const at = sort === null ? -1 : board.rows.findIndex(row => row.sort <= sort);
    // A board the server has cut still says every result (`sorts`), so the place is right on a day with a thousand players.
    const ahead = sort === null ? null : (board.sorts ?? board.rows.map(row => row.sort)).filter(other => other > sort).length;
    // Until there is a result to show, the row holds a dash: a 0 would read as a result, and in Blind Pick as a perfect one.
    rows.splice(at < 0 || at > rows.length ? rows.length : at, 0, {
      kind: "you", key: "you", rank: ahead === null ? null : 1 + ahead, value: sort === null ? null : running.value,
      gap: board.sorts && ahead !== null && at < 0 ? Math.max(0, ahead - board.rows.length) : 0,
    });
  }
  if (lost.length) rows.push({ kind: "missed", count: lost.length, more: rows.some(row => row.kind === "score" && missed(row.row)) });
  return rows;
}
