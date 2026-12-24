/*
 * All of today's results of one game on one line, one dot per player: the lowest result stands on the
 * left, the best on the right, in every game. Pure, so the first HTML already holds the final picture.
 */
import type { BoardView } from "@/types/day";

export interface StripDot {
  /** 0 to 1 along the line. */
  x: number;
  /** 0 on the line, 1 on top of another dot, and so on. */
  level: number;
  you: boolean;
}

export interface Strip {
  dots: StripDot[];
  /** The tallest pile. */
  levels: number;
  /** The stored score texts at both ends. */
  low: string;
  high: string;
}

/** Games whose results are small whole numbers: every value gets its own column. */
const STEPS: ReadonlySet<string> = new Set(["geo-wordle", "higher-or-lower", "flag-quiz"]);
const COLUMNS = 27;
/** With fewer results than this a line says nothing. */
export const STRIP_MIN = 4;
/** Above it, dots would melt into each other; the place alone says enough. */
const STRIP_MAX = 150;

export function scoreStrip(board: BoardView | null): Strip | null {
  if (!board || board.sorts || board.players < STRIP_MIN || board.players > STRIP_MAX) return null;
  const rows = board.rows, best = rows[0].sort, worst = rows[rows.length - 1].sort;
  const span = best - worst;
  const columns = STEPS.has(board.slug) ? Math.min(COLUMNS, Math.max(1, span + 1)) : COLUMNS;
  const column = (sort: number) => span ? Math.round((sort - worst) / span * (columns - 1)) : 0;
  const piles = new Map<number, number>();
  const place = (sort: number, you: boolean): StripDot => {
    const at = column(sort), level = piles.get(at) ?? 0;
    piles.set(at, level + 1);
    return { x: columns > 1 && span ? at / (columns - 1) : 0.5, level, you };
  };
  // Your own dot goes last, so it lies on top of its pile.
  const dots = [...rows].reverse().filter(row => !row.you).map(row => place(row.sort, false));
  const own = rows.find(row => row.you);
  if (own) dots.push(place(own.sort, true));
  return { dots, levels: Math.max(...piles.values()), low: rows[rows.length - 1].display, high: rows[0].display };
}
