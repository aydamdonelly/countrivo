import "server-only";

import { unstable_cache } from "next/cache";
import { dateOffset } from "@/lib/daily-activity";
import { personName } from "@/lib/game-logic/country-draft/german";
import type { DraftBestSeat } from "@/lib/game-logic/country-draft/public-view";
import { seatIndex } from "@/lib/game-logic/country-draft/types";
import type { Locale } from "@/i18n/locale";
import { gameDatabase } from "./anonymous-identity";

interface Stored { slug: string; name: string; seat: number; points: number }

function isStored(value: unknown): value is Stored {
  return typeof value === "object" && value !== null
    && "slug" in value && typeof value.slug === "string" && "name" in value && typeof value.name === "string"
    && "seat" in value && typeof value.seat === "number" && "points" in value && typeof value.points === "number";
}

/*
 * The best single seat anybody filled on the board of a closed day: the top runs of that day, their five
 * seats, the one with the most points. One small read per day and hour, real players only (simulated rivals
 * never stand in this table). A day is closed, so nothing of today's board is told.
 */
const readBestSeat = unstable_cache(async (dateKey: string): Promise<Stored | null> => {
  const { data, error } = await gameDatabase().from("countrivo_runs").select("result_json")
    .eq("game_slug", "country-draft").eq("mode", "daily").eq("status", "complete").eq("date_key", dateKey)
    .order("score_sort_value", { ascending: false }).limit(5).abortSignal(AbortSignal.timeout(3000))
    .returns<{ result_json: { appointments?: unknown } | null }[]>();
  // A read that failed is not a day without players: thrown, it is not kept for an hour as one.
  if (error) throw new Error("Could not read yesterday's draft");
  let best: Stored | null = null;
  for (const row of data ?? []) {
    const seats = Array.isArray(row.result_json?.appointments) ? row.result_json.appointments.filter(isStored) : [];
    for (const seat of seats) if (!best || seat.points > best.points) best = { slug: seat.slug, name: seat.name, seat: seat.seat, points: seat.points };
  }
  return best;
}, ["draft-best-seat-v1"], { revalidate: 3600 });

/** `Bolívar as Leader, 35`: yesterday's best seat for the first screen of today's draft, or null when nobody finished one or the read failed. */
export async function draftYesterdayBest(today: string, locale: Locale): Promise<DraftBestSeat | null> {
  const best = await readBestSeat(dateOffset(today, -1)).catch(() => null);
  const seat = best ? seatIndex(best.seat) : null;
  return best && seat !== null ? { name: personName(best, locale), seat, points: best.points } : null;
}
