"use server";

import { anonymousSummary, anonymousRunDetail } from "@/server/anonymous-runs";
import type { RunDetail, DailySummary } from "@/types/server";

/** One finished daily run as its own page shows it. */
export async function getRunDetail(runId: number): Promise<RunDetail | null> {
  return anonymousRunDetail(runId);
}

/** How many played a daily, and the best result. */
export async function getDailySummary(gameSlug: string, dateKey: string): Promise<DailySummary> {
  return anonymousSummary(gameSlug, dateKey);
}
