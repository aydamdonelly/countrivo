/*
 * Flag Mixer, the dealer. It is the one file of the game that reads the generated flag data
 * (src/data/flag-mixer.json through the loader), so only the server may import it: the daily
 * board is dealt from a server secret and practice boards are dealt on the server as well.
 * The rules, the state and the scoring live in rules.ts and the view in view.ts; both are
 * data-free and are what a client file imports. This file re-exports nothing from them on
 * purpose: a client file that reached for a constant through here would pull every palette,
 * which is every answer, into its chunk (scripts/check-estimate-graph.ts fails that).
 *
 * Pure: a board is a function of the injected RNG and the data file.
 */
import { mixFlag, mixFlags, type MixFlag } from "@/lib/data/flag-mixer";
import { unpackRgb, type MixFamily } from "./colour";
import { ROUNDS, startFor, type FlagMixerState, type MixerRound } from "./rules";

/** The tiers each round draws from: well-known flags in everyday shades first, unusual shades last. */
export const ROUND_TIERS: readonly (readonly number[])[] = [[1], [1, 2], [2, 3], [3, 4], [5]];

/** One colour of one flag that a round can ask for. */
export interface MixerCandidate {
  iso3: string;
  slot: number;
  family: MixFamily;
  tier: number;
}

export const CANDIDATES: readonly MixerCandidate[] = mixFlags.flatMap((flag) =>
  flag.slots.map((slot) => ({ iso3: flag.iso3, slot: slot.i, family: slot.family, tier: slot.tier })),
);

const POOLS: readonly (readonly MixerCandidate[])[] = ROUND_TIERS.map((tiers) => CANDIDATES.filter((c) => tiers.includes(c.tier)));

function flagOf(iso3: string): MixFlag {
  const flag = mixFlag(iso3);
  if (!flag) throw new Error(`flag-mixer: no flag ${iso3}`);
  return flag;
}

const NO_COUNTRIES: ReadonlySet<string> = new Set();

/**
 * Deals a board. Per round, in this order and with exactly three RNG calls: a country from the
 * round's tiers, one of its eligible colours, a start hue. A country appears once per board; a
 * colour family never comes twice in a row and at most twice per board while the pool allows.
 * `exclude` keeps countries off the board (a practice board beside a daily one).
 *
 * A dealt round is self-contained: it carries the flag's name, template and palette, so the
 * frozen snapshot of a daily board replays what was dealt even after the data file is rebuilt.
 */
export function createFlagMixer(rng: () => number, exclude: ReadonlySet<string> = NO_COUNTRIES): FlagMixerState {
  const used = new Set<string>(exclude);
  const dealt = new Map<MixFamily, number>();
  const rounds: MixerRound[] = [];
  for (let r = 0; r < ROUNDS; r += 1) {
    const pool = (POOLS[r] ?? []).filter((c) => !used.has(c.iso3));
    const previous = rounds[r - 1]?.family;
    const fresh = pool.filter((c) => c.family !== previous && (dealt.get(c.family) ?? 0) < 2);
    const spare = pool.filter((c) => (dealt.get(c.family) ?? 0) < 2);
    const from = fresh.length > 0 ? fresh : spare.length > 0 ? spare : pool;
    // The country first, then one of its colours: a flag with three eligible colours is not dealt three times as often.
    const countries = [...new Set(from.map((c) => c.iso3))];
    const iso3 = countries[Math.floor(rng() * countries.length)];
    const own = from.filter((c) => c.iso3 === iso3);
    const pick = own[Math.floor(rng() * own.length)];
    const hue = Math.floor(rng() * 360);
    if (!pick) throw new Error(`flag-mixer: no candidate for round ${r + 1}`);
    used.add(pick.iso3);
    dealt.set(pick.family, (dealt.get(pick.family) ?? 0) + 1);
    const flag = flagOf(pick.iso3);
    if (flag.palette[pick.slot] === undefined) throw new Error(`flag-mixer: ${pick.iso3} has no colour ${pick.slot}`);
    // The opening colour is built from the colours that stay on screen and never from the one to mix.
    const others = flag.palette.filter((_, i) => i !== pick.slot).map(unpackRgb);
    rounds.push({ iso3: flag.iso3, iso2: flag.iso2, name: flag.name, slot: pick.slot, family: pick.family, art: flag.art, palette: [...flag.palette], start: startFor(pick.family, others, hue) });
  }
  return { rounds, current: 0, phase: "mixing", guesses: rounds.map(() => null), points: rounds.map(() => null) };
}
