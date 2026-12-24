import "server-only";

/*
 * This week's place on the server. The places are content (src/data/weekly-places.json, written by
 * scripts/build-weekly-places.mjs), dealt to their weeks with the game secret, and never leave this file whole: a clue goes out when the device has finished a
 * daily game on its day, the name, the coordinates and the story when the device has guessed or the week is over.
 * The only write is the guess (countrivo_week_guess); clues are read from countrivo_runs.
 */
import { createHmac } from "node:crypto";
import { cache } from "react";
import weeklyPlaces from "@/data/weekly-places.json";
import { TABLE_GAMES } from "@/content/table";
import { dateOffset } from "@/lib/daily-activity";
import { getCountryByIso3 } from "@/lib/data/countries";
import { getDailyGames } from "@/lib/data/games";
import { countryName } from "@/i18n/countries";
import type { Locale, Localized } from "@/i18n/locale";
import { dealWeeks } from "@/lib/weekly/deal";
import { distanceKm, isPin } from "@/lib/weekly/distance";
import type { GuessReply, NextDaily, PastWeek, WeekBoard, WeekReveal, WeekView } from "@/lib/weekly/types";
import { clueStates, isDateKey, weekOf, type WeekDay } from "@/lib/weekly/week";
import type { DayWeek } from "@/types/day";
import { dailyNetworkHash } from "./abuse-identity";
import { ensureDeviceId, gameDatabase, readDeviceId } from "./anonymous-identity";
import { getClock } from "./clock";

interface Place {
  kind: string;
  name: Localized<string>;
  lat: number;
  lon: number;
  spotKm: number;
  countries: string[];
  clues: Localized<string[]>;
  title: Localized<string>;
  story: Localized<string>;
  source: { label: string; url: string };
}

const PLACES: readonly Place[] = weeklyPlaces.places;
const FIRST_WEEK: string = weeklyPlaces.firstWeek;

interface WeekPlace extends Place { week: string }

let dealt: ReadonlyMap<string, WeekPlace> | null = null;

/** Every week with its place, in the order of the weeks. The same secret always deals the same calendar. */
function calendar(): ReadonlyMap<string, WeekPlace> {
  if (dealt) return dealt;
  const secret = process.env.COUNTRIVO_GAME_SECRET;
  if (!secret) throw new Error("The weekly places are not configured");
  const order = dealWeeks(PLACES, index => createHmac("sha256", secret).update(`week-place|${index}`).digest("hex"));
  return dealt = new Map(order.map((index, at) => { const week = dateOffset(FIRST_WEEK, at * 7); return [week, { ...PLACES[index], week }]; }));
}

/** What the map can make: its southern edge is 65° S, its northern 85° N. A pin from elsewhere was not placed on it. */
const MAP_SOUTH = -65, MAP_NORTH = 85;
const READ_MS = 2500;
/** A result waits for its table, never for the week: the note gives up early and the result goes out without it. */
const NOTE_MS = 1200;

function reveal(place: WeekPlace, locale: Locale): WeekReveal {
  return {
    weekKey: place.week, kind: place.kind, name: place.name[locale], lat: place.lat, lon: place.lon, spotKm: place.spotKm,
    countries: place.countries.flatMap(iso3 => { const country = getCountryByIso3(iso3); return country ? [{ iso2: country.iso2, name: countryName(locale, iso3, country.displayName) }] : []; }),
    title: place.title[locale], story: place.story[locale], source: place.source, clues: place.clues[locale],
  };
}

interface WeekRuns { days: Set<string>; today: Set<string> }

/** The days of a week on which a device finished a daily, and the dailies it finished today. Null when unreadable. */
async function runsOfWeek(deviceId: string, week: WeekDay, dateKey: string, patience = READ_MS): Promise<WeekRuns | null> {
  try {
    const { data, error } = await gameDatabase().from("countrivo_runs").select("date_key,game_slug")
      .eq("device_id", deviceId).eq("mode", "daily").eq("status", "complete").eq("archived", false)
      .gte("date_key", week.weekKey).lte("date_key", dateKey).abortSignal(AbortSignal.timeout(patience)).returns<{ date_key: string; game_slug: string }[]>();
    if (error || !data) return null;
    return { days: new Set(data.map(row => row.date_key)), today: new Set(data.filter(row => row.date_key === dateKey).map(row => row.game_slug)) };
  } catch {
    return null;
  }
}

