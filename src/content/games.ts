/**
 * Facts per game for the share cards (blueprint 7.3, 10.5): the one-line rule that becomes the
 * card's how-text and the three facts that become its chips.
 *
 * What a game page says below its board (heading, scoring, questions, in both languages) is in
 * src/lib/seo/game-copy.ts, titles and descriptions in src/lib/seo/game-metadata.ts, the three
 * steps in src/content/table.ts; nothing is written twice.
 */
import { SEAT_CHIPS } from "./draft";


interface GameContent {
  /** The one-line rule (blueprint 10.5): the landing card's how-text. */
  how: string;
  /** Three steps that replace the how-text on the card (blueprint 3.6 `steps`). */
  steps?: readonly [string, string, string];
  /** Three facts, rendered as the card's chips unless `chips` overrides them. */
  facts: readonly [string, string, string];
  /** The card's chips when the game's vocabulary is the better chip row (the five seats). */
  chips?: readonly string[];
}

const GAME_CONTENT: Record<string, GameContent> = {
  "country-draft": {
    how: "Choose a country, pick one of its people, then give them the job that fits their career. Job fit and fame earn the points.",
    steps: ["choose one of three countries", "pick a person and an open job", "seat them to reveal their points"],
    facts: ["5 rounds", "5 jobs", "out of 195"],
    chips: SEAT_CHIPS,
  },
  "blind-pick": {
    how: "Place eight countries on eight categories. Find the lowest total world rank. One undo.",
    steps: ["Countries arrive one by one", "#1 means the highest value", "use each category once for the lowest total rank"],
    facts: ["8 countries", "1 undo", "par +10"],
  },
  "higher-or-lower": {
    how: "Ten calls on one number. Is the next country higher or lower? A wrong call doesn't end it.",
    facts: ["10 calls", "1 stat a day", "par 9"],
  },
  "pinpoint": {
    how: "Five countries. Tap where they are.",
    steps: ["No borders, no labels.", "Closer taps score more.", "The last one counts double."],
    facts: ["5 countries", "Par 720", "About 2 minutes"],
  },
  "geo-wordle": {
    how: "Find the hidden country in six guesses.",
    steps: ["Guess any country.", "Follow distance and direction.", "Neighbours read 0 km."],
    facts: ["6 guesses", "Par 4", "About 2 minutes"],
  },
  "stat-guesser": {
    how: "Guess five numbers about the world.",
    facts: ["5 rounds", "Par 300", "About 2 minutes"],
  },
  "flag-quiz": {
    how: "Twenty seconds. Name as many flags as you can.",
    steps: ["Four names per flag. The clock starts when you press Start.", "A wrong answer costs two seconds.", "Everyone gets the same flags today. Most flags wins."],
    facts: ["20 seconds", "Par 8 flags", "4 names per flag"],
  },
  "size-up": {
    how: "Set the size of a country next to a well-known one, by eye, then see its true outline.",
    steps: ["Two countries start at the same size. The left one is real.", "Slide until the right one is as big as it really is.", "Lock in to see its true outline. The last counts double."],
    facts: ["5 countries", "Up to 100 each", "Last counts double"],
  },
  "capital-quiz": {
    how: "A country is named. Pick its capital from four cities, then see the answer.",
    steps: ["A country is named. Pick its capital from four cities.", "The right answer shows after every pick.", "Play the whole world or one continent."],
    facts: ["10 countries", "4 cities each", "World or one continent"],
  },
  "flag-mixer": {
    how: "One colour of a flag is swapped for a wrong one. Mix it back by eye, then see how close you were.",
    steps: ["One colour of the flag is wrong. Stripes mark it.", "Mix the right shade with three sliders.", "Lock in to see the real flag. The last flag counts double."],
    facts: ["5 flags", "Up to 100 a flag", "Last flag counts double"],
  },
  "speed-flags": {
    how: "Thirty seconds. Two names per flag. A wrong one costs 3 seconds.",
    facts: ["30 s", "2 options", "1 min"],
  },
};

export function getGameContent(slug: string): GameContent | null {
  return GAME_CONTENT[slug] ?? null;
}
