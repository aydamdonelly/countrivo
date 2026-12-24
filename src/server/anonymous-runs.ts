import "server-only";

import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { gameDatabase, readDeviceId } from "./anonymous-identity";
import { blockedLeaderboardRuns, LEADERBOARD_TAG } from "./leaderboard-cache";
import { todayView } from "./day-table";
import type { CrowdStanding, DailySummary, LeaderboardEntry, RunDetail, ServerGameRun } from "@/types/server";
import { getTodayDateKey } from "@/lib/daily-seed";
import { scoredNothing } from "@/lib/day-table";
import { getCountryByIso3 } from "@/lib/data/countries";
import { getArchivedBoard } from "./board-snapshots";
import { getEdition } from "./edition";
import { guestFlagIso2, isGuestName } from "@/lib/guest-flag";
import { challengeUrlForRun } from "./challenges";
import { optionalResultContext, RESULT_CONTEXT_BUDGET_MS, type ResultContextBudget } from "@/lib/optional-result-context";
import { crowdStandingForRun } from "./crowd-standing";

export interface AnonymousRunRow {
  id: number;
  session_id: string;
  device_id: string;
  game_slug: string;
  mode: "daily" | "practice";
  date_key: string;
  edition: string;
  seed: number;
  status: "open" | "complete";
  action_log: string;
  revision: number;
  score_raw: number | null;
  score_max: number | null;
  score_sort_value: number | null;
  score_display: string | null;
  result_json: Record<string, unknown> | null;
  display_name: string | null;
  started_at: string;
  completed_at: string | null;
  archived: boolean;
  state_json: { practiceCountry?: string; practiceStat?: string; practiceRegion?: string; contentVersion?: number } | null;
  place_country_code: string | null;
  moderation_hidden: boolean;
}

interface PublicRow {
  id: number;
  display_name: string;
  score_raw: number;
  score_max: number;
  score_sort_value: number;
  score_display: string;
  completed_at: string;
  place_country_code: string | null;
  rank_daily: number;
  percentile: number;
}

interface CountryAverage { code: string; count: number; average: number; rank: number }
interface RankedBoard { count: number; average: number; entries: PublicRow[]; countries: CountryAverage[] }
export interface AnonymousBoard {
  entries: LeaderboardEntry[];
  playerCount: number;
  averageScore: number;
  countries: CountryAverage[];
  available: boolean;
}

const emptyBoard = (): RankedBoard => ({ count: 0, average: 0, entries: [], countries: [] });
const unavailableBoard = (): AnonymousBoard => ({ entries: [], playerCount: 0, averageScore: 0, countries: [], available: false });

const readLeaderboardRows = cache(unstable_cache(async (slug: string, dateKey: string, edition: string, ownRunId: number | null): Promise<RankedBoard | null> => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Leaderboard unavailable");
  const db = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await db.rpc("countrivo_ranked_board", { p_slug: slug, p_day: dateKey, p_edition: edition, p_limit: 500, p_run_id: ownRunId })
    .abortSignal(AbortSignal.timeout(6000)).returns<RankedBoard>();
  if (!error && data && "entries" in data) return data;
  if (error?.code !== "PGRST202" && error?.code !== "42883") throw error ?? new Error("Leaderboard unavailable");
  return null;
}, ["anonymous-ranked-board-v2"], { revalidate: 10, tags: [LEADERBOARD_TAG] }));

const readLegacyLeaderboardRows = cache(unstable_cache(async (slug: string, dateKey: string, edition: string): Promise<RankedBoard> => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Leaderboard unavailable");
  const db = createClient(url, key, { auth: { persistSession: false } });
  // A deployment may briefly overlap a schema rollout. Keep real scores visible, scoped to one edition.
  const fallback = await db.from("countrivo_leaderboard").select("*", { count: "exact" })
    .eq("game_slug", slug).eq("date_key", dateKey).eq("edition", edition)
    .order("score_sort_value", { ascending: false }).order("completed_at", { ascending: true }).order("id")
    .limit(500).abortSignal(AbortSignal.timeout(6000)).returns<Omit<PublicRow, "rank_daily" | "percentile">[]>();
  if (fallback.error) throw fallback.error;
  const rows = fallback.data ?? [], total = fallback.count ?? rows.length;
  return { count: total, average: 0, countries: [], entries: rows.map((row, index) => ({ ...row,
    rank_daily: index > 0 && rows[index - 1].score_sort_value === row.score_sort_value
      ? 1 + rows.findIndex(other => other.score_sort_value === row.score_sort_value) : index + 1,
    percentile: total === rows.length ? Math.round(100 * rows.filter(other => other.score_sort_value < row.score_sort_value).length / total) : 0,
  })) };
}, ["anonymous-legacy-board-v1"], { revalidate: 10, tags: [LEADERBOARD_TAG] }));

