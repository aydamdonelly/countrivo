import "server-only";

import { randomInt } from "node:crypto";
import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { REGION_WORDS, type QuizRegion } from "@/content/quiz-regions";
import { dailyRefs } from "@/features/play/server";
import type { HostProps } from "@/games/types";
import { countryName } from "@/i18n/countries";
import type { Locale } from "@/i18n/locale";
import { readActivity } from "@/lib/daily-activity";
import { scopeCountries } from "@/lib/data/quiz";
import { deviceDailySessionRows } from "@/server/anonymous-runs";
import { getClock } from "@/server/clock";
import { todayView } from "@/server/day-table";
import { getEdition } from "@/server/edition";
import { GUEST_VIEWER } from "@/ui/types";
import { MAP_BEST_COOKIE } from "@/lib/game-logic/map-quiz/engine";
import { MapQuiz } from "./map-quiz-entry";

interface MapBoardRequest {
  region: QuizRegion;
  locale: Locale;
  /** The page of the quiz without a language. */
  path: string;
  /** The page's headline and the line under it. */
  intro: { title: string; line: string };
  /** The name in the bar and on the result. */
  title: string;
}

function bestOf(cookie: string | undefined, region: QuizRegion): number | null {
  for (const part of (cookie ?? "").split(".")) {
    const [set, score] = part.split(":");
    if (set === region && /^\d{1,2}$/.test(score ?? "")) return Number(score);
  }
  return null;
}

/**
 * The map quiz of a page, ready to play in the first HTML. It stands in the frame of every game in the
 * colour of the daily map game, as practice: nothing of it is saved on the server and it never touches a
 * leaderboard. The ten countries are dealt in the browser from the seed handed over here.
 */
export async function openMapQuiz({ region, locale, path, intro, title }: MapBoardRequest): Promise<ReactNode> {
  const [clock, edition, jar] = await Promise.all([getClock(), getEdition(), cookies()]);
  const [todayRows, day] = await Promise.all([deviceDailySessionRows(clock.dateKey, edition), todayView(null)]);
  const host: HostProps = {
    slug: "pinpoint", title, displayTitle: title, dateKey: clock.dateKey, edition, mode: "practice", seed: 0, log: "", startedAt: new Date(clock.now).toISOString(),
    activity: readActivity(jar.get("cv_activity")?.value, clock.dateKey), challenge: undefined,
    viewer: { signedIn: false, name: null, crest: null, streak: GUEST_VIEWER.streak }, resetAt: clock.resetAt, serverNow: clock.now,
    streakBefore: 0, dailies: dailyRefs(), shotToday: todayRows.filter(row => row.status === "complete").map(row => row.game_slug),
    dayScores: Object.fromEntries(todayRows.flatMap(row => row.status === "complete" && row.score_display ? [[row.game_slug, row.score_display]] : [])),
    friendsToday: null, friendCount: 0, friendScores: [], shots: null, practiceBest: null, day, embedded: true, intro, archived: false,
  };
  const words = REGION_WORDS[locale][region];
  const countries = scopeCountries(region).map(country => ({ iso3: country.iso3, iso2: country.iso2, name: countryName(locale, country.iso3, country.displayName) }));
  const unit = locale === "de" ? `Länder ${words.of} auf der Karte` : `countries ${words.of} on the map`;
  return <>
    <MapQuiz host={host} region={region} scope={words.name} unit={unit} path={path} countries={countries} seed={randomInt(1, 2 ** 31 - 1)} best={bestOf(jar.get(MAP_BEST_COOKIE)?.value, region)} />
    <noscript><p className="t-body" style={{ padding: "16px" }}>{locale === "de" ? "Das Kartenquiz braucht JavaScript. Die Liste aller Länder steht weiter unten." : "The map quiz needs JavaScript. The list of every country is further down this page."}</p></noscript>
  </>;
}
