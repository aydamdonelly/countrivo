import type { DayView } from "@/types/day";

export interface ServerGameRun {
  challengeUrl?: string;
  displayName?: string | null;
  id: number;
  gameSlug: string;
  mode: string;
  dailyDate: string | null;
  scoreRaw: number;
  scoreMax: number;
  scoreDisplay: string;
  scoreSortValue: number;
  /** The place among today's players of this game; null for practice and where it could not be read. */
  rankDaily: number | null;
  resultJson: Record<string, unknown>;
  completedAt: string;
  placeCountry?: string | null;
  moderationHidden?: boolean;
  /** Players on that board, this run included. */
  dailyNameCount?: number;
  /** Standing among every real run of this game. Absent for practice, for a population under 50 runs and whenever it could not be read. */
  crowd?: CrowdStanding;
  /** Today with this result in it: the board, the day's table and what the result did to it. A finished daily of today only. */
  day?: DayView;
}

/**
 * Where a finished daily run stands among all real completed daily runs of the same game
 * and scoring format, every date. Aggregates only: no run, name or device is in here.
 */
export interface CrowdStanding {
  /** Runs compared. Never below 50. */
  total: number;
  /** Whole percent of those runs with a strictly worse result, rounded down, 0 to 99. */
  percent: number;
  /** No run in the population has a strictly better result. */
  top: boolean;
  /** One bar per bucket, worst results first: height in percent of the tallest bar, 0 for an empty bucket. */
  bars: number[];
  /** Index of the bar this run falls into. */
  you: number;
  /** Captions under the first and the last bar. */
  low: string;
  high: string;
}

export interface LeaderboardEntry {
  runId: number;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  scoreRaw: number;
  scoreMax: number;
  scoreDisplay: string;
  scoreSortValue: number;
  /** Null for a result without a point, a flag or the country found: it has no place. */
  rankDaily: number | null;
  percentile: number;
  countryCode?: string | null;
}

export interface RunDetail {
  runId: number;
  isOwn?: boolean;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  gameSlug: string;
  dailyDate: string;
  scoreRaw: number;
  scoreMax: number;
  scoreDisplay: string;
  scoreSortValue: number;
  rankDaily: number | null;
  resultJson: Record<string, unknown> | null;
  seed: number | null;
  completedAt: string;
}

export interface DailySummary {
  playerCount: number;
  avgScore: number;
  topScoreRaw: number | null;
  topScoreDisplay: string | null;
}

export interface Profile {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  countryCode: string | null;
  streakCurrent: number;
  streakLongest: number;
  lastDailyDate: string | null;
  createdAt: string;
}
