import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { getGameBySlug } from "@/lib/data/games";
import { createRunTicket, dailyBoardSeed, readRunTicket } from "@/server/anonymous-identity";
import { deviceDailySessionRows, mapAnonymousRun, anonymousSummary } from "@/server/anonymous-runs";
import { gameModule as higherCore } from "@/games/higher-or-lower/module";
import { higherView, statView, quickProject, statSessionModule, higherSessionModule, prepareFlagSession } from "@/server/quick-sessions";
import { preserveGenericBoard } from "@/server/replay-submission";
import { prepareGameSession } from "@/server/game-sessions";
import { flagMixerSessionModule, flagMixerSessionView, outdatedEstimatePractice, sizeUpSessionModule, sizeUpSessionView } from "@/server/estimate-sessions";
import { getClock } from "@/server/clock";
import { getEdition } from "@/server/edition";
import { readProgress, readDone } from "@/server/progress";
import { NextDailies } from "@/ui/next-dailies";
import { ResultPanel } from "@/ui/result-panel";
import { GUEST_VIEWER, type Mode } from "@/ui/types";
import { CODECS, HOSTS, isPlayable } from "@/games/registry";
import { blindSessionModule, blindView } from "@/server/blind-session";
import { draftSessionModule, draftCountryUnavailable } from "@/server/draft-module";
import { getArchivedBoard } from "@/server/board-snapshots";
import { practiceSeedFor } from "@/server/practice-seeds";
import { NoScriptGame } from "@/features/play/no-script-game";
import { gameModule as geo } from "@/games/geo-wordle/module";
import { gameModule as pinpoint } from "@/games/pinpoint/module";
import { draftReviewView } from "@/lib/game-logic/country-draft/public-view";
import { geoWordleView } from "@/lib/game-logic/geo-wordle/engine";
import { pinpointView } from "@/lib/game-logic/pinpoint/engine";
import { PlayFrame } from "@/features/play/play-frame";
import { LeaderboardEntryForm } from "@/features/play/leaderboard-entry";
import { dailyMetas, dailyRefs, nextDailyMeta } from "@/features/play/server";
import { readActivity } from '@/lib/daily-activity';
import { readPlayChallenge } from '@/server/challenges';
import { FLAG_REGION_TITLE, isFlagPracticeRegion } from '@/lib/game-logic/flag-quiz/regions';
import { isCapitalRegion } from '@/lib/game-logic/capital-quiz/engine';
import { codec as capitalCodec } from '@/games/capital-quiz/codec';