const leaderboardEdition = cache(async (slug: string, dateKey: string): Promise<string | null> =>
  dateKey === getTodayDateKey() ? getEdition() : (await getArchivedBoard(slug, dateKey))?.edition ?? null);

export async function anonymousBoard(slug: string, dateKey: string, options: { edition?: string; ownRunId?: number; budget?: ResultContextBudget } = {}): Promise<AnonymousBoard> {
  try {
    if (options.budget && !options.budget.active()) return unavailableBoard();
    const edition = options.edition ?? await leaderboardEdition(slug, dateKey);
    if (options.budget && !options.budget.active()) return unavailableBoard();
    let board = edition ? await readLeaderboardRows(slug, dateKey, edition, options.ownRunId ?? null) : emptyBoard();
    if (board === null) {
      if (!edition || (options.budget && !options.budget.active())) return unavailableBoard();
      board = await readLegacyLeaderboardRows(slug, dateKey, edition);
    }
    return { available: true, playerCount: Number(board.count), averageScore: Number(board.average), countries: board.countries,
      entries: board.entries.map(row => ({
        runId: row.id, userId: `run-${row.id}`, username: row.display_name, displayName: row.display_name, avatarUrl: null,
        scoreRaw: Number(row.score_raw), scoreMax: Number(row.score_max), scoreSortValue: Number(row.score_sort_value), scoreDisplay: row.score_display,
        countryCode: row.place_country_code ? getCountryByIso3(row.place_country_code)?.iso2 ?? null : isGuestName(row.display_name) ? guestFlagIso2(Number(row.id)) : null,
        rankDaily: scoredNothing(slug, Number(row.score_sort_value)) ? null : Number(row.rank_daily), percentile: Number(board.count) >= 20 ? Number(row.percentile) : 0,
      })) };
  } catch { return unavailableBoard(); }
}

export async function anonymousSummary(slug: string, dateKey: string): Promise<DailySummary> {
  const board = await anonymousBoard(slug, dateKey);
  return { playerCount: board.playerCount, avgScore: board.averageScore,
    topScoreRaw: board.entries[0]?.scoreRaw ?? null, topScoreDisplay: board.entries[0]?.scoreDisplay ?? null };
}

export interface RunProjectionOptions {
  /** False for a reader that shows the result and no place among today's players (home, the leaderboard page, You). */
  includeLeaderboard?: boolean;
  includeChallenge?: boolean;
  includeCrowd?: boolean;
  /** False for the page of one run: its place, and nothing of today's table. */
  includeDay?: boolean;
}

/**
 * The crowd standing gives up before the leaderboard budget does. A missing cache entry can hold a
 * result for these 600 ms at most; it can never move a result past the 900 ms the board reads may take.
 */
const CROWD_BUDGET_MS = 600;

/**
 * The crowd standing under that budget. When the result goes out without an answer of the read, the server log
 * gets one line while the request is still alive: a read that only ever comes back late would otherwise show as
 * a block that is missing for no visible reason. The answer travels in a wrapper, so "no answer" and "an answer
 * that says there is nothing to show" cannot be mixed up. A read that fails in time logs itself (crowd-standing.ts).
 */
async function crowdWithinBudget(row: AnonymousRunRow): Promise<CrowdStanding | undefined> {
  const answer = await optionalResultContext<{ crowd: CrowdStanding | undefined } | null>(
    async budget => ({ crowd: await crowdStandingForRun(row, budget) }), null, CROWD_BUDGET_MS);
  if (!answer) console.warn(`Crowd standing left out for ${row.game_slug}: the read outlasted the result's ${CROWD_BUDGET_MS} ms`);
  return answer?.crowd;
}

interface BoardPlace { rank: number | null; players: number }

/**
 * The place of a finished daily on the board of its game and day, asked of the board itself. A name that lies
 * below the 500 rows the board serves is read once more with the run in it.
 */
async function boardPlace(row: AnonymousRunRow, budget: ResultContextBudget): Promise<BoardPlace | null> {
  if (!budget.active()) return null;
  let board = await anonymousBoard(row.game_slug, row.date_key, { edition: row.edition, budget });
  if (!budget.active() || !board.available) return null;
  if (row.display_name && !row.moderation_hidden && !board.entries.some(entry => entry.runId === row.id)) {
    board = await anonymousBoard(row.game_slug, row.date_key, { edition: row.edition, ownRunId: row.id, budget });
    if (!budget.active() || !board.available) return null;
  }
  return { rank: board.entries.find(entry => entry.runId === row.id)?.rankDaily ?? null, players: board.playerCount };
}

/**
 * A stored run as a page shows it. For a daily of today the table of the day comes along (`day`): it holds the
 * place of this run, the rows around it and what the result did to the day, read fresh with this result in it.
 * Only a run that table does not hold (a hidden name, an earlier day, a table that could not be read) asks the
 * board of its game for its place, and both together never hold a result longer than one budget.
 */
