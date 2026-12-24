/*
 * This week's place: what a page gets to see. Every text is already in the reader's language. The name, the
 * coordinates and the story of a place are in a view only once the device has guessed or the week is over.
 */
import type { ClueState, WeekPhase } from "./week";

interface WeekClue {
  /** The day the clue belongs to. */
  dateKey: string;
  state: ClueState;
  /** Only an open clue carries its text. */
  text?: string;
}

/** A place told in full. */
export interface WeekReveal {
  weekKey: string;
  kind: string;
  name: string;
  /** The country or countries it lies in, in the reader's language. */
  countries: { iso2: string; name: string }[];
  lat: number;
  lon: number;
  /** Within this many km of the point a pin is on the spot: 25, more for a place that is wide. */
  spotKm: number;
  title: string;
  story: string;
  source: { label: string; url: string };
  clues: string[];
}

interface WeekBoardRow {
  rank: number;
  /** Null for a player without a name: "Guest". */
  name: string | null;
  iso2: string | null;
  km: number;
  you?: true;
}

/** The guesses of one week: how many, the nearest, and this device's own. */
export interface WeekBoard {
  count: number;
  /** Nearest first; the own row is in it even when it is not among the nearest. */
  rows: WeekBoardRow[];
  /** `rank` is null while the device has finished no daily of that week: its guess is told, but stands on no board yet. */
  you: { rank: number | null; km: number; lat: number; lon: number } | null;
}

export interface NextDaily { slug: string; title: string }

export interface WeekView {
  /** `running`: a place is on. `before`: the first week has not begun. `pause`: no place this week. */
  status: "running" | "before" | "pause";
  /** False when the device's games or the guesses could not be read. */
  available: boolean;
  dateKey: string;
  weekKey: string;
  /** 0 on Monday, 6 on Sunday. */
  dayIndex: number;
  phase: WeekPhase;
  /** The Monday the first place begins, while `status` is `before`. */
  startsOn?: string;
  clues: WeekClue[];
  held: number;
  /** Guesses made so far this week. */
  guessCount: number;
  /** This device's guess, with the board and the place it has earned by guessing. */
  board: WeekBoard | null;
  reveal: WeekReveal | null;
  /** The next daily of today this device has not finished. */
  next: NextDaily | null;
}

/** A week that is over: open for everybody. */
export interface PastWeek {
  reveal: WeekReveal;
  board: WeekBoard | null;
}

/** `busy`: this network has sent more guesses today than a school class makes. */
export type GuessRefusal = "early" | "closed" | "invalid" | "busy" | "unavailable";

export type GuessReply =
  | { ok: true; view: WeekView; /** A guess was already stored: this one changed nothing. */ already: boolean }
  | { ok: false; reason: GuessRefusal; /** The page as it stands now, when it can be read. */ view?: WeekView };