export const dynamic = "force-dynamic";
interface Props { params: Promise<{ slug: string }>; searchParams: Promise<{ mode?: string; date?: string; country?: string; stat?: string; region?: string; resume?: string; challenge?: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const meta = getGameBySlug(slug);
  return { title: meta ? `${meta.title} · Play` : "Play", robots: { index: false, follow: true } };
}

export default async function PlayPage({ params, searchParams }: Props) {
  const [{ slug }, query, clock, launchEdition, jar] = await Promise.all([params, searchParams, getClock(), getEdition(), cookies()]);
  if (!isPlayable(slug)) notFound();
  const game = getGameBySlug(slug);
  if (!game) notFound();
  const requestedMode = query.mode;
  const resumeToken = requestedMode === "practice" && query.resume === "1" ? jar.get(`cv_nojs_${slug}`)?.value : undefined;
  const resumed = resumeToken ? readRunTicket(resumeToken) : null;
  let mode: Mode = requestedMode !== "practice" && game.availableModes.includes("daily") ? "daily" : "practice";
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
  const practiceRegion = slug === 'flag-quiz' && mode === 'practice' && !archived ? [query.region, resumed?.practiceRegion].find(isFlagPracticeRegion) : undefined;
  // Capital Quiz opens on a continent when a /quiz page asks for one: the board starts from
  // the same seed with the continent filter already applied, and the filter stays changeable.
  const capitalRegion = slug === 'capital-quiz' && mode === 'practice' && !archived && isCapitalRegion(query.region) && query.region !== 'world' ? query.region : undefined;
  const dailies = dailyRefs();
  const startedAt = new Date(clock.now).toISOString();
  const sessionSeed = { slug, seed, mode, dateKey, edition, startedAt, archived, practiceCountry, practiceStat, practiceRegion, resumeToken };
  const todayRowsPromise = mode === "daily" ? deviceDailySessionRows(dateKey, edition) : Promise.resolve([]);
  const knownRun = mode === "daily" ? todayRowsPromise.then(rows => rows.find(row => row.game_slug === slug) ?? null) : undefined;
  // Resolve the immutable board while this browser's saved state and challenge are read.
  const commonPromise = Promise.all([todayRowsPromise, readPlayChallenge(query.challenge, { slug, dateKey, edition, mode, archived })]).then(([todayRows, challenge]) => ({
    slug, title: game.title, displayTitle: practiceRegion ? FLAG_REGION_TITLE[practiceRegion] : undefined, dateKey, edition, mode, seed, startedAt,
    activity: readActivity(jar.get('cv_activity')?.value, clock.dateKey), challenge,
    viewer: { signedIn: false, name: null, crest: null, streak: GUEST_VIEWER.streak }, resetAt: clock.resetAt, serverNow: clock.now,
    streakBefore: 0, dailies, shotToday: todayRows.filter(row => row.status === 'complete').map(row => row.game_slug),
    dayScores: Object.fromEntries(todayRows.flatMap(row => row.status === 'complete' && row.score_display ? [[row.game_slug, row.score_display]] : [])),
    friendsToday: null, friendCount: 0, friendScores: [], shots: null, practiceBest: null,
  }));
  const Host = HOSTS[slug];
  if (slug === "country-draft" || slug === "geo-wordle" || slug === "pinpoint") {
    if (slug === "country-draft") {
      const [specific, common] = await Promise.all([draftSessionModule(mode,dateKey,edition,practiceCountry).then(module => prepareGameSession(module, (state) => draftReviewView(state,{mode,dateKey,today:clock.dateKey}), sessionSeed, knownRun)), commonPromise]);
      const props = { ...common, seed: 0, log: "" };
      return <PlayFrame slug={slug} title={game.title} mode={mode}>{archived?<p className="t-meta text-mute">{dateKey} board · practice</p>:null}<div className="cv-js-game"><Host {...props} sessionToken={specific.sessionToken} sessionRevision={specific.revision} savedRun={specific.run} publishedName={specific.publishedName} showDraftRules={!jar.get("cv_draft_rules_seen")} draftView={specific.view} /></div>{specific.reset && specific.error ? <p className="t-meta text-mute" role="status">{specific.error}</p> : null}{mode==="practice"&&practiceCountry&&!archived&&await draftCountryUnavailable(practiceCountry,dateKey,edition)?<p className="t-meta text-mute">This country is in today’s daily Draft. Practice uses other countries until tomorrow.</p>:null}<NoScriptGame slug={slug} token={specific.sessionToken} revision={specific.revision} draft={specific.view} run={specific.run}/></PlayFrame>;
    }
    if (slug === "geo-wordle") {
      const [specific, common] = await Promise.all([prepareGameSession(geo, geoWordleView, sessionSeed, knownRun), commonPromise]);
      const props = { ...common, seed: 0, log: "" };
      return <PlayFrame slug={slug} title={game.title} mode={mode}>{archived?<p className="t-meta text-mute">{dateKey} board · practice</p>:null}<div className="cv-js-game"><Host {...props} sessionToken={specific.sessionToken} sessionRevision={specific.revision} savedRun={specific.run} publishedName={specific.publishedName} geoWordleView={specific.view} /></div><NoScriptGame slug={slug} token={specific.sessionToken} revision={specific.revision} geo={specific.view} run={specific.run}/></PlayFrame>;
    }
    const [specific, common] = await Promise.all([prepareGameSession(pinpoint, pinpointView, sessionSeed, knownRun), commonPromise]);
    const props = { ...common, seed: 0, log: "" };
    return <PlayFrame slug={slug} title={game.title} mode={mode}>{archived?<p className="t-meta text-mute">{dateKey} board · practice</p>:null}<div className="cv-js-game"><Host {...props} sessionToken={specific.sessionToken} sessionRevision={specific.revision} savedRun={specific.run} publishedName={specific.publishedName} pinpointView={specific.view} /></div><NoScriptGame slug={slug} token={specific.sessionToken} revision={specific.revision} run={specific.run}/></PlayFrame>;
  }
  if (slug === "flag-mixer") {
    const [specific, common] = await Promise.all([
      flagMixerSessionModule(mode, dateKey, edition, archived).then((module) => prepareGameSession(module, flagMixerSessionView, sessionSeed, knownRun)),
      commonPromise,
    ]);
    // The board's seed stays on the server: the host gets the sanitized view and a sealed ticket.
    const props = { ...common, seed: 0, log: "" };
    return <PlayFrame slug={slug} title={game.title} mode={mode}>
      {archived ? <p className="t-meta text-mute">{dateKey} board · practice</p> : null}
      <div className="cv-js-game"><Host {...props} sessionToken={specific.sessionToken} sessionRevision={specific.revision} savedRun={specific.run} publishedName={specific.publishedName} flagMixerView={specific.view} /></div>
      {specific.reset ? <p className="t-meta text-mute" role="status">Practice was updated. Here is a fresh board.</p> : null}
      <NoScriptGame slug={slug} token={specific.sessionToken} revision={specific.revision} mixer={specific.view} run={specific.run} />
    </PlayFrame>;
  }
  if (slug === "size-up") {
    const [specific, common] = await Promise.all([
      sizeUpSessionModule(mode, dateKey, edition, archived).then((module) => prepareGameSession(module, sizeUpSessionView, sessionSeed, knownRun)),
      commonPromise,
    ]);
    // As for Flag Mixer: the seed stays on the server, and the two outlines of a round travel in the view, normalised to equal area.
    const props = { ...common, seed: 0, log: "" };
    return <PlayFrame slug={slug} title={game.title} mode={mode}>
      {archived ? <p className="t-meta text-mute">{dateKey} board · practice</p> : null}
      <div className="cv-js-game"><Host {...props} sessionToken={specific.sessionToken} sessionRevision={specific.revision} savedRun={specific.run} publishedName={specific.publishedName} sizeUpView={specific.view} /></div>
      {specific.reset ? <p className="t-meta text-mute" role="status">Practice was updated. Here is a fresh board.</p> : null}
      <NoScriptGame slug={slug} token={specific.sessionToken} revision={specific.revision} size={specific.view} run={specific.run} />
    </PlayFrame>;
  }
  if (slug === "higher-or-lower" || slug === "flag-quiz" || slug === "stat-guesser") {
    const requestedStatBlocked = slug === "higher-or-lower" && mode === "practice" && practiceStat && higherCore.create(dailyBoardSeed(slug,dateKey,edition),"daily",dateKey).g.stat === practiceStat;
    const sessionPromise = slug === "higher-or-lower" ? higherSessionModule(mode,dateKey,edition,practiceStat).then(module => prepareGameSession(module, quickProject(higherView,mode,dateKey), sessionSeed, knownRun))
      : slug === "flag-quiz" ? prepareFlagSession(sessionSeed, knownRun)
      : statSessionModule(mode,dateKey,edition,practiceCountry,practiceStat).then(module => prepareGameSession(module, quickProject(statView,mode,dateKey), sessionSeed, knownRun));
    const [session, common] = await Promise.all([sessionPromise, commonPromise]);
    return <PlayFrame slug={slug} title={practiceRegion?FLAG_REGION_TITLE[practiceRegion]:game.title} mode={mode}>{archived?<p className="t-meta text-mute">{dateKey} board · practice</p>:null}<div className="cv-js-game"><Host {...common} seed={0} log="" quickView={session.view} sessionToken={session.sessionToken}
      sessionRevision={session.revision} savedRun={session.run} publishedName={session.publishedName} /></div>{requestedStatBlocked?<p className="t-meta text-mute">That statistic is on today’s daily board. Practice uses another statistic until tomorrow.</p>:null}<NoScriptGame slug={slug} token={session.sessionToken} revision={session.revision} quick={session.view} run={session.run}/></PlayFrame>;
  }
  if (slug === "blind-pick") {
    const [session, common] = await Promise.all([prepareGameSession(blindSessionModule(sessionSeed.resumeToken),blindView,sessionSeed,knownRun), commonPromise]);
    return <PlayFrame slug={slug} title={game.title} mode={mode}><div className="cv-js-game"><Host {...common} seed={0} log="" blindPickView={session.view} sessionToken={session.sessionToken} sessionRevision={session.revision} savedRun={session.run} publishedName={session.publishedName}/></div><NoScriptGame slug={slug} token={session.sessionToken} revision={session.revision} blind={session.view} run={session.run}/></PlayFrame>;
  }
  const [common, todayRows] = await Promise.all([commonPromise, todayRowsPromise]);
  const shotToday = common.shotToday;
  const saved = todayRows.find(row => row.status === "complete" && row.game_slug === slug);
  const oldDone = mode === "daily" ? readDone(jar, dateKey, edition)[slug] : null;
  if (saved || oldDone) {
    const [run, metas, summary] = await Promise.all([saved ? mapAnonymousRun(saved) : null, dailyMetas(dateKey), anonymousSummary(slug, dateKey)]);
    const done = new Set([...shotToday, slug]);
    const rows = dailies.filter((d) => !done.has(d.slug)).map((d) => ({ slug: d.slug, title: d.title, meta: nextDailyMeta(metas[d.slug]) }));
    return <PlayFrame slug={slug} title={game.title} mode="daily">
      <ResultPanel mode="lockout" game={game.title} slug={slug} dateKey={dateKey} score={run?.scoreDisplay ?? oldDone ?? "Finished"}
        ranks={run?.rankDaily ? {globalRank:run.rankDaily,globalShots:summary.playerCount,friendRank:null,friendCount:0} : undefined}
        primaryAction={run ? <LeaderboardEntryForm run={run} publishedName={saved?.display_name} /> : undefined}
        practiceHref={`/games/${slug}/play?mode=practice`} clock={{ resetAt: clock.resetAt, serverNow: clock.now }} />
      <NextDailies rows={rows} shot={done.size} total={dailies.length} />
    </PlayFrame>;
  }
  const progress = mode === "daily" ? readProgress(jar, slug, dateKey, edition, CODECS[slug]) : null;
  const runStartedAt = progress?.startedAt ?? startedAt;
  const ticket = createRunTicket({ slug, mode, dateKey, edition, seed, startedAt: runStartedAt });
  const decodedTicket = readRunTicket(ticket);
  if (decodedTicket) await preserveGenericBoard(decodedTicket);
  const presetLog = capitalRegion ? capitalCodec.enc([{ t: "region", r: capitalRegion }]) : "";
  return <PlayFrame slug={slug} title={game.title} mode={mode}><Host {...common} startedAt={runStartedAt} log={progress?.log ?? presetLog} runTicket={ticket} /></PlayFrame>;
}
