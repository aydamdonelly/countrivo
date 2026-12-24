/* What a game tells the frame around it. The frame does everything else: chain, boards, name, next game. */
import type { ReactNode } from "react";

/** One round of the bar: how it went, or that it is still to come. */
export type RoundMark = "good" | "near" | "miss";

export interface Rounds {
  total: number;
  /** Rounds already decided. */
  done: number;
  /** Rounds that count double, by index: they stand taller from the first second. */
  doubled?: readonly number[];
  /** How the decided rounds went, by index. Without marks a decided round is simply done. */
  marks?: readonly RoundMark[];
  /** What the row of marks is called for a screen reader: `Pair 3 of 5`. */
  label: string;
}

export interface LiveScore {
  /** The running result as the bar prints it: `142`. */
  value: string;
  /** `of 600`, in the reader's language. */
  of?: string;
  /**
   * The stored sort value this result would get if the game ended here; higher is better in every game.
   * Null where a running result says nothing about the place yet (GeoWordle, Blind Pick).
   */
  sort: number | null;
}

export interface ResultStory {
  /** The game told as one moment: `Paraguay in 4`, `Belgium, 3% off`, `403 km short`. */
  headline: string;
  /** A flag or a small picture beside the headline. */
  mark?: ReactNode;
  /** One sentence under it. */
  line?: string;
  /** The result as a figure: `412` with `of 600`; left out where the headline already says it. */
  figure?: { value: string; of?: string };
  /** False when the game was lost: the clay object hangs its head. */
  won?: boolean;
  /** Nothing was left to gain: a perfect game of its kind. */
  full?: boolean;
  /** Beside the headline on a wide screen, below the board on a phone. */
  picture?: ReactNode;
  /** Every round with your answer and the right one, and the heading above it. */
  review?: { title: string; count?: string; body: ReactNode };
  /** Something true to take away: the story of the place. */
  story?: ReactNode;
  /** The text a share sends. */
  share: string;
  /** Anything a game wants to add below its answers. */
  more?: ReactNode;
}
