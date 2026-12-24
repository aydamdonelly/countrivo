/** The day across all nine daily games: every player's points so far, and what each board looks like right now. */

export interface DayPlayer {
  /** The name chosen for the board; null for a player without one. */
  name: string | null;
  /** ISO 3166-1 alpha-2 of the flag on the row. */
  iso2: string | null;
  /** The sum of the points of every board played today. */
  points: number;
  /** One more than the players with strictly more points, so equal points share a place. */
  rank: number;
  /** Slugs of today's finished dailies in table order. */
  games: string[];
  /** The row of the device that asked. */
  you?: true;
}

/** One result on a board of today. Public: the leaderboard of the game lists the same. */
export interface BoardScore {
  name: string | null;
  iso2: string | null;
  /** The stored score text, English: `412 of 600`, `4/6`. Show it with `scoreText`. */
  display: string;
  /** The stored sort value; higher is better in every game. */
  sort: number;
  /** Null for a game that brought nothing: it stands on the board without a place. */
  rank: number | null;
  points: number;
  you?: true;
}

export interface DayTable {
  /** False when the boards could not be read: say so instead of showing an empty day. */
  available: boolean;
  dateKey: string;
  /** Everyone who finished at least one daily today, best first. */
  players: DayPlayer[];
  /** Every daily's board, best first, by slug. */
  boards: Readonly<Record<string, BoardScore[]>>;
  /** When the last of these games was finished, ISO. */
  lastAt: string | null;
}

/** Where one device stands, from the table. */
export interface DayStanding {
  /** Points so far; 0 before the first game. */
  points: number;
  rank: number | null;
  /** Players today, this one included. */
  of: number;
  games: string[];
}

/** A place within reach: `gain` more points than now put you alone on `rank`, ahead of `name`. */
export interface DayGoal {
  gain: number;
  rank: number;
  name: string | null;
  iso2: string | null;
}

/** What one game did to the day: the sum before and after it, and who fell behind. */
export interface DayClimb {
  before: number;
  after: number;
  gained: number;
  /** The place on the day's table before this game, null when it was the first one. */
  from: number | null;
  rank: number | null;
  /** The best of those passed, up to three, and how many there were in all. */
  passed: Pick<DayPlayer, "name" | "iso2">[];
  passedCount: number;
}

/** A row that knows how many rows were left out right before it. */
export type Cut<T> = T & { gap?: number };

/** One line about a daily: who played it today, who leads, and this device's own result. */
export interface GameLine {
  players: number;
  best: Pick<BoardScore, "name" | "iso2" | "display"> | null;
  you: Pick<BoardScore, "display" | "rank" | "points"> | null;
}

/** The board of the game on screen. */
export interface BoardView {
  slug: string;
  dateKey: string;
  players: number;
  /** Best first. Every result while the board is small, the leaders and the rows around you once it is not. */
  rows: Cut<BoardScore>[];
  /** Every sort value, best first, when `rows` is not the whole board. */
  sorts?: number[];
}

/** This week's place, as far as a day touches it: the clue a finished daily opened, or the guess that is due. */
export interface DayWeek {
  /** Monday to Thursday a clue a day, Friday to Sunday the one guess. */
  phase: "clues" | "guess";
  /** Clues this device holds this week, of four. */
  held: number;
  /** On a clue day, once a daily of today is finished: today's clue, counted from 1, in both languages. `fresh` while that daily is the only one of the day. */
  clue?: { number: number; fresh: boolean; text: Readonly<Record<"en" | "de", string>> };
  /** From Friday on: how far off this device's guess was, in km; null while it has not guessed. */
  guessKm?: number | null;
}

/** What a page shows of the day, cut to size. */
export interface DayView {
  available: boolean;
  dateKey: string;
  you: DayStanding;
  /** The leaders and the rows around you. */
  rows: Cut<DayPlayer>[];
  goals: DayGoal[];
  games: Readonly<Record<string, GameLine>>;
  /** Today's board of the game on screen, null on pages without one. */
  board: BoardView | null;
  /** What this device's result in that game did to the day. */
  climb: DayClimb | null;
  /** Yesterday's board of the same game, while hardly anyone has played today. */
  yesterday: BoardView | null;
  /** When the last of today's games was finished, ISO. */
  lastAt: string | null;
  /** This week's place for this device; absent in a week without one or when it could not be read. */
  week?: DayWeek;
}
