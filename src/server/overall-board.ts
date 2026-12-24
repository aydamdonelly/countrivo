import "server-only";

import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";
import { getCountryByIso3 } from "@/lib/data/countries";
import { getDailyGames } from "@/lib/data/games";
import { getTodayDateKey } from "@/lib/daily-seed";
import { activityWeek } from "@/lib/daily-activity";
import { boardPoints, buildDayTable, cutRows, EMPTY_DAY, type DayRun } from "@/lib/day-table";
import { guestFlagIso2, isGuestName } from "@/lib/guest-flag";
import type { Cut, DayTable } from "@/types/day";
import { gameDatabase, readDeviceId } from "./anonymous-identity";
import { dayTable } from "./day-table";
import { getEdition } from "./edition";
import { blockedLeaderboardRuns, LEADERBOARD_TAG } from "./leaderboard-cache";
const PAGE = 1000;
const MAX_ROWS = 20000;

interface RunRow {
  id: number;
  device_id: string;
  game_slug: string;
  edition: string;
  score_sort_value: number | string;
  score_display: string;
  display_name: string;
  place_country_code: string | null;
  completed_at: string;
}

interface StoredRun extends DayRun { id: number; edition: string }

const dailySlugs = (): string[] => getDailyGames().map(game => game.slug);
/** A one-way tag of a device. It joins a player's days and never leaves this file. */
const tagOf = (deviceId: string): string => createHash("sha256").update(`board|${deviceId}`).digest("hex").slice(0, 16);

/** Which edition of each game was the board of a closed day: the newest snapshot of that day. */
const readDayEditions = unstable_cache(async (dateKey: string): Promise<Record<string, string> | null> => {
  const { data, error } = await gameDatabase().from("countrivo_boards").select("game_slug,edition,created_at").eq("date_key", dateKey)
    .order("created_at", { ascending: false }).limit(200).abortSignal(AbortSignal.timeout(6000)).returns<{ game_slug: string; edition: string }[]>();
  // A read that failed is thrown, so it is not kept as "no boards that day".
  if (error || !data) throw new Error("Could not read the boards of the day");
  const editions: Record<string, string> = {};
  for (const row of data) editions[row.game_slug] ??= row.edition;
  return editions;
}, ["day-editions-v1"], { revalidate: 300 });

/** The edition of every daily on a day, by slug. Today it is the running one; a closed day has what was archived. */
export async function dayEditions(dateKey: string): Promise<Record<string, string>> {
  const today = getTodayDateKey();
  if (dateKey > today) return {};
  if (dateKey === today) {
    const edition = await getEdition();
    return Object.fromEntries(dailySlugs().map(slug => [slug, edition]));
  }
  return await readDayEditions(dateKey) ?? {};
}

/** Every finished daily of one day, whatever its edition; the caller keeps the rows of the day's boards. */
const readDayRuns = unstable_cache(async (dateKey: string): Promise<StoredRun[] | null> => {
  const rows: RunRow[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data: page, error } = await gameDatabase().from("countrivo_runs")
      .select("id,device_id,game_slug,edition,score_sort_value,score_display,display_name,place_country_code,completed_at")
      .eq("mode", "daily").eq("status", "complete").eq("moderation_hidden", false).not("display_name", "is", null)
      .eq("date_key", dateKey).in("game_slug", dailySlugs())
      .order("id").range(offset, offset + PAGE - 1).abortSignal(AbortSignal.timeout(6000)).returns<RunRow[]>();
    if (error || !page) return null;
    rows.push(...page);
    if (page.length < PAGE || offset >= MAX_ROWS) break;
  }
  return rows.map(row => {
    const guest = isGuestName(row.display_name);
    return {
      id: Number(row.id), edition: row.edition, player: tagOf(row.device_id), slug: row.game_slug, sort: Number(row.score_sort_value), display: row.score_display, at: row.completed_at,
      name: guest ? null : row.display_name,
      iso2: row.place_country_code ? getCountryByIso3(row.place_country_code)?.iso2 ?? null : guest ? guestFlagIso2(Number(row.id)) : null,
    };
  });
}, ["board-day-runs-v1"], { revalidate: 60, tags: [LEADERBOARD_TAG] });

