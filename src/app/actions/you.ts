"use server";

import { gameDatabase, guestNameOf, readDeviceId } from "@/server/anonymous-identity";
import { invalidateAnonymousLeaderboards } from "@/server/leaderboard-cache";
import { revalidatePage } from "@/server/revalidate";

/**
 * Takes this device's name and flag off every result it ever published, today's and older ones. The results
 * stay and count as a guest's; with no named result left, new results are guests' too until a name is typed again.
 * Only ever removes: nothing is published here, so no name check and no throttle is passed by.
 */
export async function removeMyName(): Promise<{ success: boolean }> {
  try {
    const device = await readDeviceId();
    if (!device) return { success: true };
    const guest = guestNameOf(device);
    const { error } = await gameDatabase().from("countrivo_runs").update({ display_name: guest, place_country_code: null })
      .eq("device_id", device).neq("display_name", guest).abortSignal(AbortSignal.timeout(8000));
    if (error) return { success: false };
    invalidateAnonymousLeaderboards();
    revalidatePage("/");
    return { success: true };
  } catch {
    return { success: false };
  }
}
