/*
 * This week's place, the calendar of it. A week runs from Monday to Sunday in Europe/Berlin and is named by the date
 * of its Monday. Monday to Thursday each hold one clue, which opens when the device finishes a daily game that day;
 * from Friday to Sunday everybody guesses once. Pure: dates come in as `YYYY-MM-DD` keys, nothing reads a clock.
 */
import { dateOffset } from "@/lib/daily-activity";

/** Clues a week holds, one per day from Monday on. */
const CLUES = 4;

export type WeekPhase = "clues" | "guess";

export interface WeekDay {
  /** The Monday of the week. */
  weekKey: string;
  /** 0 on Monday, 6 on Sunday. */
  index: number;
  phase: WeekPhase;
  /** The seven days of the week, Monday first. */
  days: readonly string[];
}

export function isDateKey(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T12:00:00Z`));
}

/** The week a day belongs to. */
export function weekOf(dateKey: string): WeekDay {
  const index = (new Date(`${dateKey}T12:00:00Z`).getUTCDay() + 6) % 7;
  const weekKey = dateOffset(dateKey, -index);
  return { weekKey, index, phase: index < CLUES ? "clues" : "guess", days: Array.from({ length: 7 }, (_, day) => dateOffset(weekKey, day)) };
}

/** May a guess be made on this day for this week? Only from its Friday to its Sunday. */
export function guessOpen(weekKey: string, dateKey: string): boolean {
  const week = weekOf(dateKey);
  return week.weekKey === weekKey && week.phase === "guess";
}

/**
 * `open`: earned. `waiting`: today's, not earned yet. `missed`: its day passed without a finished daily.
 * `ahead`: its day has not come.
 */
export type ClueState = "open" | "waiting" | "missed" | "ahead";

/** The four clues of a week for a device that finished a daily on the days in `played`. */
export function clueStates(week: WeekDay, played: ReadonlySet<string>): ClueState[] {
  return Array.from({ length: CLUES }, (_, clue) => played.has(week.days[clue]) ? "open" : clue < week.index ? "missed" : clue === week.index ? "waiting" : "ahead");
}
