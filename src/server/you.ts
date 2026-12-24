import "server-only";

import { cache } from "react";
import { unstable_cache } from "next/cache";
import { getDailyGames } from "@/lib/data/games";
import { getTodayDateKey } from "@/lib/daily-seed";
import { isGuestName } from "@/lib/guest-flag";
import type { DevicePlace, DeviceRun } from "@/lib/you-stats";
import { gameDatabase, readDeviceId } from "./anonymous-identity";

/*
 * What the page "You" and the archive know about one device: its finished dailies, straight from the
 * runs. Nothing here comes from a cookie of the browser, so a device that took over another one's
 * identity sees that one's days at once. Never cached across requests: it is one device's own.
 */

const PAGE = 1000;
const MAX_ROWS = 6000;

interface HistoryRow {
  id: number;
  game_slug: string;
  date_key: string;
  score_raw: number | string | null;
  score_sort_value: number | string | null;
  score_display: string | null;
  display_name: string | null;
  place_country_code: string | null;
  moderation_hidden: boolean;
  completed_at: string | null;
  published_at: string | null;
}

interface DeviceHistory {
  /** False when the runs could not be read: say so instead of showing an empty past. */
  available: boolean;
  /** Every finished daily, the newest day first; one per game and day. */
  runs: DeviceRun[];
  /** The name every new result is published under, and its flag (ISO alpha-3); null for a guest. */
  name: string | null;
  place: string | null;
  /** The first day with a finished daily. */
  since: string | null;
}

const EMPTY: DeviceHistory = { available: true, runs: [], name: null, place: null, since: null };

async function readHistory(deviceId: string): Promise<DeviceHistory> {
  const slugs = new Set(getDailyGames().map(game => game.slug));
  const rows: HistoryRow[] = [];
  for (let offset = 0; offset < MAX_ROWS; offset += PAGE) {
    const { data, error } = await gameDatabase().from("countrivo_runs")
      .select("id,game_slug,date_key,score_raw,score_sort_value,score_display,display_name,place_country_code,moderation_hidden,completed_at,published_at")
      .eq("device_id", deviceId).eq("mode", "daily").eq("status", "complete")
      .order("date_key", { ascending: false }).order("id", { ascending: false }).range(offset, offset + PAGE - 1)
      .abortSignal(AbortSignal.timeout(6000)).returns<HistoryRow[]>();
    if (error || !data) return { ...EMPTY, available: false };
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  const seen = new Set<string>(), runs: DeviceRun[] = [];
  for (const row of rows) {
    const dateKey = String(row.date_key).slice(0, 10), key = `${row.game_slug}|${dateKey}`;
    // A day that was dealt twice keeps the newer result; a game that is no longer a daily is left out.
    if (seen.has(key) || !slugs.has(row.game_slug) || row.score_display === null) continue;
    seen.add(key);
    runs.push({ id: Number(row.id), slug: row.game_slug, dateKey, display: row.score_display, sort: Number(row.score_sort_value ?? 0), raw: Number(row.score_raw ?? 0) });
  }
  // The rule of src/server/remembered-name.ts: the name of the result that was published last, unless it is a guest's or hidden.
  const last = rows.filter(row => row.published_at).sort((a, b) => String(b.published_at).localeCompare(String(a.published_at)))[0];
  const named = last && !last.moderation_hidden && !isGuestName(last.display_name) ? last : null;
  return { available: true, runs, name: named?.display_name ?? null, place: named?.place_country_code ?? null, since: runs.length ? runs[runs.length - 1].dateKey : null };
}

const historyOf = cache(readHistory);

/** The finished dailies of this visitor's device. */
export async function deviceHistory(deviceId?: string): Promise<DeviceHistory> {
  try {
    const device = deviceId ?? await readDeviceId();
    return device ? await historyOf(device) : EMPTY;
  } catch (error) {
    console.error("[you] the history could not be read", error);
    return { ...EMPTY, available: false };
  }
}

/** The places this device reached, from the database function of 20261224080000; empty where that is not there yet. */
export async function devicePlaces(): Promise<DevicePlace[]> {
  try {
    const device = await readDeviceId();
    if (!device) return [];
    const { data, error } = await gameDatabase().rpc("countrivo_device_places", { p_device: device })
      .abortSignal(AbortSignal.timeout(4000)).returns<{ game_slug: string; date_key: string; place: number; players: number }[]>();
    if (error || !Array.isArray(data)) return [];
    return data.map(row => ({ slug: row.game_slug, dateKey: String(row.date_key).slice(0, 10), place: Number(row.place), players: Number(row.players) }));
  } catch {
    return [];
  }
}

/** Which dailies had a board on which closed day: the archive. Shared by everyone, renewed every ten minutes. */
const readBoardDays = unstable_cache(async (today: string): Promise<Record<string, string[]> | null> => {
  const days: Record<string, string[]> = {};
  for (let offset = 0; offset < 40000; offset += PAGE) {
    const { data, error } = await gameDatabase().from("countrivo_boards").select("game_slug,date_key").lt("date_key", today)
      .order("date_key", { ascending: false }).order("game_slug").range(offset, offset + PAGE - 1)
      .abortSignal(AbortSignal.timeout(6000)).returns<{ game_slug: string; date_key: string }[]>();
    if (error || !data) throw new Error("Could not read the archive");
    for (const row of data) {
      const day = String(row.date_key).slice(0, 10), list = days[day] ??= [];
      if (!list.includes(row.game_slug)) list.push(row.game_slug);
    }
    if (data.length < PAGE) break;
  }
  return days;
}, ["archive-board-days-v1"], { revalidate: 600 });

interface BoardDays {
  available: boolean;
  /** Slugs with a board, by closed day. */
  days: Readonly<Record<string, readonly string[]>>;
  /** The first day of the archive. */
  first: string | null;
}

/** Every closed day and the games that had a board on it. Today is never in it. */
export async function boardDays(): Promise<BoardDays> {
  try {
    const days = await readBoardDays(getTodayDateKey()) ?? {};
    const keys = Object.keys(days).sort();
    return { available: true, days, first: keys[0] ?? null };
  } catch (error) {
    console.error("[archive] the days could not be read", error);
    return { available: false, days: {}, first: null };
  }
}
