/*
 * What this device was asked about the reminder and what it answered (`cv_remind_v1`), and the rules that
 * read it. Pure apart from `localStorage`: no plugin, no server, so `scripts/check-reminder.ts` holds them.
 */
import { REMINDER_HOUR } from "./reminder-push";

const REMINDER_KEY = "cv_remind_v1";
/** The question is offered from this many finished dailies of a day on. */
export const ASK_AFTER = 2;
/** `yes` and `no` are answers to the question, `off` is the switch on You, `failed` a yes that did not arrive. */
export type ReminderAnswer = "yes" | "no" | "off" | "failed";

export interface ReminderMemory {
  /** The day (Berlin date key) on which the question was first in front of the player. */
  seenOn: string | null;
  answer: ReminderAnswer | null;
  /** When the answer was given, in milliseconds. */
  at: number;
}

const EMPTY: ReminderMemory = { seenOn: null, answer: null, at: 0 };

function isAnswer(value: unknown): value is ReminderAnswer {
  return value === "yes" || value === "no" || value === "off" || value === "failed";
}

export function readReminder(): ReminderMemory {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(REMINDER_KEY) ?? "null");
    if (!stored || typeof stored !== "object") return { ...EMPTY };
    const seenOn = "seenOn" in stored && typeof stored.seenOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(stored.seenOn) ? stored.seenOn : null;
    const answer = "answer" in stored && isAnswer(stored.answer) ? stored.answer : null;
    const at = "at" in stored && typeof stored.at === "number" && Number.isFinite(stored.at) ? stored.at : 0;
    return { seenOn, answer, at };
  } catch {
    return { ...EMPTY };
  }
}

export function writeReminder(memory: ReminderMemory): void {
  try { localStorage.setItem(REMINDER_KEY, JSON.stringify(memory)); } catch { /* Without storage the question may come once more; nothing else depends on it. */ }
}

/**
 * Is the question open for this memory on this day? Asked once: on the day it was first seen it stays
 * until it is answered, on any later day it is gone, and an answer of any kind closes it for good.
 */
export function askOpen(memory: ReminderMemory, dateKey: string, done: number): boolean {
  return done >= ASK_AFTER && memory.answer === null && (memory.seenOn === null || memory.seenOn === dateKey);
}

/** The day belongs to the reminder: the question was seen or answered today, so the rating sheet waits for another day. */
export function reminderDay(memory: ReminderMemory, dateKey: string): boolean {
  return memory.seenOn === dateKey;
}

/**
 * iOS allows notifications and the player has not switched the reminder off. Without a memory the yes was
 * given in an earlier version of the app, which asked iOS directly: that reminder is on as well.
 */
export function reminderWanted(memory: ReminderMemory): boolean {
  return memory.answer === "yes" || memory.answer === null;
}

/**
 * When the first reminder can come, seen from this phone: the next 8:00 here, and whether a new board is
 * open by then. With the same board still open (an evening in America is already tomorrow's board) the
 * player has played it, so that morning stays quiet and the honest answer names no day.
 */
export function firstReminder(dateKey: string, now: Date = new Date()): "today" | "tomorrow" | "later" {
  const next = new Date(now);
  next.setHours(REMINDER_HOUR, 0, 0, 0);
  const today = next.getTime() > now.getTime();
  if (!today) next.setDate(next.getDate() + 1);
  const board = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }).format(next);
  return board === dateKey ? "later" : today ? "today" : "tomorrow";
}
