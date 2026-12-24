import "server-only";

import { createHash } from "node:crypto";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { dateOffset } from "@/lib/daily-activity";
import { getCountryByIso3 } from "@/lib/data/countries";
import { getDailyGames } from "@/lib/data/games";
import { getTodayDateKey } from "@/lib/daily-seed";
import { buildDayTable, dayView, EMPTY_DAY, LONELY_BOARD, type DayRun } from "@/lib/day-table";
import { guestFlagIso2, isGuestName } from "@/lib/guest-flag";
import type { DayTable, DayView } from "@/types/day";
import { gameDatabase, readDeviceId } from "./anonymous-identity";
import { getEdition } from "./edition";
import { blockedLeaderboardRuns, LEADERBOARD_TAG } from "./leaderboard-cache";
import { weekNote } from "./weekly";

const PAGE = 1000;
const MAX_ROWS = 20000;

interface RunRow {
  id: number;
  device_id: string;
  game_slug: string;
  score_sort_value: number | string;
  score_display: string;
  display_name: string;
  place_country_code: string | null;
  completed_at: string;
}

interface StoredRun extends DayRun { id: number }

const tagOf = (deviceId: string): string => createHash("sha256").update(`day|${deviceId}`).digest("hex").slice(0, 16);
const dailySlugs = (): string[] => getDailyGames().map(game => game.slug);

/** Every finished daily of one day, shared by all visitors for a minute; a finished run renews it at once. */
const readDay = cache(unstable_cache(async (dateKey: string, edition: string): Promise<StoredRun[] | null> => {
  const slugs = dailySlugs();
  const rows: RunRow[] = [];
  // The API returns at most 1,000 rows a request, so read the day page by page.
  for (let offset = 0; ; offset += PAGE) {
    const { data: page, error } = await gameDatabase().from("countrivo_runs")
      .select("id,device_id,game_slug,score_sort_value,score_display,display_name,place_country_code,completed_at")
      .eq("mode", "daily").eq("status", "complete").eq("moderation_hidden", false).not("display_name", "is", null)
      .eq("date_key", dateKey).eq("edition", edition).in("game_slug", slugs)
      .order("id").range(offset, offset + PAGE - 1).abortSignal(AbortSignal.timeout(5000)).returns<RunRow[]>();
    if (error || !page) return null;
    rows.push(...page);
    if (page.length < PAGE || offset >= MAX_ROWS) break;
  }
  return rows.map(row => {
    const guest = isGuestName(row.display_name);
    return {
      id: Number(row.id), player: tagOf(row.device_id), slug: row.game_slug, sort: Number(row.score_sort_value), display: row.score_display, at: row.completed_at,
      name: guest ? null : row.display_name,
      iso2: row.place_country_code ? getCountryByIso3(row.place_country_code)?.iso2 ?? null : guest ? guestFlagIso2(Number(row.id)) : null,
    };
  });
}, ["day-table-v1"], { revalidate: 60, tags: [LEADERBOARD_TAG] }));

/** Names the viewer has hidden stay hidden here too: their results count, without the name. */
async function withoutBlocked(rows: StoredRun[], dateKey: string, edition: string): Promise<StoredRun[]> {
  try {
    const slugs = [...new Set(rows.map(row => row.slug))];
    const lists = await Promise.all(slugs.map(slug => blockedLeaderboardRuns(slug, dateKey, edition)));
    const hidden = new Set(lists.flatMap(list => list.ids));
    return hidden.size ? rows.map(row => hidden.has(row.id) ? { ...row, name: null } : row) : rows;
  } catch {
    // The block list could not be read: show no name rather than one the viewer has hidden.
    return rows.map(row => ({ ...row, name: null }));
  }
}

/** The whole table of one day as a device sees it: this visitor's, unless the caller already knows which. */
export async function dayTable(dateKey: string = getTodayDateKey(), deviceId?: string): Promise<DayTable> {
  try {
    const [edition, device] = await Promise.all([getEdition(dateKey), deviceId ?? readDeviceId()]);
    const rows = await readDay(dateKey, edition);
    if (!rows) return EMPTY_DAY(dateKey, false);
    return buildDayTable(await withoutBlocked(rows, dateKey, edition), dailySlugs(), dateKey, device ? tagOf(device) : null);
  } catch (err) {
    console.error("[day-table] read failed", err);
    return EMPTY_DAY(dateKey, false);
  }
}

/**
 * Today, cut to what one page shows, with the board of the game on screen when there is one.
 * In the early hours nobody has played yet: then yesterday's board of the same game comes along.
 */
export async function todayView(slug: string | null = null, deviceId?: string): Promise<DayView> {
  // This week's place is read beside the table, not after it: a result never waits for it.
  const [today, week] = await Promise.all([dayTable(undefined, deviceId), weekNote(deviceId)]);
  const others = slug ? (today.boards[slug] ?? []).filter(row => !row.you).length : LONELY_BOARD;
  const yesterday = others < LONELY_BOARD ? await dayTable(dateOffset(today.dateKey, -1), deviceId) : null;
  const view = dayView(today, dailySlugs(), slug, yesterday);
  return week ? { ...view, week } : view;
}
