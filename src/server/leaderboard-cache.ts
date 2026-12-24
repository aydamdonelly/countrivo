import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { updateTag } from "next/cache";
import { gameDatabase, readDeviceId, verifyValue } from "./anonymous-identity";

/** Every cached public board carries this tag; a finished run or a changed name renews them all. */
export const LEADERBOARD_TAG = "anonymous-leaderboards";
export function invalidateAnonymousLeaderboards(): void { updateTag(LEADERBOARD_TAG); }

/** The public scores share a cache; device-specific hidden publishers never do. */
export const blockedLeaderboardRuns = cache(async (slug: string, dateKey: string, edition: string): Promise<{ ids: number[]; enabled: boolean }> => {
  const flag = (await cookies()).get("cv_blocks")?.value;
  if (!flag || verifyValue(flag) !== "enabled") return { ids: [], enabled: false };
  const device = await readDeviceId();
  if (!device) return { ids: [], enabled: false };
  const { data, error } = await gameDatabase().rpc("countrivo_blocked_names", { p_viewer: device, p_slug: slug, p_day: dateKey, p_edition: edition })
    .abortSignal(AbortSignal.timeout(6000)).returns<{ run_id: number }[]>();
  if (error) throw new Error("Your blocked-player settings could not be opened. Try again.");
  return { ids: (Array.isArray(data) ? data : []).map(row => row.run_id), enabled: true };
});
