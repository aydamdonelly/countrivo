import "server-only";

import { unstable_cache } from "next/cache";
import { after } from "next/server";
import { gameDatabase } from "./anonymous-identity";
import { CROWD_FORMATS, CROWD_PAGE_SIZE, collectCrowd, crowdFormatFor, crowdStanding, type CrowdCounts, type CrowdPage, type CrowdRun } from "./crowd-math";
import type { ResultContextBudget } from "@/lib/optional-result-context";
import type { CrowdStanding } from "@/types/server";

/** An entry is fresh for ten minutes. After that it is still served once more while it is read again. */
const REVALIDATE_SECONDS = 600;
/** One deadline for all pages of a read. A read that misses it fails and nothing is cached. */
const READ_DEADLINE_MS = 900;

interface ValueRow { score_sort_value: number | string | null }

/** Real devices only: simulated rivals live in countrivo_bot_runs and are never read here. */
async function readPage(slug: string, scoreMax: number, since: string | null, page: number, signal: AbortSignal): Promise<CrowdPage> {
  let query = gameDatabase().from("countrivo_runs").select("score_sort_value", page === 0 ? { count: "exact" } : {})
    .eq("game_slug", slug).eq("mode", "daily").eq("status", "complete").eq("score_max", scoreMax);
  if (since) query = query.gte("date_key", since);
  const { data, error, count } = await query.order("id", { ascending: false })
    .range(page * CROWD_PAGE_SIZE, (page + 1) * CROWD_PAGE_SIZE - 1).abortSignal(signal).returns<ValueRow[]>();
  if (error || !data) throw new Error("Crowd standing unavailable");
  // A row without a value is dropped by the tally. Number(null) would count it as 0: a perfect Blind Pick board, a GeoWordle miss.
  return { values: data.map(row => row.score_sort_value === null ? Number.NaN : Number(row.score_sort_value)), count };
}

async function readPopulation(slug: string, scoreMax: number, since: string | null): Promise<CrowdCounts> {
  const signal = AbortSignal.timeout(READ_DEADLINE_MS);
  return collectCrowd(page => readPage(slug, scoreMax, since, page, signal));
}

let cachedPopulation: typeof readPopulation | undefined;

/**
 * The whole population of one game and format as value counts, shared by every visitor.
 * It carries no leaderboard tag on purpose: every finished game and every published name
 * expires that tag, and a new run moves these numbers by a fraction of a percent.
 * The cached reader is built on first use, so importing this module asks nothing of the cache.
 */
async function readCrowd(slug: string, scoreMax: number, since: string | null): Promise<CrowdCounts> {
  cachedPopulation ??= unstable_cache(readPopulation, ["crowd-standing-v1"], { revalidate: REVALIDATE_SECONDS });
  return cachedPopulation(slug, scoreMax, since);
}

/**
 * Where a stored run stands among all real runs of its game. Undefined when there is nothing to show; never throws.
 * A read that fails leaves one line in the server log, so a lasting failure does not stay invisible.
 * Once the caller's `budget` has run out the result has gone out without the standing and the caller has
 * logged that (anonymous-runs.ts), so a failure that comes after it adds no second line for the same loss.
 */
export async function crowdStandingForRun(run: CrowdRun, budget?: ResultContextBudget): Promise<CrowdStanding | undefined> {
  const format = crowdFormatFor(run);
  if (!format) return undefined;
  try {
    return crowdStanding(format, await readCrowd(run.game_slug, format.scoreMax, format.since ?? null), Number(run.score_sort_value)) ?? undefined;
  } catch (error) {
    if (!budget || budget.active()) console.warn(`Crowd standing left out for ${run.game_slug}: the read failed (${error instanceof Error ? error.message : "unknown error"})`);
    return undefined;
  }
}

/**
 * Looks after one game's numbers once the response has been sent: after the page that opens a daily game
 * and after every move that does not end it. A fresh entry is left alone, a stale or a missing one is read
 * again here, where nobody waits. The move that ends the game then meets an entry that was fresh one move
 * ago: it carries a refresh itself only when the entry turns ten minutes old between those two moves.
 */
export function warmCrowdStanding(slug: string): void {
  const format = CROWD_FORMATS.get(slug);
  if (!format) return;
  const read = () => readCrowd(slug, format.scoreMax, format.since ?? null);
  try {
    // A missing entry is read here and now, and after a quiet spell that read can meet a cold table and miss its
    // deadline. Nobody waits here, so it gets one more try. A stale entry never rejects: the cache serves it and
    // reads it again by itself, and a failed refresh keeps the stale numbers until the next request asks.
    after(() => read().catch(read).then(() => undefined, () => undefined));
  } catch {
    // Outside a request there is no response to wait for, and nothing to warm.
  }
}
