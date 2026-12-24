import { cache } from "react";
import { getTodayDateKey, msUntilReset } from "@/lib/daily-seed";
import type { Clock } from "@/ui/types";

/**
 * The server clock (blueprint 9.1 step 4): one snapshot per request. Countdowns are seeded
 * from `resetAt` and `now`, so the first client render prints the same string the server
 * did; no client-side date math happens on the first render anywhere.
 */
export const getClock = cache(async (): Promise<Clock> => {
  const now = Date.now();
  return { now, dateKey: getTodayDateKey(), resetAt: now + msUntilReset() };
});
