/*
 * What a device's finished dailies add up to: its days, its streak, its best and usual result per game.
 * Pure, so the page "You", the archive and scripts/check-you-stats.ts reckon the same way.
 */
import { activityFromDates, type DailyActivity } from "@/lib/daily-activity";

/** One finished daily of a device, as the pages need it. Nothing in it tells the board's answers. */
export interface DeviceRun {
  id: number;
  slug: string;
  dateKey: string;
  /** The stored score text, English: `412 of 600`, `4/6`. */
  display: string;
  /** Higher is better in every game. */
  sort: number;
  raw: number;
}

/** A device's days: for every date key the results of that day by game. */
type DeviceDays = Readonly<Record<string, Readonly<Record<string, DeviceRun>>>>;

export function daysOf(runs: readonly DeviceRun[]): DeviceDays {
  const days: Record<string, Record<string, DeviceRun>> = {};
  for (const run of runs) (days[run.dateKey] ??= {})[run.slug] = run;
  return days;
}

/** The streak as the rest of the site counts it, from the days that hold a finished daily. */
export function streakOf(runs: readonly DeviceRun[], today: string): DailyActivity {
  return activityFromDates(runs.map(run => run.dateKey), today);
}

/** The shape of a score text, so results of an older scoring are not mixed with today's: `# of #`, `# flags`. */
function family(display: string): string {
  return display.replace(/[\d.,+]+/g, "#").replace(/\bflag\b/, "flags");
}

type AverageKind = "points" | "guesses" | "over";

interface GameStats {
  slug: string;
  /** Days on which this game was finished. */
  days: number;
  best: DeviceRun | null;
  /** The usual result, already rounded for reading; null when there is nothing to average. */
  average: { kind: AverageKind; value: number; solved?: number } | null;
}

const round1 = (value: number): number => Math.round(value * 10) / 10;

/** Best and usual result of one game. Only results scored like the newest one are compared with each other. */
export function gameStats(slug: string, runs: readonly DeviceRun[]): GameStats {
  const mine = runs.filter(run => run.slug === slug).sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  if (!mine.length) return { slug, days: 0, best: null, average: null };
  const alike = slug === "geo-wordle" || slug === "blind-pick" ? mine : mine.filter(run => family(run.display) === family(mine[0].display));
  // The best result, the earliest day it was reached.
  const best = alike.reduce((top, run) => run.sort > top.sort || run.sort === top.sort && run.dateKey < top.dateKey ? run : top);
  if (slug === "geo-wordle") {
    const solved = alike.filter(run => run.sort > 0);
    return { slug, days: mine.length, best, average: solved.length ? { kind: "guesses", value: round1(7 - solved.reduce((sum, run) => sum + run.sort, 0) / solved.length), solved: solved.length } : null };
  }
  if (slug === "blind-pick") return { slug, days: mine.length, best, average: { kind: "over", value: Math.round(-alike.reduce((sum, run) => sum + run.sort, 0) / alike.length) } };
  const mean = alike.reduce((sum, run) => sum + run.raw, 0) / alike.length;
  return { slug, days: mine.length, best, average: { kind: "points", value: mean < 30 ? round1(mean) : Math.round(mean) } };
}

/** One place a device reached on a daily board. */
export interface DevicePlace {
  slug: string;
  dateKey: string;
  place: number;
  players: number;
}

/** A place only tells something on a board with company. */
const PLACE_MIN_PLAYERS = 3;

/** The best place per game: the lowest place number, on the fuller board when two are equal, the newest day last. */
export function bestPlaces(places: readonly DevicePlace[], order: readonly string[]): DevicePlace[] {
  const best = new Map<string, DevicePlace>();
  for (const place of places) {
    if (place.players < PLACE_MIN_PLAYERS) continue;
    const held = best.get(place.slug);
    if (!held || place.place < held.place || place.place === held.place && (place.players > held.players || place.players === held.players && place.dateKey > held.dateKey)) best.set(place.slug, place);
  }
  return order.flatMap(slug => best.get(slug) ?? []).sort((a, b) => a.place - b.place || b.players - a.players);
}

/** Month grid of a calendar: weeks from Monday, null where the week reaches into another month. */
export function monthGrid(month: string): (string | null)[][] {
  const [year, mon] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, mon - 1, 1));
  const length = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7;
  const cells: (string | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length }, (_, index) => `${month}-${String(index + 1).padStart(2, "0")}`)];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}

/** `2026-11` shifted by months. */
export function shiftMonth(month: string, by: number): string {
  const [year, mon] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, mon - 1 + by, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function validMonth(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function validDay(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T12:00:00Z`))
    && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;
}
