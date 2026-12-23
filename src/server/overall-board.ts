import "server-only";

import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";
import { gameDatabase, readDeviceId } from "./anonymous-identity";
import { LEADERBOARD_TAG } from "./anonymous-runs";
import { getArchivedBoard } from "./board-snapshots";
import { getEdition } from "./edition";
import { getDailyGames } from "@/lib/data/games";
import { getCountryByIso3 } from "@/lib/data/countries";
import { getTodayDateKey } from "@/lib/daily-seed";
import { isGuestName } from "@/lib/guest-flag";

/** Points a daily board gives its winner; lower places get their share of it. */
export const OVERALL_POINTS_PER_GAME = 100;
export type OverallPeriod = "today" | "week";
const PAGE = 1000;
const MAX_ROWS = 50000;

export interface OverallEntry {
  /** A one-way tag of the device, never the device id itself. */
  key: string;
  name: string;
  countryIso2: string | null;
  points: number;
  games: number;
  rank: number;
}

export interface OverallBoard {
  available: boolean;
  period: OverallPeriod;
  from: string;
  to: string;
  entries: OverallEntry[];
  mineKey: string | null;
  /** Daily boards that existed in the period: a game that became a daily in the middle of a week counts from its first day. */
  boardCount: number;
}

interface RunRow {
  device_id: string;
  game_slug: string;
  date_key: string;
  edition: string;
  score_sort_value: number | string;
  display_name: string;
  place_country_code: string | null;
  completed_at: string;
}

function shift(dateKey: string, days: number): string {
  const day = new Date(`${dateKey}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

function deviceTag(deviceId: string): string {
  return createHash("sha256").update(`overall|${deviceId}`).digest("hex").slice(0, 16);
}

/** Place on one board, sharing it on equal scores: one more than the players strictly ahead. */
export function boardPoints(scores: readonly number[], score: number): number {
  const ahead = scores.filter(other => other > score).length;
  return Math.round(OVERALL_POINTS_PER_GAME * (scores.length - ahead) / scores.length);
}

async function editionFor(slug: string, dateKey: string, today: string): Promise<string | null> {
  if (dateKey === today) return getEdition();
  return (await getArchivedBoard(slug, dateKey))?.edition ?? null;
}

const readOverall = unstable_cache(async (from: string, to: string): Promise<Omit<OverallBoard, "period" | "mineKey"> | null> => {
  const today = getTodayDateKey();
  const slugs = getDailyGames().map(game => game.slug);
  const days: string[] = [];
  for (let day = from; day <= to; day = shift(day, 1)) days.push(day);
  const editions = new Map<string, string | null>();
  await Promise.all(slugs.flatMap(slug => days.map(async day => { editions.set(`${slug}|${day}`, await editionFor(slug, day, today)); })));

  // The API returns at most 1,000 rows a request, so read the period page by page.
  const data: RunRow[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data: page, error } = await gameDatabase().from("countrivo_runs")
      .select("device_id,game_slug,date_key,edition,score_sort_value,display_name,place_country_code,completed_at")
      .eq("mode", "daily").eq("status", "complete").eq("moderation_hidden", false).not("display_name", "is", null)
      .in("game_slug", slugs).gte("date_key", from).lte("date_key", to)
      .order("id").range(offset, offset + PAGE - 1).abortSignal(AbortSignal.timeout(8000)).returns<RunRow[]>();
    if (error || !page) return null;
    data.push(...page);
    if (page.length < PAGE || offset >= MAX_ROWS) break;
  }

  const rows = data.filter(row => editions.get(`${row.game_slug}|${row.date_key}`) === row.edition);
  const boards = new Map<string, number[]>();
  for (const row of rows) {
    const key = `${row.game_slug}|${row.date_key}`;
    const scores = boards.get(key) ?? [];
    scores.push(Number(row.score_sort_value));
    boards.set(key, scores);
  }

  const players = new Map<string, { name: string; place: string | null; at: string; points: number; games: number }>();
  // Places on each game board count every published player; only chosen names enter the overall board.
  for (const row of rows.filter(row => !isGuestName(row.display_name))) {
    const points = boardPoints(boards.get(`${row.game_slug}|${row.date_key}`) ?? [], Number(row.score_sort_value));
    const tag = deviceTag(row.device_id);
    const player = players.get(tag) ?? { name: row.display_name, place: row.place_country_code, at: row.completed_at, points: 0, games: 0 };
    // The newest published name and flag speak for the player.
    if (row.completed_at > player.at) { player.name = row.display_name; player.place = row.place_country_code; player.at = row.completed_at; }
    player.points += points;
    player.games += 1;
    players.set(tag, player);
  }

  const sorted = [...players.entries()].sort((a, b) => b[1].points - a[1].points || b[1].games - a[1].games || a[1].at.localeCompare(b[1].at));
  const entries = sorted.map(([key, player]) => ({
    key, name: player.name, points: player.points, games: player.games,
    countryIso2: player.place ? getCountryByIso3(player.place)?.iso2 ?? null : null,
    rank: 1 + sorted.filter(([, other]) => other.points > player.points).length,
  }));
  return { available: true, from, to, entries, boardCount: [...editions.values()].filter(edition => edition !== null).length };
  // v3 (22 December 2026): the cached object gained `boardCount`; a new key so none without it is served after the deploy.
}, ["overall-board-v3"], { revalidate: 60, tags: [LEADERBOARD_TAG] });

export async function overallBoard(period: OverallPeriod): Promise<OverallBoard> {
  const today = getTodayDateKey();
  const from = period === "week" ? shift(today, -6) : today;
  const device = await readDeviceId();
  const mineKey = device ? deviceTag(device) : null;
  try {
    const board = await readOverall(from, today);
    if (board) return { ...board, period, mineKey };
  } catch (err) {
    console.error("[overall] read failed", err);
  }
  return { available: false, period, from, to: today, entries: [], mineKey, boardCount: 0 };
}
