import type { DailyRef, HostProps } from "@/games/types";
import { buildDayShareText } from "@/lib/share";
import type { DailyActivity } from "@/lib/daily-activity";
import type { Locale } from "@/i18n/locale";

interface DailyProgress {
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

/** Where the viewer stands in today's set right after finishing `slug`. The day share is written in `locale`. */
export function dailyProgress(p: Pick<HostProps, "dailies" | "shotToday" | "dayScores" | "dateKey" | "activity">, slug: string, score: string | undefined, locale: Locale = "en"): DailyProgress {
  const finished = new Set([...p.shotToday, slug]);
  const next = nextDailyAfter(p.dailies, finished, slug);
  const scores: Record<string, string> = { ...p.dayScores, ...(score ? { [slug]: score } : {}) };
  const dayShare = next ? undefined : buildDayShareText(p.dateKey, p.dailies.flatMap((daily) => scores[daily.slug] ? [{ title: daily.title, score: scores[daily.slug] }] : []), locale);
  return { next, done: p.dailies.filter((daily) => finished.has(daily.slug)).length, total: p.dailies.length, dayShare, dateKey: p.dateKey, dailies: p.dailies, scores, activity: p.activity };
}
