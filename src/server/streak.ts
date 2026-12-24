import "server-only";
import { cookies } from "next/headers";
import { dateOffset } from "@/lib/daily-activity";
import { getClock } from "./clock";

/** This device's daily streak as its cookie tells it; 0 once a day was missed. */
export async function deviceStreak(): Promise<number> {
  const [store, clock] = await Promise.all([cookies(), getClock()]);
  try {
    const value: unknown = JSON.parse(store.get("cv_streak")?.value ?? "null");
    if (value && typeof value === "object" && "count" in value && typeof value.count === "number" && "day" in value && (value.day === clock.dateKey || value.day === dateOffset(clock.dateKey, -1))) return value.count;
  } catch { /* A cleared or older cookie starts a fresh device streak. */ }
  return 0;
}
