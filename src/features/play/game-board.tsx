import "server-only";

import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import type { Locale } from "@/i18n/locale";
import { getGameBySlug } from "@/lib/data/games";
import { createRunTicket, dailyBoardSeed, readRunTicket } from "@/server/anonymous-identity";
import { deviceDailySessionRows } from "@/server/anonymous-runs";
import { gameModule as higherCore } from "@/games/higher-or-lower/module";
import { higherView, statView, quickProject, statSessionModule, higherSessionModule, prepareFlagSession } from "@/server/quick-sessions";
import { preserveGenericBoard } from "@/server/replay-submission";
import { prepareGameSession, type SessionSeed } from "@/server/game-sessions";
import { flagMixerSessionModule, flagMixerSessionView, outdatedEstimatePractice, sizeUpSessionModule, sizeUpSessionView } from "@/server/estimate-sessions";
import { getClock } from "@/server/clock";
import { getEdition } from "@/server/edition";
import { readProgress } from "@/server/progress";
import { GUEST_VIEWER, type Mode } from "@/ui/types";
import type { HostProps, PlayableSlug } from "@/games/types";
import { CODECS, HOSTS } from "@/games/registry";
import { blindSessionModule, blindView } from "@/server/blind-session";
import { draftSessionModule, draftCountryUnavailable } from "@/server/draft-module";
import { draftYesterdayBest } from "@/server/draft-yesterday";
import { getArchivedBoard } from "@/server/board-snapshots";
import { practiceSeedFor } from "@/server/practice-seeds";
import { NoScriptGame, type NoScriptBoards } from "@/features/play/no-script-game";
import { gameModule as geo } from "@/games/geo-wordle/module";
import { gameModule as pinpoint } from "@/games/pinpoint/module";
import { draftReviewView } from "@/lib/game-logic/country-draft/public-view";
import { geoWordleView } from "@/lib/game-logic/geo-wordle/engine";
import { pinpointView } from "@/lib/game-logic/pinpoint/engine";
import { dailyRefs } from "@/features/play/server";
import { readActivity } from "@/lib/daily-activity";
import { readPlayChallenge } from "@/server/challenges";
import { todayView } from "@/server/day-table";
import { FLAG_REGION_TITLE, isFlagPracticeRegion } from "@/lib/game-logic/flag-quiz/regions";
import { isCapitalRegion } from "@/lib/game-logic/capital-quiz/engine";
import { codec as capitalCodec } from "@/games/capital-quiz/codec";
import { deviceDrillRecord } from "@/server/drill-runs";
import { dayStamp } from "./day-stamp";

/**
 * How far this device has played today, for the page of a daily (day-fresh.tsx). The rows are the ones the
 * board read in this request. Without them the stamp is empty, and a page with an empty stamp is only ever
 * asked for once more.
 */
export async function todayStamp(): Promise<{ dateKey: string; stamp: string }> {
  const clock = await getClock();
  try {
    return { dateKey: clock.dateKey, stamp: dayStamp(await deviceDailySessionRows(clock.dateKey, await getEdition())) };
  } catch {
    return { dateKey: clock.dateKey, stamp: "" };
  }
}

/** What the address of a board may ask for. */
export interface BoardQuery {
  mode?: string;
  date?: string;
  country?: string;
  stat?: string;
  region?: string;
  resume?: string;
  challenge?: string;
}

interface BoardRequest {
  slug: PlayableSlug;
  locale: Locale;
  query: BoardQuery;
  /** The board stands on a page with a headline of its own. */
  embedded?: boolean;
  intro?: HostProps["intro"];
  aside?: ReactNode;
}

/** What a server-owned session hands its host, whichever game it is. */
interface Session {
  sessionToken: string;
  revision: number;
  run?: HostProps["savedRun"];
  publishedName?: string | null;
  reset?: boolean;
  error?: string;
}

