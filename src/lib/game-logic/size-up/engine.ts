/*
 * Size Up dealer: the one file of the game that reads the areas and the outlines. The rules
 * (constants, state, scoring, wording, the stage layout) are in rules.ts and the shape of a
 * board that may leave the server in view.ts; both are data-free.
 *
 * Server only by convention: no client file may reach this file or the data it imports
 * (scripts/check-estimate-graph.ts on the sources, scripts/check-estimate-bundle.mjs on the
 * built chunks).
 *
 * - Pool: the current game pool (sovereignIso3) intersected with the outlines that
 *   scripts/build-size-up.mjs could draw honestly, minus an optional exclude list.
 * - Pairs: a target and a reference from the list below whose areas differ by at least a
 *   quarter and at most sixteen times; no country appears twice on a board, so a country to
 *   size is never also printed with its area as a reference.
 * - The direction of a pair is dealt, not left to the pool: one draw a round says whether the
 *   country to size should be the bigger or the smaller of the two, and the reference is picked
 *   evenly among the fitting ones on that side (among all of them when that side has none).
 *   Most countries are small, so without the draw two targets in three would be the smaller
 *   one and "smaller" would be the safe call before a look at the pair.
 * - A pair whose smaller country would be a speck at the true sizes is not dealt (trueSide).
 * - A dealt country carries its outline, so the state is self-contained.
 * - The last round counts double. A pair the stage draws small (rules.ts, DOUBLED_MIN_SHARE) is not dealt there:
 *   it changes places with the latest earlier pair that is drawn larger. The five pairs of a seed stay the same.
 *
 * Pure: every random draw comes from the injected `rng`.
 */
import { englishCountry } from "@/i18n/english";
import { countries, sovereignIso3 } from "@/lib/data/public";
import { sizeUpEntries, sizeUpShape, type SizeUpEntry } from "@/lib/data/size-up";
import { seededShuffle } from "@/lib/seeded-random";
import {
  DOUBLED_MIN_SHARE,
  MAX_RATIO,
  MIN_RATIO,
  ROUNDS,
  TRUE_MIN_SIDE,
  openingShare,
  stageLayout,
  truthStep,
  unitKm,
  type SizeUpCountry,
  type SizeUpRound,
  type SizeUpState,
} from "./rules";

/**
 * Widely known states, smallest first, from 30,700 km² to 17.1 million km², so every target has one in range. Most
 * countries are small, and a small one that should be the bigger of its pair needs a reference that is smaller still.
 * With four small references two boards in three showed the Netherlands or Switzerland; with nine none of them stands
 * on more than about a third of the boards (scripts/check-size-up.ts holds the shares).
 */
export const REFERENCE_ISO3: readonly string[] = [
  "BEL", "CHE", "NLD", "DNK", "IRL", "AUT", "PRT", "KOR", "ISL", "CUB", "GRC", "GBR", "NZL", "ITA", "DEU", "JPN",
  "SWE", "ESP", "FRA", "TUR", "EGY", "ZAF", "MEX", "SAU", "ARG", "IND", "AUS", "BRA", "USA", "CHN", "CAN", "RUS",
];

export interface SizeUpOptions {
  /** iso3 codes never dealt (a daily board's countries, for practice). */
  exclude?: readonly string[];
}

const META = new Map(countries.map((c) => [c.iso3, c]));

/** A playable country with its outline, or null when the country has no metadata or no shape. */
function toCountry(entry: SizeUpEntry): SizeUpCountry | null {
  const meta = META.get(entry.iso3);
  const shape = sizeUpShape(entry.iso3);
  if (!meta || !shape) return null;
  return { iso3: entry.iso3, iso2: meta.iso2, name: meta.displayName, called: englishCountry(entry.iso3, meta.displayName), slug: meta.slug, area: entry.area, outline: { d: shape.d, w: shape.w, h: shape.h } };
}

/** Every country a Size Up board may show: the game pool with an honest outline. */
export function sizeUpPool(exclude: readonly string[] = []): SizeUpCountry[] {
  const inPool = new Set(sovereignIso3);
  const out = new Set(exclude);
  return sizeUpEntries.flatMap((entry) => {
    if (!inPool.has(entry.iso3) || out.has(entry.iso3)) return [];
    const country = toCountry(entry);
    return country ? [country] : [];
  });
}

/** What the measure of a pair at its true sizes reads: an area, and the box of an outline. */
interface Sized {
  area: number;
  outline: { w: number; h: number };
}

/**
 * How small the smaller country of a pair is drawn when both stand at their true sizes: the longer side of its box in
 * stage units, in the layout a lock at the true size settles in (near the reference's size the one every round opens
 * in, beyond it the view moved in or pulled back). A small reference beside a long, thin country many times its size
 * comes out as a dozen pixels on a small phone, and so can a country to size that is a sixteenth of a reference with a
 * wide box.
 *
 * It reads the true area, so it lives with the dealer: the board never calls it, and no view holds its result.
 */
export function trueSide(reference: Sized, target: Sized): number {
  const layout = stageLayout(reference.area, reference.outline, target.outline, truthStep(reference.area, target.area));
  const side = (country: Sized) => Math.max(country.outline.w, country.outline.h) * layout.scale * unitKm(country.area);
  return Math.min(side(reference), side(target));
}

/** Whether the dealer may put `target` beside `reference`: the two areas far enough apart and not too far, and neither country a speck at the true sizes. */
export function pairable(reference: SizeUpCountry, target: SizeUpCountry): boolean {
  if (reference.iso3 === target.iso3) return false;
  const ratio = target.area / reference.area;
  return ratio <= MAX_RATIO && ratio >= 1 / MAX_RATIO && (ratio >= MIN_RATIO || ratio <= 1 / MIN_RATIO) && trueSide(reference, target) >= TRUE_MIN_SIDE;
}

export function createSizeUp(rng: () => number, options: SizeUpOptions = {}): SizeUpState {
  const pool = sizeUpPool(options.exclude);
  const references = pool.filter((c) => REFERENCE_ISO3.includes(c.iso3));
  const used = new Set<string>();
  const rounds: SizeUpRound[] = [];
  for (const target of seededShuffle(pool, rng)) {
    if (rounds.length >= ROUNDS) break;
    if (used.has(target.iso3)) continue;
    const fits = references.filter((r) => !used.has(r.iso3) && pairable(r, target));
    if (!fits.length) continue;
    // The direction first: should the country to size be the bigger one of the pair? Then a reference from that side.
    const bigger = rng() < 0.5;
    const side = fits.filter((r) => (target.area > r.area) === bigger);
    const from = side.length ? side : fits;
    const reference = from[Math.floor(rng() * from.length)];
    used.add(target.iso3);
    used.add(reference.iso3);
    // Every round opens at equal area (START_STEP): no opening position is dealt, so none can say anything.
    rounds.push({ reference, target, guess: null, points: null });
  }
  if (rounds.length < ROUNDS) throw new Error("size-up: pool too small for a board");
  // The round worth 200 points is not the one that is hardest to see. No random number is drawn for this.
  const small = (round: SizeUpRound) => openingShare(round.reference, round.target) < DOUBLED_MIN_SHARE;
  const last = rounds.length - 1;
  if (small(rounds[last])) {
    for (let i = last - 1; i >= 0; i -= 1) {
      if (small(rounds[i])) continue;
      [rounds[i], rounds[last]] = [rounds[last], rounds[i]];
      break;
    }
  }
  return { rounds, current: 0, phase: "sizing", total: 0 };
}
