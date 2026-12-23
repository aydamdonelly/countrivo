/**
 * Crowd standing, the pure part: which runs form one population, how a population is read
 * page by page, the buckets of the chart and the numbers the result card shows.
 * No database, no Next, no React, so scripts/check-crowd-standing.ts can run it as it is.
 */
import type { CrowdStanding } from "@/types/server";

/** One scoring format of one daily game: the runs that may be compared with each other. */
export interface CrowdFormat {
  /** The stored `score_max` of this format. A run with another maximum belongs to another format. */
  scoreMax: number;
  /** First Berlin day of the format, for a rule change that kept the maximum. Unused today. */
  since?: string;
  /** Buckets of `score_sort_value`, worst first: `floor((value - start) / step)`, held inside 0 and `buckets - 1`. */
  start: number;
  step: number;
  buckets: number;
  /** Captions under the first and the last bar. */
  low: string;
  high: string;
}

/** The stored fields of a run that decide its population. */
export interface CrowdRun {
  game_slug: string;
  mode: string;
  status: string;
  date_key: string;
  score_max: number | string | null;
  score_sort_value: number | string | null;
}

/** A population as value and run-count pairs, ascending by value. This is what the cache holds. */
export interface CrowdCounts {
  total: number;
  counts: [value: number, runs: number][];
}

/** One page of a population read; `count` is the size of the whole population. */
export interface CrowdPage {
  values: number[];
  count: number | null;
}

/** Below this many runs a percentage says nothing, so the block stays away. */
export const CROWD_MIN_RUNS = 50;
/** PostgREST returns at most 1,000 rows a request. */
export const CROWD_PAGE_SIZE = 1000;
/** Newest runs first, so a population beyond this cap is its most recent 20,000 runs. */
export const CROWD_MAX_PAGES = 20;
/** The shortest bar of a bucket that holds runs, and of the player's own bucket. */
const BAR_MIN = 6;
const BAR_MIN_YOU = 10;

/**
 * Every daily game's current format. `score_sort_value` is "higher is better" in every one
 * (GeoWordle stores 7 minus the guesses and 0 for a miss, Blind Pick stores minus the rank
 * places over the best fit), so one rule orders and buckets them all.
 * The steps come from the real distributions of 21 December 2026. Size Up and Flag Mixer had
 * no runs then: their cut (240 to 560 in steps of 40) is a first guess from measured lazy play
 * and the two par values, to be cut again from four weeks of real runs.
 * A changed maximum needs its entry updated; runs under the old maximum then leave the population.
 * Blind Pick's maximum is eight times the length of the sovereign list, so it moves with the board
 * size and also when that list grows or shrinks.
 * A rule change that keeps the maximum needs `since`, or moved rows as in GeoWordle's sort fix of
 * 25 November: nothing detects that case by itself.
 */
export const CROWD_FORMATS: ReadonlyMap<string, CrowdFormat> = new Map<string, CrowdFormat>([
  ["country-draft", { scoreMax: 195, start: 70, step: 10, buckets: 12, low: "Under 80", high: "180 or more" }],
  ["geo-wordle", { scoreMax: 6, start: 0, step: 1, buckets: 7, low: "Missed", high: "1 guess" }],
  ["higher-or-lower", { scoreMax: 13, start: 3, step: 1, buckets: 11, low: "3 or fewer", high: "13" }],
  ["pinpoint", { scoreMax: 1200, start: 200, step: 100, buckets: 11, low: "Under 300", high: "1,200" }],
  ["stat-guesser", { scoreMax: 600, start: 50, step: 50, buckets: 11, low: "Under 100", high: "550 or more" }],
  ["blind-pick", { scoreMax: 1560, start: -649, step: 50, buckets: 13, low: "+600 or more", high: "Under +50" }],
  ["flag-quiz", { scoreMax: 60, start: 2, step: 1, buckets: 14, low: "2 or fewer", high: "15 or more" }],
  ["size-up", { scoreMax: 600, start: 200, step: 40, buckets: 10, low: "Under 240", high: "560 or more" }],
  ["flag-mixer", { scoreMax: 600, start: 200, step: 40, buckets: 10, low: "Under 240", high: "560 or more" }],
]);

/** The format a stored run belongs to, or null when it has no population to stand in. */
export function crowdFormatFor(run: CrowdRun, formats: ReadonlyMap<string, CrowdFormat> = CROWD_FORMATS): CrowdFormat | null {
  if (run.mode !== "daily" || run.status !== "complete" || run.score_max === null || run.score_sort_value === null) return null;
  const format = formats.get(run.game_slug);
  if (!format || Number(run.score_max) !== format.scoreMax || !Number.isFinite(Number(run.score_sort_value))) return null;
  if (format.since && run.date_key < format.since) return null;
  return format;
}

export function tallyCrowd(values: readonly number[]): CrowdCounts {
  const tally = new Map<number, number>();
  let total = 0;
  for (const value of values) {
    if (!Number.isFinite(value)) continue;
    tally.set(value, (tally.get(value) ?? 0) + 1);
    total++;
  }
  return { total, counts: [...tally.entries()].sort((a, b) => a[0] - b[0]) };
}

/**
 * Reads a whole population: the first page says how many rows there are, the remaining pages
 * load together. A failed page or a short one rejects the whole read, so half a population is never used.
 */
export async function collectCrowd(fetchPage: (page: number) => Promise<CrowdPage>): Promise<CrowdCounts> {
  const first = await fetchPage(0);
  const count = first.count;
  if (count === null || !Number.isFinite(count)) throw new Error("Crowd standing: the row count is missing");
  const expected = Math.min(count, CROWD_MAX_PAGES * CROWD_PAGE_SIZE);
  const pages = Math.ceil(expected / CROWD_PAGE_SIZE);
  const rest = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, index) => fetchPage(index + 1)));
  const values = [first, ...rest].flatMap(page => page.values);
  // Fewer rows than counted: the row cap is not the one this paging assumes. No standing rather than a wrong one.
  if (values.length < Math.floor(0.99 * expected)) throw new Error("Crowd standing: the pages came back short");
  return tallyCrowd(values);
}

export function crowdBucket(format: CrowdFormat, value: number): number {
  return Math.min(format.buckets - 1, Math.max(0, Math.floor((value - format.start) / format.step)));
}

/** The numbers for the result card, or null when the population is too small to say anything. */
export function crowdStanding(format: CrowdFormat, crowd: CrowdCounts, value: number): CrowdStanding | null {
  if (crowd.total < CROWD_MIN_RUNS || !Number.isFinite(value)) return null;
  const buckets = new Array<number>(format.buckets).fill(0);
  let below = 0;
  let above = 0;
  for (const [score, runs] of crowd.counts) {
    buckets[crowdBucket(format, score)] += runs;
    if (score < value) below += runs;
    else if (score > value) above += runs;
  }
  const you = crowdBucket(format, value);
  const tallest = Math.max(1, ...buckets);
  // The cached population may be minutes older than this run, so its own bucket is never drawn empty.
  const bars = buckets.map((runs, index) => index === you ? Math.max(BAR_MIN_YOU, Math.round(100 * runs / tallest))
    : runs === 0 ? 0 : Math.max(BAR_MIN, Math.round(100 * runs / tallest)));
  return { total: crowd.total, percent: Math.min(99, Math.floor(100 * below / crowd.total)), top: above === 0, bars, you, low: format.low, high: format.high };
}
