import "server-only";

import { EMPTY_DRILL, type DrillRecord, type DrillRun } from "@/types/drill";
import { gameDatabase, readDeviceId } from "./anonymous-identity";

/** The newest finished runs a best is read from. A device with more keeps the best of these. */
const RECENT = 50;
const BUDGET_MS = 2500;

interface DrillRow {
  score_raw: number | null;
  score_max: number | null;
  date_key: string;
  result_json: Record<string, unknown> | null;
}

/**
 * This device's last runs of a practice drill and its best per set. Read for the first HTML of the drill's
 * page; a database that does not answer in time leaves the column empty and never holds the board back.
 */
export async function deviceDrillRecord(slug: string): Promise<DrillRecord> {
  const device = await readDeviceId();
  if (!device) return EMPTY_DRILL;
  try {
    const { data, error } = await gameDatabase().from("countrivo_runs").select("score_raw,score_max,date_key,result_json")
      .eq("device_id", device).eq("game_slug", slug).eq("mode", "practice").eq("status", "complete")
      .order("completed_at", { ascending: false }).limit(RECENT).abortSignal(AbortSignal.timeout(BUDGET_MS)).returns<DrillRow[]>();
    if (error || !data) return EMPTY_DRILL;
    const runs: DrillRun[] = data.flatMap(row => {
      if (row.score_raw === null) return [];
      const region = row.result_json?.region;
      return [{ score: Number(row.score_raw), of: slug === "capital-quiz" ? Number(row.score_max ?? 0) || null : null, scope: typeof region === "string" && region !== "world" ? region : "", day: row.date_key }];
    });
    const best: Record<string, number> = {};
    for (const run of runs) best[run.scope] = Math.max(best[run.scope] ?? 0, run.score);
    return { runs, best };
  } catch {
    return EMPTY_DRILL;
  }
}
