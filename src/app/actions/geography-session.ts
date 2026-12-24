"use server";

import { practiceSeedFor } from "@/server/practice-seeds";
import { gameModule as geoWordle, type GeoCommitAction } from "@/games/geo-wordle/module";
import { gameModule as pinpoint, type PinpointAction } from "@/games/pinpoint/module";
import { geoWordleView } from "@/lib/game-logic/geo-wordle/engine";
import { pinpointView } from "@/lib/game-logic/pinpoint/engine";
import { getTodayDateKey } from "@/lib/daily-seed";
import { getEdition } from "@/server/edition";
import type { Locale } from "@/i18n/locale";
import { commitGameSession, prepareGameSession } from "@/server/game-sessions";

export async function commitGeoWordleSession(input: { sessionToken: string; revision: number; action: GeoCommitAction; locale?: Locale }) {
  return commitGameSession(geoWordle, (state, locale) => geoWordleView(state, locale), input);
}

export async function commitPinpointSession(input: { sessionToken: string; revision: number; action: PinpointAction; locale?: Locale }) {
  return commitGameSession(pinpoint, (state, locale) => pinpointView(state, locale), input);
}

export async function startGeoWordlePractice(locale?: Locale) {
  const dateKey=getTodayDateKey(),edition=await getEdition();
  return prepareGameSession(geoWordle, (state, locale) => geoWordleView(state, locale), { slug: "geo-wordle", mode: "practice", dateKey, locale,
    edition, seed: await practiceSeedFor("geo-wordle",dateKey,edition), startedAt: new Date().toISOString() });
}

export async function startPinpointPractice(locale?: Locale) {
  const dateKey=getTodayDateKey(),edition=await getEdition();
  return prepareGameSession(pinpoint, (state, locale) => pinpointView(state, locale), { slug: "pinpoint", mode: "practice", dateKey, locale,
    edition, seed: await practiceSeedFor("pinpoint",dateKey,edition), startedAt: new Date().toISOString() });
}