export async function mapAnonymousRun(row: AnonymousRunRow, options: RunProjectionOptions = {}): Promise<ServerGameRun> {
  const finishedDaily = row.mode === "daily" && row.status === "complete";
  const wantsPlace = options.includeLeaderboard !== false && finishedDaily;
  // Lean projections (home) skip it with the place; only a finished daily run has a crowd to stand in.
  const wantsCrowd = options.includeCrowd !== false && wantsPlace;
  // Today's table is read fresh with this result in it. A result never waits for it longer than for its board.
  const wantsDay = wantsPlace && options.includeDay !== false && row.date_key === getTodayDateKey();
  const started = performance.now();
  /** What the reads above left of the one budget a result may wait. */
  const left = () => RESULT_CONTEXT_BUDGET_MS - (performance.now() - started);
  const [challengeUrl, crowd, day] = await Promise.all([
    options.includeChallenge === false ? undefined : optionalResultContext(() => challengeUrlForRun(row), undefined),
    wantsCrowd ? crowdWithinBudget(row) : undefined,
    wantsDay ? optionalResultContext(() => todayView(row.game_slug, row.device_id), undefined) : undefined,
  ]);
  const own = day?.available ? day.board?.rows.find(entry => entry.you) : undefined;
  const place: BoardPlace | null = own && day?.board ? { rank: own.rank, players: day.board.players }
    : wantsPlace && left() > 0 ? await optionalResultContext(budget => boardPlace(row, budget), null, left()) : null;
  return {
    challengeUrl, displayName: row.display_name,
    id: row.id, gameSlug: row.game_slug, mode: row.mode, dailyDate: row.mode === "daily" ? row.date_key : null,
    scoreRaw: Number(row.score_raw ?? 0), scoreMax: Number(row.score_max ?? 0), scoreDisplay: row.score_display ?? "",
    scoreSortValue: Number(row.score_sort_value ?? 0),
    rankDaily: place?.rank ?? null,
    resultJson: row.result_json ?? {}, completedAt: row.completed_at ?? row.started_at,
    placeCountry: row.place_country_code, moderationHidden: row.moderation_hidden, dailyNameCount: place?.players,
    ...(crowd ? { crowd } : {}),
    ...(day?.available ? { day } : {}),
  };
}

const readDeviceDailyRows=cache(async (id:string,dateKey:string,edition:string):Promise<AnonymousRunRow[]>=>{
  try {
    const { data } = await gameDatabase().from("countrivo_runs").select("*").eq("device_id", id)
      .eq("date_key", dateKey).eq("edition", edition).eq("mode", "daily")
      .abortSignal(AbortSignal.timeout(6000))
      .returns<AnonymousRunRow[]>();
    return data ?? [];
  } catch {
    return [];
  }
});

/** Private rows are deduplicated only inside this React request, never shared across devices. */
export async function deviceDailySessionRows(dateKey:string,edition:string):Promise<AnonymousRunRow[]> {
  const id=await readDeviceId();
  return id?readDeviceDailyRows(id,dateKey,edition):[];
}

export async function deviceDailyRows(dateKey: string, edition: string): Promise<AnonymousRunRow[]> {
  return (await deviceDailySessionRows(dateKey,edition)).filter(row=>row.status==='complete');
}

export async function anonymousRunDetail(runId: number): Promise<RunDetail | null> {
  if (!Number.isSafeInteger(runId) || runId < 1) return null;
  const device = await readDeviceId();
  const { data: row } = await gameDatabase().from("countrivo_runs").select("*").eq("id", runId).eq("mode", "daily")
    .eq("status", "complete").abortSignal(AbortSignal.timeout(6000)).maybeSingle<AnonymousRunRow>();
  if (!row || ((!row.display_name || row.moderation_hidden) && row.device_id !== device)) return null;
  if (row.device_id !== device && (await blockedLeaderboardRuns(row.game_slug, row.date_key, row.edition)).ids.includes(row.id)) return null;
  // The page of one run shows its place and no rows of other players.
  const run = await mapAnonymousRun(row, { includeCrowd: false, includeDay: false });
  const maySeeAnswers = row.device_id === device || row.date_key < getTodayDateKey();
  // A guest has no name here: the one in the table comes from the browser's identity and would tie its days together.
  const name = row.display_name && !isGuestName(row.display_name) ? row.display_name : "";
  return {runId:row.id,isOwn:row.device_id===device,userId:`run-${row.id}`,username:name,displayName:name,avatarUrl:null,
    gameSlug:row.game_slug,dailyDate:row.date_key,scoreRaw:run.scoreRaw,scoreMax:run.scoreMax,scoreDisplay:run.scoreDisplay,scoreSortValue:run.scoreSortValue,
    rankDaily:run.rankDaily,resultJson:maySeeAnswers?run.resultJson:null,seed:null,completedAt:run.completedAt};
}