const NOTES = {
  en: {
    fresh: "Practice was updated. Here is a fresh board.",
    draftCountry: "This country is in today’s daily Draft. Practice uses other countries until tomorrow.",
    higherStat: "That statistic is on today’s daily board. Practice uses another statistic until tomorrow.",
    drillScripts: "This practice round needs JavaScript. Country Draft, GeoWordle, Higher or Lower, Stat Guesser, Flag Mixer, Size Up and Blind Pick can be played without it.",
  },
  de: {
    fresh: "Die Übung wurde erneuert. Hier ist ein frisches Spiel.",
    draftCountry: "Dieses Land kommt heute im täglichen Country Draft vor. Bis morgen übst du mit anderen Ländern.",
    higherStat: "Diese Statistik kommt heute im Tagesspiel vor. Bis morgen übst du mit einer anderen.",
    drillScripts: "Diese Übungsrunde braucht JavaScript. Country Draft, GeoWordle, Higher or Lower, Stat Guesser, Flag Mixer, Size Up und Blind Pick lassen sich ohne spielen.",
  },
} as const;

/**
 * What this device has finished today, for the chain beside the board. A daily reads its sessions anyway; a practice
 * board does without that read, because the day's table already names this device's results.
 */
function finishedToday(rows: Awaited<ReturnType<typeof deviceDailySessionRows>> | null, day: HostProps["day"]): Pick<HostProps, "shotToday" | "dayScores"> {
  const done = rows ? rows.filter(row => row.status === "complete").map(row => [row.game_slug, row.score_display ?? ""] as const)
    : Object.entries(day?.available ? day.games : {}).flatMap(([slug, line]) => line.you ? [[slug, line.you.display] as const] : []);
  return { shotToday: done.map(([slug]) => slug), dayScores: Object.fromEntries(done.filter(([, score]) => score)) };
}

/**
 * The board of one game, ready to play in the first HTML: today's daily, an archived day or a
 * practice board. A function and not a component, so a page can catch a board that cannot be
 * opened and still show everything else it holds.
 */
