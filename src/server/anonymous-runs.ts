import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { unstable_cache, updateTag } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { gameDatabase, readDeviceId, verifyValue } from "./anonymous-identity";
import type { CrowdStanding, DailySummary, LeaderboardEntry, RunDetail, ServerGameRun } from "@/types/server";
import { getTodayDateKey } from "@/lib/daily-seed";
import { getCountryByIso3 } from "@/lib/data/countries";
import { getArchivedBoard } from "./board-snapshots";
import { getEdition } from "./edition";
import { guestFlagIso2, isGuestName } from "@/lib/guest-flag";
import { challengeUrlForRun } from "./challenges";
import { resultLeaderboardWindow } from "@/lib/result-leaderboard";
import { getGameBySlug } from "@/lib/data/games";
import { optionalResultContext, type ResultContextBudget } from "@/lib/optional-result-context";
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

export const LEADERBOARD_TAG = "anonymous-leaderboards";
export function invalidateAnonymousLeaderboards(): void { updateTag(LEADERBOARD_TAG); }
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
        rankDaily: Number(row.rank_daily), percentile: Number(board.count) >= 20 ? Number(row.percentile) : 0,
      })) };
  } catch { return unavailableBoard(); }
}

export async function anonymousLeaderboard(slug: string, dateKey: string, limit = 50): Promise<LeaderboardEntry[]> {
  return (await anonymousBoard(slug, dateKey)).entries.slice(0, Math.min(500, Math.max(1, limit)));
}

export async function anonymousSummary(slug: string, dateKey: string): Promise<DailySummary> {
  const board = await anonymousBoard(slug, dateKey);
  return { playerCount: board.playerCount, avgScore: board.averageScore,
    topScoreRaw: board.entries[0]?.scoreRaw ?? null, topScoreDisplay: board.entries[0]?.scoreDisplay ?? null };
}

/** The public scores share a cache; device-specific hidden publishers never do. */
export const blockedLeaderboardRuns = cache(async (slug: string, dateKey: string, edition: string, budget?: ResultContextBudget): Promise<{ ids: number[]; enabled: boolean }> => {
  const flag = (await cookies()).get("cv_blocks")?.value;
  if (budget && !budget.active()) throw new Error("Leaderboard context expired");
  if (!flag || verifyValue(flag) !== "enabled") return { ids: [], enabled: false };
  const device = await readDeviceId();
  if (budget && !budget.active()) throw new Error("Leaderboard context expired");
  if (!device) return { ids: [], enabled: false };
  const { data, error } = await gameDatabase().rpc("countrivo_blocked_names", { p_viewer: device, p_slug: slug, p_day: dateKey, p_edition: edition })
    .abortSignal(AbortSignal.timeout(6000)).returns<{ run_id: number }[]>();
  if (error) throw new Error("Your blocked-player settings could not be opened. Try again.");
  return { ids: (Array.isArray(data) ? data : []).map(row => row.run_id), enabled: true };
});

