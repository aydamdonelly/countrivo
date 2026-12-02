/**
 * Streak milestone share text (growth roadmap C). Clipboard only, never rendered.
 *
 *   Countrivo 14-day streak
 *   🔥 14 days of daily geography in a row
 *   https://countrivo.com/?via=streak
 *
 * The streak is this browser's record of days with at least one finished daily. Milestones:
 * 7, 14, 30, then every 50 days, and every full year.
 */
import { gameShareUrl } from "./share-utils";

export function isStreakMilestone(days: number): boolean {
  if (!Number.isSafeInteger(days) || days < 7) return false;
  return days === 7 || days === 14 || days === 30 || days % 50 === 0 || days % 365 === 0;
}

export function buildStreakShareText(days: number): string {
  return [`Countrivo ${days}-day streak`, `🔥 ${days} days of daily geography in a row`, gameShareUrl(undefined, "streak")].join("\n");
}
