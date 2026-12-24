"use server";

/* This week's place: the one guess. Everything is decided in src/server/weekly.ts. */
import { isLocale } from "@/i18n/locale";
import type { GuessReply } from "@/lib/weekly/types";
import { commitWeekGuess } from "@/server/weekly";

export async function guessWeekPlace(input: { week: string; lat: number; lon: number; locale?: string } | null | undefined): Promise<GuessReply> {
  if (!input || typeof input !== "object") return { ok: false, reason: "invalid" };
  return commitWeekGuess({ week: input.week, lat: input.lat, lon: input.lon }, isLocale(input.locale) ? input.locale : "en");
}