interface BoardReply {
  count: number;
  you: { rank: number | null; km: number; lat: number; lon: number } | null;
  rows: { rank: number; km: number; you: boolean; name: string | null; place: string | null }[];
}

function isBoardReply(value: unknown): value is BoardReply {
  return !!value && typeof value === "object" && "count" in value && typeof value.count === "number" && "rows" in value && Array.isArray(value.rows);
}

/** The guesses of a week as a device sees them. Null when unreadable. */
const weekBoard = cache(async (weekKey: string, deviceId: string | null, limit: number): Promise<WeekBoard | null> => {
  try {
    const { data, error } = await gameDatabase().rpc("countrivo_week_board", { p_week: weekKey, p_device: deviceId, p_limit: limit }).abortSignal(AbortSignal.timeout(READ_MS));
    if (error || !isBoardReply(data)) return null;
    return {
      count: Number(data.count),
      you: data.you ? { rank: data.you.rank === null ? null : Number(data.you.rank), km: Number(data.you.km), lat: Number(data.you.lat), lon: Number(data.you.lon) } : null,
      rows: data.rows.map(row => ({
        rank: Number(row.rank), km: Number(row.km), name: row.name,
        // Only a flag a player chose. A guest gets none here: the daily boards hand guests one, this board invents nothing.
        iso2: row.place ? getCountryByIso3(row.place)?.iso2 ?? null : null,
        ...(row.you ? { you: true as const } : {}),
      })),
    };
  } catch {
    return null;
  }
});

function nextDaily(done: ReadonlySet<string>): NextDaily | null {
  // The order of the home page, so the weekly page sends a player to the game the home page would.
  const daily = new Set(getDailyGames().map(game => game.slug));
  const open = TABLE_GAMES.find(game => daily.has(game.slug) && !done.has(game.slug));
  return open ? { slug: open.slug, title: open.title } : null;
}

/** This week for the visiting device. */
export const currentWeek = cache(async (locale: Locale): Promise<WeekView> => {
  const clock = await getClock();
  const week = weekOf(clock.dateKey);
  const place = calendar().get(week.weekKey);
  const base = { dateKey: clock.dateKey, weekKey: week.weekKey, dayIndex: week.index, phase: week.phase };
  if (!place) {
    // No round runs, but the page still leads to the next open game of today, and says so when there is none.
    const device = await readDeviceId();
    const played = device ? await runsOfWeek(device, week, clock.dateKey) : null;
    return { ...base, status: week.weekKey < FIRST_WEEK ? "before" : "pause", available: true, ...(week.weekKey < FIRST_WEEK ? { startsOn: FIRST_WEEK } : {}), clues: [], held: 0, guessCount: 0, board: null, reveal: null, next: nextDaily(played?.today ?? new Set()) };
  }
  const deviceId = await readDeviceId();
  const [runs, board] = await Promise.all([
    deviceId ? runsOfWeek(deviceId, week, clock.dateKey) : Promise.resolve<WeekRuns>({ days: new Set(), today: new Set() }),
    week.phase === "guess" ? weekBoard(week.weekKey, deviceId, 3) : Promise.resolve<WeekBoard>({ count: 0, rows: [], you: null }),
  ]);
  const states = clueStates(week, runs?.days ?? new Set());
  const guessed = !!board?.you;
  return {
    ...base, status: "running", available: runs !== null && board !== null,
    clues: states.map((state, index) => ({ dateKey: week.days[index], state, ...(state === "open" ? { text: place.clues[locale][index] } : {}) })),
    held: states.filter(state => state === "open").length,
    guessCount: board?.count ?? 0,
    board: guessed ? board : null,
    reveal: guessed ? reveal(place, locale) : null,
    next: nextDaily(runs?.today ?? new Set()),
  };
});

/** Last week's place, open for everybody, with its nearest guesses and the visiting device's own. */
export const lastWeek = cache(async (locale: Locale): Promise<PastWeek | null> => {
  const clock = await getClock();
  const place = calendar().get(dateOffset(weekOf(clock.dateKey).weekKey, -7));
  if (!place) return null;
  return { reveal: reveal(place, locale), board: await weekBoard(place.week, await readDeviceId(), 3) };
});

