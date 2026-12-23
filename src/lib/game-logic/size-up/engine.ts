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
 *   quarter and at most four times; no country appears twice on a board, so a country to size
 *   is never also printed with its area as a reference.
 * - A dealt country carries its outline, so the state is self-contained.
 *
 * Pure: every random draw comes from the injected `rng`.
 */
import { countries, sovereignIso3 } from "@/lib/data/public";
import { sizeUpEntries, sizeUpShape, type SizeUpEntry } from "@/lib/data/size-up";
import { seededShuffle } from "@/lib/seeded-random";
import { MAX_RATIO, MIN_RATIO, ROUNDS, calledName, type SizeUpCountry, type SizeUpRound, type SizeUpState } from "./rules";

/** Widely known states, from 41,000 km² to 17.1 million km², so every target has one in range. */
export const REFERENCE_ISO3: readonly string[] = [
  "NLD", "CHE", "IRL", "PRT", "GRC", "GBR", "ITA", "DEU", "JPN", "ESP", "FRA", "TUR",
  "EGY", "ZAF", "MEX", "ARG", "IND", "AUS", "BRA", "USA", "CHN", "CAN", "RUS",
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
  return { iso3: entry.iso3, iso2: meta.iso2, name: meta.displayName, called: calledName(entry.iso3, meta.displayName), slug: meta.slug, area: entry.area, outline: { d: shape.d, w: shape.w, h: shape.h } };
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

function pairable(reference: SizeUpCountry, target: SizeUpCountry): boolean {
  const ratio = target.area / reference.area;
  return ratio <= MAX_RATIO && ratio >= 1 / MAX_RATIO && (ratio >= MIN_RATIO || ratio <= 1 / MIN_RATIO);
}

export function createSizeUp(rng: () => number, options: SizeUpOptions = {}): SizeUpState {
  const pool = sizeUpPool(options.exclude);
  const references = pool.filter((c) => REFERENCE_ISO3.includes(c.iso3));
  const used = new Set<string>();
  const rounds: SizeUpRound[] = [];
  for (const target of seededShuffle(pool, rng)) {
    if (rounds.length >= ROUNDS) break;
    if (used.has(target.iso3)) continue;
    const fits = references.filter((r) => r.iso3 !== target.iso3 && !used.has(r.iso3) && pairable(r, target));
    if (!fits.length) continue;
    const reference = fits[Math.floor(rng() * fits.length)];
    used.add(target.iso3);
    used.add(reference.iso3);
    // Every round opens at equal area (START_STEP): no opening position is dealt, so none can say anything.
    rounds.push({ reference, target, guess: null, points: null });
  }
  if (rounds.length < ROUNDS) throw new Error("size-up: pool too small for a board");
  return { rounds, current: 0, phase: "sizing", total: 0 };
}
