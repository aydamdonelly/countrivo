/*
 * Country Draft: the published model. Every number the game scores with lives here and
 * nowhere else; src/content/draft.ts prints these same values on the landing page, so a
 * player who reads that table is reading the engine.
 *
 * Five seats, eight archetypes, one fit value per pair. Nothing in the score is rolled:
 * two identical cabinets always score the same number.
 */

/** Rounds in a board, and seats in a cabinet. One appointment per round. */
export const ROUNDS = 5;

/** One appointment: a natural job fit plus the highest fame. */
export const MAX_FIT = 25;
export const MAX_FAME = 10;
export const MAX_SCORE = 195;

export const SEAT_NAMES = ["Leader", "Army", "Money", "Voice", "Science & ideas"] as const;

/**
 * FIT[archetype][seat]. Five seats, five naturals: the Chair wants a Sovereign, the Field
 * a Commander, the Purse a Financier, the Voice a Performer, the Desk a Builder. The last
 * three archetypes have no natural anywhere, which is what makes them the interesting
 * pick: never perfect, never dead. The five zeros each read as obvious once seen. A
 * Financier cannot take a hill, a Performer cannot draft a statute, a Builder cannot work
 * a crowd, a Firebrand cannot mind the money, an Outlaw cannot make a thing hold.
 */
export const FIT: readonly (readonly number[])[] = [
  [25, 12, 12, 6, 6],
  [12, 25, 6, 6, 12],
  [12, 0, 25, 6, 12],
  [6, 6, 6, 25, 0],
  [6, 12, 12, 0, 25],
  [18, 6, 0, 18, 6],
  [6, 18, 6, 12, 18],
  [6, 18, 18, 6, 0],
];

/** The five fit values in the player's language. */
const FIT_WORDS: readonly { points: number; word: string }[] = [
  { points: 25, word: "natural" },
  { points: 18, word: "strong" },
  { points: 12, word: "plausible" },
  { points: 6, word: "thin" },
  { points: 0, word: "no fit" },
];

/** Standing 1 to 5 in points; index 0 is unreachable and pays nothing. */
export const STANDING_POINTS: readonly number[] = [0, 0, 2, 5, 7, 10];

/** The three bonuses. None of them depends on the board; all three are decisions. */
export const BONUS_POINTS = { fullCabinet: 8, threeRegions: 6, acrossAges: 6 } as const;

type BandKey = "footnote" | "region" | "continent" | "most" | "whole";

/** The bands, highest first. The word is the grade; there is never a star or a colour. */
const BANDS: readonly { from: number; key: BandKey; word: string }[] = [
  { from: 160, key: "whole", word: "Almost the whole world." },
  { from: 120, key: "most", word: "Most of the map." },
  { from: 80, key: "continent", word: "A continent." },
  { from: 40, key: "region", word: "A region." },
  { from: 0, key: "footnote", word: "A footnote." },
];

export function fitWord(fit: number): string {
  return FIT_WORDS.find((f) => f.points === fit)?.word ?? "thin";
}

export function bandOf(score: number): { key: BandKey; word: string } {
  const b = BANDS.find((x) => score >= x.from) ?? BANDS[BANDS.length - 1];
  return { key: b.key, word: score >= MAX_SCORE ? "The whole world." : b.word };
}