export interface RunProjectionOptions {
  includeLeaderboard?: boolean; includeChallenge?: boolean; includeCrowd?: boolean;
  /**
   * False for a reader that shows a run's rank and none of the rows around it (the page of one run). The rows
   * are the only part a viewer's block list changes, so that list is then not read at all.
   */
  includeStandingRows?: boolean;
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

async function privateRankPreview(row: AnonymousRunRow, board: AnonymousBoard, budget: ResultContextBudget): Promise<ServerGameRun["rankPreview"]> {
  if (!budget.active() || !board.available || row.mode !== "daily" || row.status !== "complete" || row.display_name || row.moderation_hidden
    || row.archived || row.date_key !== getTodayDateKey() || row.score_sort_value === null) return undefined;
  const others = board.entries.filter(entry => entry.runId !== row.id);
  const namedCount = board.playerCount - (others.length < board.entries.length ? 1 : 0);
  if (others.length >= namedCount || others.some(entry => entry.scoreSortValue <= Number(row.score_sort_value))) {
    return { rank: 1 + others.filter(entry => entry.scoreSortValue > Number(row.score_sort_value)).length, playerCount: namedCount + 1 };
  }
  // The public page is capped at 500 rows. Count strictly better scores rather than inventing a lower rank.
  try {
    const { count, error } = await gameDatabase().from("countrivo_leaderboard").select("id", { count: "exact", head: true })
      .eq("game_slug", row.game_slug).eq("date_key", row.date_key).eq("edition", row.edition)
      .neq("id", row.id).gt("score_sort_value", row.score_sort_value).abortSignal(AbortSignal.timeout(6000));
    return !error && count !== null && count <= namedCount ? { rank: count + 1, playerCount: namedCount + 1 } : undefined;
  } catch { return undefined; }
}

interface RunResultContext {
  board: AnonymousBoard | null;
  mine?: LeaderboardEntry;
  rankPreview?: ServerGameRun["rankPreview"];
  leaderboard?: ServerGameRun["leaderboard"];
  challengeUrl?: string;
}

const NO_BLOCKS: { ids: number[]; enabled: boolean } = { ids: [], enabled: false };

async function resultStanding(row: AnonymousRunRow, slug: string, day: string, budget: ResultContextBudget, fallback: RunResultContext, rows = true): Promise<RunResultContext> {
  const edition = row.mode === "practice" ? await getEdition() : row.edition;
  if (!budget.active()) return fallback;
  const [loaded, blocked] = await Promise.all([
    (async () => {
      let board = await anonymousBoard(slug, day, { edition, budget });
      if (!budget.active() || !board.available) return null;
      if (row.mode === "daily" && row.display_name && !row.moderation_hidden && !board.entries.some(entry => entry.runId === row.id)) {
        board = await anonymousBoard(row.game_slug, row.date_key, { edition: row.edition, ownRunId: row.id, budget });
      }
      if (!budget.active() || !board.available) return null;
      const rankPreview = await privateRankPreview(row, board, budget);
      return { board, rankPreview };
    })(),
    rows ? blockedLeaderboardRuns(slug, day, edition, budget) : NO_BLOCKS,
  ]);
  if (!loaded || !budget.active()) return fallback;
  const board = loaded.board;
  if (!rows) return { ...fallback, board, mine: board.entries.find(entry => entry.runId === row.id), rankPreview: loaded.rankPreview };
  const visible = board.entries.filter(entry => !blocked.ids.includes(entry.runId));
  const window = row.mode === "daily" ? resultLeaderboardWindow(visible, row.id, Number(row.score_sort_value ?? 0), board.playerCount) : {
    entries: visible.slice(0, 3).map(entry => ({ runId: entry.runId, displayName: entry.displayName, scoreDisplay: entry.scoreDisplay, scoreSortValue: entry.scoreSortValue, rank: entry.rankDaily, countryCode: entry.countryCode ?? null })), gapBeforeYou: false,
  };
  return { board, mine: board.entries.find(entry => entry.runId === row.id), rankPreview: loaded.rankPreview,
    leaderboard: { available: true, entries: window.entries, playerCount: board.playerCount, gameSlug: slug, dateKey: day, gapBeforeYou: window.gapBeforeYou } };
}

export async function mapAnonymousRun(row: AnonymousRunRow, options: RunProjectionOptions = {}): Promise<ServerGameRun> {
  const standingSlug = getGameBySlug(row.game_slug)?.availableModes.includes("daily") ? row.game_slug : "country-draft";
  const standingDay = row.mode === "practice" ? getTodayDateKey() : row.date_key;
  const fallback: RunResultContext = { board: null, leaderboard: options.includeLeaderboard === false ? undefined : {
    available: false, entries: [], playerCount: 0, gameSlug: standingSlug, dateKey: standingDay,
  } };
  // Lean projections (home) skip it with the leaderboard; only a finished daily run has a crowd to stand in.
  const wantsCrowd = options.includeCrowd !== false && options.includeLeaderboard !== false && row.mode === "daily" && row.status === "complete";
  const [context, crowd] = await Promise.all([
    optionalResultContext(async budget => {
      const [standing, challengeUrl] = await Promise.all([
        options.includeLeaderboard === false ? Promise.resolve(fallback) : resultStanding(row, standingSlug, standingDay, budget, fallback, options.includeStandingRows !== false),
        options.includeChallenge === false ? undefined : challengeUrlForRun(row).catch(() => undefined),
      ]);
      return { ...standing, challengeUrl };
    }, fallback),
    wantsCrowd ? crowdWithinBudget(row) : undefined,
  ]);
  const { board, mine, rankPreview, challengeUrl } = context;
  return {
    challengeUrl, displayName: row.display_name,
    id: row.id, gameSlug: row.game_slug, mode: row.mode, dailyDate: row.mode === "daily" ? row.date_key : null,
    scoreRaw: Number(row.score_raw ?? 0), scoreMax: Number(row.score_max ?? 0), scoreDisplay: row.score_display ?? "",
    scoreSortValue: Number(row.score_sort_value ?? 0), scoreNormalized: row.score_max ? Number(row.score_raw) / Number(row.score_max) : 0,
    rankDaily: mine?.rankDaily ?? null, percentile: board && board.playerCount >= 20 ? mine?.percentile ?? null : null, isPersonalBest: false,
    resultJson: row.result_json ?? {}, completedAt: row.completed_at ?? row.started_at,
    placeCountry: row.place_country_code, moderationHidden: row.moderation_hidden, dailyNameCount: board?.available ? board.playerCount : undefined,
    rankPreview,
    leaderboard: context.leaderboard,
    ...(crowd ? { crowd } : {}),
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

export async function getDeviceDailyRuns(dateKey: string, edition: string, options: RunProjectionOptions = {}): Promise<ServerGameRun[]> {
  // A list of the day's runs never shows the crowd block, so it never reads a population unless asked to.
  return Promise.all((await deviceDailyRows(dateKey, edition)).map(row => mapAnonymousRun(row, { includeCrowd: false, ...options })));
}

export interface DeviceOpenRun { game_slug: string; revision: number; started_at: string }

/** Home only needs status, never the private seed or answers from a live session. */
export async function deviceOpenRows(dateKey:string,edition:string):Promise<DeviceOpenRun[]> {
  return (await deviceDailySessionRows(dateKey,edition)).filter(row=>row.status==='open'&&row.revision>0)
    .map(({game_slug,revision,started_at})=>({game_slug,revision,started_at}));
}

export async function anonymousRunDetail(runId: number): Promise<RunDetail | null> {
  if (!Number.isSafeInteger(runId) || runId < 1) return null;
  const device = await readDeviceId();
  const { data: row } = await gameDatabase().from("countrivo_runs").select("*").eq("id", runId).eq("mode", "daily")
    .eq("status", "complete").maybeSingle<AnonymousRunRow>();
  if (!row || ((!row.display_name || row.moderation_hidden) && row.device_id !== device)) return null;
  if (row.device_id !== device && (await blockedLeaderboardRuns(row.game_slug, row.date_key, row.edition)).ids.includes(row.id)) return null;
  // The page of one run shows its rank and no rows of other players: nothing here depends on the viewer's block list,
  // which was read above when it decides whether this run may be opened at all.
  const run = await mapAnonymousRun(row, { includeCrowd: false, includeStandingRows: false });
  const maySeeAnswers = row.device_id === device || row.date_key < getTodayDateKey();
  return {runId:row.id,isOwn:row.device_id===device,userId:`run-${row.id}`,username:row.display_name??"Anonymous",displayName:row.display_name??"Anonymous",avatarUrl:null,
    gameSlug:row.game_slug,dailyDate:row.date_key,scoreRaw:run.scoreRaw,scoreMax:run.scoreMax,scoreDisplay:run.scoreDisplay,scoreSortValue:run.scoreSortValue,
    rankDaily:run.rankDaily,percentile:run.percentile,resultJson:maySeeAnswers?run.resultJson:null,seed:null,completedAt:run.completedAt};
}
