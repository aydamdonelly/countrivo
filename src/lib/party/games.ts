/*
 * The three games a room can play. Each is one sprint on a common clock: everybody gets the same questions
 * in the same order, answers as many as the clock allows, and a wrong answer makes that player wait.
 * A pause, not a shorter clock: the clock belongs to the whole room.
 *
 *   flags     60 s, a flag and four names. The default: a picture needs no reading, so a table of mixed
 *             ages and languages starts level, and the lanes move every second.
 *   higher    75 s, is the next country higher or lower on one number. Two answers only, so a wrong one
 *             costs four seconds: guessing blind is slower than thinking.
 *   capitals  90 s, a country and four cities. The slowest read, so the longest clock.
 *
 * Pure. The names of the kinds are stored in the room row; they are not game slugs of the daily table.
 */
export const PARTY_KINDS = ["flags", "higher", "capitals"] as const;
export type PartyKind = (typeof PARTY_KINDS)[number];

export function isPartyKind(value: unknown): value is PartyKind {
  return value === "flags" || value === "higher" || value === "capitals";
}

interface PartyRules {
  /** Length of a round. */
  seconds: number;
  /** How long a wrong answer makes the player wait. */
  lockMs: number;
  /** Questions dealt: more than anybody answers before the clock runs out. */
  total: number;
  /** The daily game whose colour and clay the board borrows. */
  game: "flag-quiz" | "higher-or-lower" | "capital-quiz";
  clay: string;
  frame: string;
}

export const PARTY_RULES: Readonly<Record<PartyKind, PartyRules>> = {
  flags: { seconds: 60, lockMs: 2000, total: 60, game: "flag-quiz", clay: "cl-05", frame: "rosette" },
  higher: { seconds: 75, lockMs: 4000, total: 80, game: "higher-or-lower", clay: "cl-04", frame: "level" },
  capitals: { seconds: 90, lockMs: 2000, total: 90, game: "capital-quiz", clay: "cl-24", frame: "afreu" },
};

export const DEFAULT_PARTY_KIND: PartyKind = "flags";
/** Seats in a room. */
export const PARTY_SEATS = 12;
/** From the host's press to the first question, first round and every later one. */
export const COUNTDOWN_MS = 5000;
/** The server settles a race this long after its clock, so an answer on its way still counts (the SQL holds the same value). */
export const GRACE_MS = 800;
