/**
 * Weekly share card (growth roadmap C), built from this browser's daily record. Clipboard only.
 *
 *   Countrivo week of 30 Nov
 *   🟩🟩⬜🟩
 *   3 of 4 days · 2-day streak
 *   https://countrivo.com/?via=week
 *
 * One square per day from Monday up to today: 🟩 at least one daily finished, ⬜ none. Days
 * still to come are left out. Scores and answers never appear.
 */
import { activityWeek, type DailyActivity } from "@/lib/daily-activity";
import { gameShareUrl } from "./share-utils";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function buildWeekShareText(activity: DailyActivity, today: string): string {
  const days = activityWeek(today).filter(day => day <= today);
  const played = new Set(activity.days);
  const count = days.filter(day => played.has(day)).length;
  const monday = days[0] ?? today;
  const label = `${Number(monday.slice(8, 10))} ${MONTHS[Number(monday.slice(5, 7)) - 1] ?? ""}`.trim();
  const tally = `${count} of ${days.length} ${days.length === 1 ? "day" : "days"}`;
  const streak = activity.current >= 2 ? ` · ${activity.current}-day streak` : "";
  return [`Countrivo week of ${label}`, days.map(day => played.has(day) ? "🟩" : "⬜").join(""), `${tally}${streak}`, gameShareUrl(undefined, "week")].join("\n");
}
