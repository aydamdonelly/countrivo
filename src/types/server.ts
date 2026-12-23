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
  scoreNormalized: number;
  rankDaily: number | null;
  percentile: number | null;
  isPersonalBest: boolean;
  resultJson: Record<string, unknown>;
  completedAt: string;
  placeCountry?: string | null;
  moderationHidden?: boolean;
  dailyNameCount?: number;
  /** Hypothetical standing among real published scores, including this private result once. */
  rankPreview?: { rank: number; playerCount: number };
  /** Small, public score window. Private names and game answers never enter these rows. */
  leaderboard?: { available: boolean; entries: ResultLeaderboardEntry[]; playerCount: number; gameSlug?: string; dateKey?: string; gapBeforeYou?: boolean };
  /** Standing among every real run of this game. Absent for practice, for a population under 50 runs and whenever it could not be read. */
  crowd?: CrowdStanding;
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

export interface ResultLeaderboardEntry {
  runId: number;
  displayName: string;
  scoreDisplay: string;
  scoreSortValue: number;
  rank: number;
  /** ISO 3166-1 alpha-2 of the flag the player chose to show, if any. */
  countryCode?: string | null;
  /** Places between the previous listed row and this one are omitted. */
  gapBefore?: boolean;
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
  rankDaily: number;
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
  percentile: number | null;
  resultJson: Record<string, unknown> | null;
  seed: number | null;
  completedAt: string;
}

export interface UserGameStats {
  bestScoreRaw: number;
  bestScoreMax: number;
  bestSortValue: number;
  avgSortValue: number;
  totalRuns: number;
  totalDailyRuns: number;
  lastPlayedAt: string | null;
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