/** The runs that count on a day's boards, with the names this viewer has hidden taken off. */
async function runsOfDay(dateKey: string): Promise<StoredRun[] | null> {
  const [all, editions] = await Promise.all([readDayRuns(dateKey), dayEditions(dateKey)]);
  if (!all) return null;
  const rows = all.filter(row => editions[row.slug] === row.edition);
  try {
    const slugs = [...new Set(rows.map(row => row.slug))];
    const lists = await Promise.all(slugs.map(slug => blockedLeaderboardRuns(slug, dateKey, editions[slug])));
    const hidden = new Set(lists.flatMap(list => list.ids));
    return hidden.size ? rows.map(row => hidden.has(row.id) ? { ...row, name: null } : row) : rows;
  } catch {
    // The block list could not be read: show no name rather than one the viewer has hidden.
    return rows.map(row => ({ ...row, name: null }));
  }
}

/** The table of any day. Today's is the one the game pages show; a day in the future has none. */
export async function tableOfDay(dateKey: string): Promise<DayTable> {
  const today = getTodayDateKey();
  if (dateKey === today) return dayTable(today);
  if (dateKey > today) return EMPTY_DAY(dateKey);
  try {
    const [rows, device] = await Promise.all([runsOfDay(dateKey), readDeviceId()]);
    if (!rows) return EMPTY_DAY(dateKey, false);
    return buildDayTable(rows, dailySlugs(), dateKey, device ? tagOf(device) : null);
  } catch (error) {
    console.error("[board] the day could not be read", dateKey, error);
    return EMPTY_DAY(dateKey, false);
  }
}

/** One player of the week. */
interface WeekPlayer {
  name: string | null;
  iso2: string | null;
  /** The sum of the day points from Monday to today. */
  points: number;
  rank: number;
  /** Monday first: true for a day with at least one finished daily. Days to come are false. */
  days: boolean[];
  you?: true;
}

export interface WeekBoard {
  available: boolean;
  /** Monday and today, Berlin date keys. */
  from: string;
  to: string;
  /** Everyone who finished a daily this week. */
  players: number;
  /** The first ten and the rows around your own. */
  rows: Cut<WeekPlayer>[];
  you: WeekPlayer | null;
}

/** How many of the week's leaders the page lists. */
const WEEK_TOP = 10;

/** This week so far: every player's day points from Monday to today, added up. */
export async function weekBoard(): Promise<WeekBoard> {
  const today = getTodayDateKey();
  const week = activityWeek(today), days = week.filter(day => day <= today);
  const empty: WeekBoard = { available: false, from: week[0], to: today, players: 0, rows: [], you: null };
  try {
    const [device, ...lists] = await Promise.all([readDeviceId(), ...days.map(day => runsOfDay(day))]);
    if (lists.some(list => list === null)) return empty;
    const own = device ? tagOf(device) : null;
    const players = new Map<string, { name: string | null; iso2: string | null; at: string; points: number; days: boolean[]; games: number }>();
    lists.forEach((list, index) => {
      const boards = new Map<string, number[]>();
      for (const run of list ?? []) boards.set(run.slug, [...(boards.get(run.slug) ?? []), run.sort]);
      for (const run of list ?? []) {
        const player = players.get(run.player) ?? { name: null, iso2: run.iso2, at: "", points: 0, days: week.map(() => false), games: 0 };
        // The newest chosen name and flag speak for the player; a guest row never replaces them.
        if (run.name && (!player.name || run.at > player.at)) { player.name = run.name; player.iso2 = run.iso2; player.at = run.at; }
        player.points += boardPoints(run.slug, boards.get(run.slug) ?? [], run.sort);
        player.days[index] = true;
        player.games += 1;
        players.set(run.player, player);
      }
    });
    const sorted = [...players.entries()].sort((a, b) => b[1].points - a[1].points || b[1].games - a[1].games || Number(a[1].name === null) - Number(b[1].name === null) || a[0].localeCompare(b[0]));
    const all = sorted.map(([key, player]): WeekPlayer => ({
      name: player.name, iso2: player.iso2, points: player.points, days: player.days,
      rank: 1 + sorted.filter(([, other]) => other.points > player.points).length,
      ...(key === own ? { you: true as const } : {}),
    }));
    return { available: true, from: week[0], to: today, players: all.length, rows: cutRows(all, WEEK_TOP, 1), you: all.find(player => player.you) ?? null };
  } catch (error) {
    console.error("[board] the week could not be read", error);
    return empty;
  }
}
