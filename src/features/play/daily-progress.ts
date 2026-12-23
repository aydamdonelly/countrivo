import type { DailyRef, HostProps } from "@/games/types";
import { buildDayShareText } from "@/lib/share";
import type { DailyActivity } from "@/lib/daily-activity";

export interface DailyProgress {
  /** The daily to offer next: the first unfinished one after the game just finished, in table order, wrapping around. */
  next?: DailyRef;
  /** Finished dailies today, counting the one just played. */
  done: number;
  total: number;
  /** Set once every daily is finished: the text for "Share your day". */
  dayShare?: string;
  /** Today's Berlin board date. */
  dateKey: string;
  /** Today's dailies in table order, for the day-complete score strip. */
  dailies: DailyRef[];
  /** This device's displayed scores today by slug, counting the one just played. */
  scores: Record<string, string>;
  /** This browser's daily record, for the streak line. */
  activity?: DailyActivity;
}

/**
 * The daily to offer after `slug`: the first one behind it in table order that is not
 * finished, wrapping around to the top. A slug outside the table starts from the top.
 */
export function nextDailyAfter<T extends { slug: string }>(dailies: readonly T[], finished: ReadonlySet<string>, slug: string): T | undefined {
  const at = dailies.findIndex((daily) => daily.slug === slug);
  for (let step = 1; step <= dailies.length; step++) {
    const candidate = dailies[(at + step) % dailies.length];
    if (candidate.slug !== slug && !finished.has(candidate.slug)) return candidate;
  }
  return undefined;
}

/** Where the viewer stands in today's set right after finishing `slug`. */
export function dailyProgress(p: Pick<HostProps, "dailies" | "shotToday" | "dayScores" | "dateKey" | "activity">, slug: string, score: string | undefined): DailyProgress {
  const finished = new Set([...p.shotToday, slug]);
  const next = nextDailyAfter(p.dailies, finished, slug);
  const scores: Record<string, string> = { ...p.dayScores, ...(score ? { [slug]: score } : {}) };
  const dayShare = next ? undefined : buildDayShareText(p.dateKey, p.dailies.flatMap((daily) => scores[daily.slug] ? [{ title: daily.title, score: scores[daily.slug] }] : []));
  return { next, done: p.dailies.filter((daily) => finished.has(daily.slug)).length, total: p.dailies.length, dayShare, dateKey: p.dateKey, dailies: p.dailies, scores, activity: p.activity };
}

/** How long the sticky "Up next" bar waits after a daily result appears. */
export const NEXT_DOCK_DELAY_MS = 900;

/** `shown` slides in, `hidden` slides away, `cut` leaves at once. */
export type NextDockState = "shown" | "hidden" | "cut";

export interface NextDockInput {
  /** The waiting time after the result appeared has passed. */
  armed: boolean;
  /** The inline next-game card is on screen above the strip the bar covers. */
  inlineOnScreen: boolean;
  /** A text field, a select or an editable region has focus. */
  typing: boolean;
  /** A sheet, a modal dialog or the help panel is open. */
  overlayOpen: boolean;
}

/** The one rule for the sticky bar. A keyboard or a sheet takes the bottom of the screen, so the bar leaves without a slide. */
export function nextDockState(input: NextDockInput): NextDockState {
  if (input.typing || input.overlayOpen) return "cut";
  return input.armed && !input.inlineOnScreen ? "shown" : "hidden";
}

const NON_TEXT_INPUTS: ReadonlySet<string> = new Set(["button", "checkbox", "color", "file", "hidden", "image", "radio", "range", "reset", "submit"]);

/** True for an element that opens a keyboard or a native picker while it has focus. */
export function isTextEntry(element: { tagName: string; type?: unknown; isContentEditable?: unknown } | null | undefined): boolean {
  if (!element) return false;
  const tag = element.tagName.toLowerCase();
  if (tag === "textarea" || tag === "select") return true;
  if (tag === "input") return typeof element.type !== "string" || !NON_TEXT_INPUTS.has(element.type.toLowerCase());
  return element.isContentEditable === true;
}