export async function openGameBoard({ slug, locale, query, embedded, intro, aside }: BoardRequest): Promise<ReactNode> {
  const [clock, launchEdition, jar] = await Promise.all([getClock(), getEdition(), cookies()]);
  const game = getGameBySlug(slug);
  if (!game) notFound();
  const notes = NOTES[locale];
  const resumeToken = query.mode === "practice" && query.resume === "1" ? jar.get(`cv_nojs_${slug}`)?.value : undefined;
  const resumed = resumeToken ? readRunTicket(resumeToken) : null;
  let mode: Mode = query.mode !== "practice" && game.availableModes.includes("daily") ? "daily" : "practice";
  let dateKey = clock.dateKey, edition = launchEdition;
  let archived = false;
  let seed: number;
  if (query.date || resumed?.archived) {
    const requestedDate = query.date ?? resumed?.dateKey ?? "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(requestedDate) || requestedDate >= clock.dateKey) notFound();
    const board = await getArchivedBoard(slug, requestedDate);
    if (!board) notFound();
    dateKey = board.date_key; edition = board.edition; seed = board.seed; mode = "practice"; archived = true;
  } else if (resumed?.slug === slug && resumed.mode === "practice" && !outdatedEstimatePractice(resumed)) {
    dateKey = resumed.dateKey; edition = resumed.edition; seed = resumed.seed; mode = "practice";
  // An outdated practice ticket of Flag Mixer or Size Up is restarted by the session layer: the fresh board is asked for today, not for the ticket's day.
  } else seed = mode === "daily" ? dailyBoardSeed(slug, dateKey, edition) : await practiceSeedFor(slug, dateKey, edition);
  const practiceCountry = query.country && /^[A-Z]{3}$/.test(query.country) ? query.country : resumed?.practiceCountry;
  const practiceStat = query.stat && /^[a-z0-9-]{1,48}$/.test(query.stat) ? query.stat : resumed?.practiceStat;
  // Regional ten-flag practice (/quiz/flags-of-africa and friends); Flag Quiz only.
  const practiceRegion = slug === "flag-quiz" && mode === "practice" && !archived ? [query.region, resumed?.practiceRegion].find(isFlagPracticeRegion) : undefined;
  // Capital Quiz opens on a continent when a /quiz page asks for one: the board starts from
  // the same seed with the continent filter already applied, and the filter stays changeable.
  const capitalRegion = slug === "capital-quiz" && mode === "practice" && !archived && isCapitalRegion(query.region) && query.region !== "world" ? query.region : undefined;
  const dailies = dailyRefs();
  const startedAt = new Date(clock.now).toISOString();
  const sessionSeed: SessionSeed = { slug, seed, mode, dateKey, edition, startedAt, archived, practiceCountry, practiceStat, practiceRegion, resumeToken, locale };
  const todayRowsPromise = mode === "daily" ? deviceDailySessionRows(dateKey, edition) : Promise.resolve([]);
  const knownRun = mode === "daily" ? todayRowsPromise.then(rows => rows.find(row => row.game_slug === slug) ?? null) : undefined;
  // Resolve the immutable board while this browser's saved state and challenge are read.
  const commonPromise = Promise.all([todayRowsPromise, readPlayChallenge(query.challenge, { slug, dateKey, edition, mode, archived }), todayView(game.availableModes.includes("daily") ? slug : null)]).then(([todayRows, challenge, day]): HostProps => ({
    slug, title: game.title, displayTitle: practiceRegion ? FLAG_REGION_TITLE[locale][practiceRegion] : undefined, dateKey, edition, mode,
    // The board's seed stays on the server: a host gets the sanitized view and a sealed ticket.
    seed: 0, log: "", startedAt,
    activity: readActivity(jar.get("cv_activity")?.value, clock.dateKey), challenge,
    viewer: { signedIn: false, name: null, crest: null, streak: GUEST_VIEWER.streak }, resetAt: clock.resetAt, serverNow: clock.now,
    streakBefore: 0, dailies, ...finishedToday(mode === "daily" ? todayRows : null, day),
    friendsToday: null, friendCount: 0, friendScores: [], shots: null, practiceBest: null, day, embedded, intro, aside, archived,
  }));
  const Host = HOSTS[slug];
  /** What the last form of this game had to say, for a browser without scripts. */
  const noteFor = (game: string) => { const said = jar.get("cv_nojs_note")?.value; return said?.startsWith(`${game}|`) ? said.slice(game.length + 1) : undefined; };
  /** The board of a server-owned session and its version for browsers without scripts. */
  const session = (common: HostProps, live: Session, view: Partial<HostProps>, plain: NoScriptBoards, note?: string | null) => <>
    <div className="cv-js-game"><Host {...common} {...view} note={note ?? undefined} sessionToken={live.sessionToken} sessionRevision={live.revision} savedRun={live.run} publishedName={live.publishedName} /></div>
    <NoScriptGame slug={slug} locale={locale} token={live.sessionToken} revision={live.revision} run={live.run} name={live.publishedName} note={noteFor(slug)} today={common} embedded={embedded} {...plain} />
  </>;

  if (slug === "country-draft") {
    const [live, common, yesterday] = await Promise.all([
      draftSessionModule(mode, dateKey, edition, practiceCountry).then(module => prepareGameSession(module, (state, language) => draftReviewView(state, { mode, dateKey, today: clock.dateKey }, language), sessionSeed, knownRun)),
      commonPromise,
      // The line under the first three countries: yesterday's best seat, from a closed day.
      mode === "daily" ? draftYesterdayBest(clock.dateKey, locale) : null,
    ]);
    const unavailable = mode === "practice" && practiceCountry && !archived && await draftCountryUnavailable(practiceCountry, dateKey, edition);
    const draft = { ...live.view, yesterday };
    return session(common, live, { draftView: draft }, { draft }, live.reset ? live.error : unavailable ? notes.draftCountry : null);
  }
  if (slug === "geo-wordle") {
    const [live, common] = await Promise.all([prepareGameSession(geo, (state, locale) => geoWordleView(state, locale), sessionSeed, knownRun), commonPromise]);
    return session(common, live, { geoWordleView: live.view }, { geo: live.view });
  }
  if (slug === "pinpoint") {
    const [live, common] = await Promise.all([prepareGameSession(pinpoint, (state, locale) => pinpointView(state, locale), sessionSeed, knownRun), commonPromise]);
    return session(common, live, { pinpointView: live.view }, {});
  }
  if (slug === "flag-mixer") {
    const [live, common] = await Promise.all([
      flagMixerSessionModule(mode, dateKey, edition, archived).then(module => prepareGameSession(module, flagMixerSessionView, sessionSeed, knownRun)),
      commonPromise,
    ]);
    return session(common, live, { flagMixerView: live.view }, { mixer: live.view }, live.reset ? notes.fresh : null);
  }
  if (slug === "size-up") {
    // The two outlines of a round travel in the view, normalised to equal area.
    const [live, common] = await Promise.all([
      sizeUpSessionModule(mode, dateKey, edition, archived).then(module => prepareGameSession(module, sizeUpSessionView, sessionSeed, knownRun)),
      commonPromise,
    ]);
    return session(common, live, { sizeUpView: live.view }, { size: live.view }, live.reset ? notes.fresh : null);
  }
  if (slug === "higher-or-lower" || slug === "flag-quiz" || slug === "stat-guesser") {
    const requestedStatBlocked = slug === "higher-or-lower" && mode === "practice" && practiceStat && higherCore.create(dailyBoardSeed(slug, dateKey, edition), "daily", dateKey).g.stat === practiceStat;
    const livePromise = slug === "higher-or-lower" ? higherSessionModule(mode, dateKey, edition, practiceStat).then(module => prepareGameSession(module, quickProject(higherView, mode, dateKey), sessionSeed, knownRun))
      : slug === "flag-quiz" ? prepareFlagSession(sessionSeed, knownRun)
      : statSessionModule(mode, dateKey, edition, practiceCountry, practiceStat).then(module => prepareGameSession(module, quickProject(statView, mode, dateKey), sessionSeed, knownRun));
    const [live, common] = await Promise.all([livePromise, commonPromise]);
    return session(common, live, { quickView: live.view }, { quick: live.view }, requestedStatBlocked ? notes.higherStat : null);
  }
  if (slug === "blind-pick") {
    const [live, common] = await Promise.all([prepareGameSession(blindSessionModule(sessionSeed.resumeToken), (state, language) => blindView(state, language), sessionSeed, knownRun), commonPromise]);
    return session(common, live, { blindPickView: live.view }, { blind: live.view });
  }

  // The two practice drills keep their run in the browser and are replayed on the server when they are saved.
  const [common, drill] = await Promise.all([commonPromise, deviceDrillRecord(slug)]);
  const progress = mode === "daily" ? readProgress(jar, slug, dateKey, edition, CODECS[slug]) : null;
  const runStartedAt = progress?.startedAt ?? startedAt;
  const ticket = createRunTicket({ slug, mode, dateKey, edition, seed, startedAt: runStartedAt });
  const decodedTicket = readRunTicket(ticket);
  if (decodedTicket) await preserveGenericBoard(decodedTicket);
  const presetLog = capitalRegion ? capitalCodec.enc([{ t: "region", r: capitalRegion }]) : "";
  return <>
    <Host {...common} seed={seed} startedAt={runStartedAt} log={progress?.log ?? presetLog} runTicket={ticket} drill={drill} />
    <noscript><p className="t-body" style={{ padding: "16px" }}>{notes.drillScripts}</p></noscript>
  </>;
}