/** Every place before last week's, newest first. Content only: it reads no database and no cookie. */
export async function earlierWeeks(locale: Locale): Promise<WeekReveal[]> {
  const before = dateOffset(weekOf((await getClock()).dateKey).weekKey, -7);
  return [...calendar().values()].filter(place => place.week < before).map(place => reveal(place, locale)).reverse();
}

/**
 * What a finished daily means for the week: on a clue day the clue it opened, from Friday on whether the guess is
 * still to make. Read beside today's table, never after it; undefined when there is no place or nothing could be read.
 */
export async function weekNote(deviceId?: string | null): Promise<DayWeek | undefined> {
  try {
    const clock = await getClock();
    const week = weekOf(clock.dateKey);
    const place = calendar().get(week.weekKey);
    if (!place) return undefined;
    const device = deviceId === undefined ? await readDeviceId() : deviceId;
    if (!device) return { phase: week.phase, held: 0, ...(week.phase === "guess" ? { guessKm: null } : {}) };
    const [runs, guess] = await Promise.all([
      runsOfWeek(device, week, clock.dateKey, NOTE_MS),
      week.phase === "guess"
        ? gameDatabase().from("countrivo_week_guesses").select("distance_km").eq("week_key", week.weekKey).eq("device_id", device)
          .abortSignal(AbortSignal.timeout(NOTE_MS)).returns<{ distance_km: number }[]>().then(({ data, error }) => error || !data ? undefined : data[0] ? Number(data[0].distance_km) : null, () => undefined)
        : Promise.resolve(null),
    ]);
    if (!runs || guess === undefined) return undefined;
    const states = clueStates(week, runs.days);
    const held = states.filter(state => state === "open").length;
    if (week.phase === "guess") return { phase: "guess", held, guessKm: guess };
    return { phase: "clues", held, ...(states[week.index] === "open" ? { clue: { number: week.index + 1, fresh: runs.today.size === 1, text: { en: place.clues.en[week.index], de: place.clues.de[week.index] } } } : {}) };
  } catch {
    return undefined;
  }
}

function isGuessReply(value: unknown): value is { fresh: boolean } {
  return !!value && typeof value === "object" && "fresh" in value && typeof value.fresh === "boolean";
}

/**
 * The one guess of a device for the running week. The distance is computed here from the place only the server
 * knows. A second guess changes nothing and answers with the first one; a guess before Friday, for another week
 * or from a point the map cannot make is refused.
 */
export async function commitWeekGuess(input: { week: unknown; lat: unknown; lon: unknown }, locale: Locale): Promise<GuessReply> {
  const clock = await getClock();
  const week = weekOf(clock.dateKey);
  const place = calendar().get(week.weekKey);
  const { lat, lon } = input;
  if (!isDateKey(input.week) || typeof lat !== "number" || typeof lon !== "number" || !isPin(lat, lon) || lat < MAP_SOUTH || lat > MAP_NORTH) return { ok: false, reason: "invalid" };
  // A page left open since last week, or a week without a place: its round is over.
  if (!place || input.week !== week.weekKey) return { ok: false, reason: "closed", view: await currentWeek(locale) };
  if (week.phase !== "guess") return { ok: false, reason: "early", view: await currentWeek(locale) };
  const pin = { lat: Math.round(lat * 1e4) / 1e4, lon: Math.round(lon * 1e4) / 1e4 };
  let fresh: boolean;
  try {
    const deviceId = await ensureDeviceId();
    const { data, error } = await gameDatabase().rpc("countrivo_week_guess", {
      p_week: week.weekKey, p_device: deviceId, p_lat: pin.lat, p_lon: pin.lon, p_km: distanceKm(pin, place), p_today: clock.dateKey, p_network: await dailyNetworkHash(),
    }).abortSignal(AbortSignal.timeout(6000));
    if (error?.message.includes("week_throttled")) return { ok: false, reason: "busy" };
    if (error || !isGuessReply(data)) return { ok: false, reason: "unavailable" };
    fresh = data.fresh;
  } catch {
    return { ok: false, reason: "unavailable" };
  }
  const view = await currentWeek(locale);
  return view.reveal ? { ok: true, view, already: !fresh } : { ok: false, reason: "unavailable" };
}

