/*
 * What a practice drill knows about this device: its last runs and its best. A drill has no board of the day,
 * so the own best is what a run is measured against ("Your best: 14").
 */

/** One finished run of a drill. */
export interface DrillRun {
  /** What the run reached: flags named, capitals right. */
  score: number;
  /** Out of how many, where a run has a fixed size. */
  of: number | null;
  /** Which of the drill's sets was played (`europe`); `""` where a drill has one set only. */
  scope: string;
  /** The Berlin day the run was finished on, `2026-12-23`. */
  day: string;
}

export interface DrillRecord {
  /** Newest first. */
  runs: DrillRun[];
  /** The best score per scope. */
  best: Record<string, number>;
}

export const EMPTY_DRILL: DrillRecord = { runs: [], best: {} };

/** The record after one more run. */
export function withDrillRun(record: DrillRecord, run: DrillRun): DrillRecord {
  return { runs: [run, ...record.runs], best: { ...record.best, [run.scope]: Math.max(record.best[run.scope] ?? 0, run.score) } };
}
