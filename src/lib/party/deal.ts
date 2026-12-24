/*
 * The questions of one round, dealt from the room's seed with the engines of the daily games. The same seed
 * gives the same questions in the same order, so every player of a room gets the same race and the server
 * can deal again whenever it needs one of them. Runs on the server only: a deal holds every right answer.
 * Pure: the random number comes in.
 */
import { createSprint } from "@/lib/game-logic/flag-quiz/sprint";
import { farEnough, statTable, type HoLCard } from "@/lib/game-logic/higher-or-lower/engine";
import { poolFor, questionFor } from "@/lib/game-logic/capital-quiz/engine";
import { seededShuffle } from "@/lib/seeded-random";
import { PARTY_RULES, type PartyKind } from "./games";
import { PARTY_STATS, type PartyStat } from "./values";

export type PartyQuestion =
  | { kind: "flags"; iso3: string; options: readonly string[]; correct: number }
  /** Option 0 is "higher", option 1 is "lower". */
  | { kind: "higher"; stat: PartyStat; left: HoLCard; right: HoLCard; correct: number }
  | { kind: "capitals"; iso3: string; iso2: string; country: string; options: readonly string[]; correct: number };

export interface PartyDeal {
  kind: PartyKind;
  questions: readonly PartyQuestion[];
  /** The right option of every question, in order. */
  key: readonly number[];
}

function dealFlags(rng: () => number, total: number): PartyQuestion[] {
  return createSprint(rng).flags.slice(0, total).map(flag => ({ kind: "flags", iso3: flag.iso3, options: flag.options, correct: flag.correctIndex }));
}

/**
 * How far apart two neighbours of the chain stand in the ranking, in turn: a room wants calls that somebody
 * at the table knows, not the coin flips the daily game ends on.
 */
const RANK_GAPS: readonly (readonly [number, number])[] = [[40, 120], [25, 70], [15, 45], [30, 90], [10, 30]];

function dealHigher(rng: () => number, total: number): PartyQuestion[] {
  const stat = PARTY_STATS[Math.min(PARTY_STATS.length - 1, Math.floor(rng() * PARTY_STATS.length))];
  const { cards } = statTable(stat);
  const chain: HoLCard[] = [cards[Math.min(cards.length - 1, Math.floor(rng() * cards.length))]];
  const used = new Set([chain[0].iso3]);
  let run = 0;
  let previous: boolean | null = null;
  while (chain.length <= total) {
    const from = chain[chain.length - 1];
    const [near, far] = RANK_GAPS[(chain.length - 1) % RANK_GAPS.length];
    const free = cards.filter(card => !used.has(card.iso3) && farEnough(card.value, from.value));
    const banded = free.filter(card => { const gap = Math.abs(card.rank - from.rank); return gap >= near && gap <= far; });
    let pool = banded.length ? banded : free;
    // Never four answers of the same kind in a row, where the ranking allows it.
    if (run >= 3) { const turn = pool.filter(card => (card.value > from.value) !== previous); if (turn.length) pool = turn; }
    if (!pool.length) break;
    const next = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
    const higher = next.value > from.value;
    run = higher === previous ? run + 1 : 1;
    previous = higher;
    used.add(next.iso3);
    chain.push(next);
  }
  return chain.slice(1).map((right, i) => ({ kind: "higher", stat, left: chain[i], right, correct: right.value > chain[i].value ? 0 : 1 }));
}

function dealCapitals(rng: () => number, total: number): PartyQuestion[] {
  // Countries with one capital only: a split capital needs a sentence of its own, and a sprint has no room for it.
  const pool = poolFor("world").filter(entry => entry.capitals.length === 1);
  return seededShuffle(pool, rng).slice(0, total).map(entry => {
    const question = questionFor(entry, rng);
    return { kind: "capitals", iso3: question.iso3, iso2: question.iso2, country: question.country, options: question.options, correct: question.correctIndex };
  });
}

export function dealParty(kind: PartyKind, rng: () => number): PartyDeal {
  const total = PARTY_RULES[kind].total;
  const questions = kind === "flags" ? dealFlags(rng, total) : kind === "higher" ? dealHigher(rng, total) : dealCapitals(rng, total);
  return { kind, questions, key: questions.map(question => question.correct) };
}
