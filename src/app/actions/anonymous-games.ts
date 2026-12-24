"use server";

import { randomInt } from "node:crypto";
import { cookies } from "next/headers";
import { getGameBySlug } from "@/lib/data/games";
import { getTodayDateKey } from "@/lib/daily-seed";
import { getEdition } from "@/server/edition";
import { createRunTicket, ensureDeviceId, gameDatabase, guestNameOf, readDeviceId, readRunTicket, signValue } from "@/server/anonymous-identity";
import { mapAnonymousRun, type AnonymousRunRow } from "@/server/anonymous-runs";
import { invalidateAnonymousLeaderboards } from "@/server/leaderboard-cache";
import { replaySubmission } from "@/server/replay-submission";
import type { ServerGameRun } from "@/types/server";
import { dailyNetworkHash } from "@/server/abuse-identity";
import { sovereignIso3 } from "@/lib/data/loader";
import { DEFAULT_LOCALE, isLocale, type Locale, type Localized } from "@/i18n/locale";
import { cleanPlayerName, playerNameProblem } from "@/lib/player-name";

interface NameWords {
  enter: string; foreign: string; letters: string; other: string; country: string; banned: string; closed: string; network: string; often: string; failed: string; unfinished: string;
  removeFailed: string; reason: string; gone: string; reports: string; reportFailed: string; choosePlayer: string; blockLimit: string; blockFailed: string; original: string; unblockFailed: string;
}
const WORDS: Localized<NameWords> = {
  en: {
    enter: "Enter a name or leave it blank to use a guest name.", foreign: "This result belongs to a different browser.", letters: "Use 2 to 20 letters, numbers or spaces.", other: "Choose a different name.",
    country: "Choose a country from the list.", banned: "This browser cannot publish names. Contact countrivo@gmail.com to appeal.", closed: "This day is over. A name goes on results from today and yesterday.",
    network: "Too many names from this network today. Try again tomorrow.", often: "You’ve changed your name often. Try again in an hour.", failed: "Could not publish. Try again.", unfinished: "Finish today’s game first.",
    removeFailed: "Could not remove your name. Try again.", reason: "Choose a reason for the report.", gone: "This name is no longer on the board.", reports: "Too many reports from this network. Try again tomorrow.",
    reportFailed: "Could not send this report. Try again.", choosePlayer: "Choose a published player.", blockLimit: "Your blocked-player list is full.", blockFailed: "Could not block this player. Try again.",
    original: "Open this page in your original browser.", unblockFailed: "Could not update your blocked players. Try again.",
  },
  de: {
    enter: "Gib einen Namen ein oder lass das Feld leer und bleib Gast.", foreign: "Dieses Ergebnis gehört zu einem anderen Browser.", letters: "Nimm 2 bis 20 Buchstaben, Zahlen oder Leerzeichen.", other: "Nimm bitte einen anderen Namen.",
    country: "Wähl ein Land aus der Liste.", banned: "Dieser Browser darf keine Namen eintragen. Schreib an countrivo@gmail.com, wenn das falsch ist.", closed: "Dieser Tag ist vorbei. Ein Name geht auf Ergebnisse von heute und gestern.",
    network: "Heute kamen schon zu viele Namen aus diesem Netz. Versuch es morgen wieder.", often: "Du hast deinen Namen oft geändert. Versuch es in einer Stunde wieder.", failed: "Das hat nicht geklappt. Versuch es noch einmal.", unfinished: "Spiel zuerst das Spiel von heute zu Ende.",
    removeFailed: "Dein Name ließ sich nicht entfernen. Versuch es noch einmal.", reason: "Wähl einen Grund für die Meldung.", gone: "Dieser Name steht nicht mehr auf der Liste.", reports: "Zu viele Meldungen aus diesem Netz. Versuch es morgen wieder.",
    reportFailed: "Die Meldung ging nicht raus. Versuch es noch einmal.", choosePlayer: "Wähl einen Namen von der Liste.", blockLimit: "Deine Liste ausgeblendeter Namen ist voll.", blockFailed: "Der Name ließ sich nicht ausblenden. Versuch es noch einmal.",
    original: "Öffne diese Seite im ursprünglichen Browser.", unblockFailed: "Die Liste ließ sich nicht ändern. Versuch es noch einmal.",
  },
};
const wordsOf = (locale: unknown): NameWords => WORDS[isLocale(locale) ? locale : DEFAULT_LOCALE];
/** How long one of these buttons waits for the database before it says that it did not work. */
const patience = (): AbortSignal => AbortSignal.timeout(6000);

/** The dailies a device finished. One name stands on all boards of a day. */
const finishedDailies = (deviceId: string) => ({ device_id: deviceId, mode: "daily", status: "complete" });

/** Practice games played wholly on this device; the finished log is replayed here before it is saved. */
const LOCAL_PRACTICE_SLUGS: readonly string[] = ["speed-flags", "capital-quiz"];

export async function beginPracticeRun(slug: string) {
  // Only the games that play in the browser get a seed in clear. Every other board is dealt and kept by the server
  // (the session layer); no seed of theirs may leave it, not even a practice one.
  if (!LOCAL_PRACTICE_SLUGS.includes(slug)) throw new Error("Unknown practice game");
  if (!getGameBySlug(slug)?.availableModes.includes("practice")) throw new Error("Unknown practice game");
  await ensureDeviceId();
  const seed = randomInt(0, 2147483647);
  const startedAt = new Date().toISOString();
  const dateKey = getTodayDateKey();
  const edition = await getEdition();
  return { seed, startedAt, ticket: createRunTicket({ slug, mode: "practice", dateKey, edition, seed, startedAt }) };
}

export interface AnonymousSubmitResult {
  success: boolean;
  run?: ServerGameRun;
  publishedName?: string | null;
  error?: string;
}

export async function submitAnonymousRun(input: { ticket: string; log: string; timedActions?: unknown[] }): Promise<AnonymousSubmitResult> {
  try {
    const ticket = readRunTicket(input.ticket);
    if (!ticket || !getGameBySlug(ticket.slug)) return { success: false, error: "invalid_session" };
    if (!LOCAL_PRACTICE_SLUGS.includes(ticket.slug) || ticket.mode !== "practice") return { success: false, error: "server_session_required" };
    if (Date.now() - Date.parse(ticket.startedAt) < 1500) return { success: false, error: "too_fast" };
    const deviceId = await ensureDeviceId();
    const db = gameDatabase();
    const { data: existing } = await db.from("countrivo_runs").select("*").eq("session_id", ticket.id).eq("device_id", deviceId).abortSignal(patience()).maybeSingle<AnonymousRunRow>();
    if (existing?.status === "complete") return { success: true, run: await mapAnonymousRun(existing), publishedName: existing.display_name };
    const payload = replaySubmission(ticket, input.log, input.timedActions);
    if (![payload.scoreRaw, payload.scoreMax, payload.scoreSortValue].every(Number.isFinite)) return { success: false, error: "invalid_result" };
    const row = {
      session_id: ticket.id, device_id: deviceId, game_slug: ticket.slug, mode: ticket.mode, date_key: ticket.dateKey,
      edition: ticket.edition, seed: ticket.seed, status: "complete", action_log: input.log,
      score_raw: payload.scoreRaw, score_max: payload.scoreMax, score_sort_value: payload.scoreSortValue,
      score_display: payload.scoreDisplay, result_json: payload.resultJson, started_at: ticket.startedAt, completed_at: new Date().toISOString(),
    };
    const { data, error } = await db.from("countrivo_runs").insert(row).select("*").abortSignal(patience()).single<AnonymousRunRow>();
    if (error || !data) return { success: false, error: "save_unavailable" };
    return { success: true, run: await mapAnonymousRun(data), publishedName: data.display_name };
  } catch {
    return { success: false, error: "save_unavailable" };
  }
}

/**
 * Puts a name on a result and, for a daily, on every other daily this device finished that day: whoever types a
 * name after the fourth game means all four. The name is checked, throttled and written once by the database;
 * the other rows of the day take it over from there. The day is today, or yesterday for a game that ended just
 * before midnight.
 */
export async function publishAnonymousRun(runId: number, name: string, placeCountry?: string | null, locale?: Locale): Promise<AnonymousSubmitResult> {
  const words = wordsOf(locale);
  if (typeof name !== "string") return { success: false, error: words.enter };
  const deviceId = await readDeviceId();
  if (!deviceId || !Number.isSafeInteger(runId)) return { success: false, error: words.foreign };
  const clean = cleanPlayerName(name.trim() || guestNameOf(deviceId)), problem = playerNameProblem(clean);
  if (problem) return { success: false, error: problem === "other" ? words.other : words.letters };
  if (placeCountry && !sovereignIso3.includes(placeCountry)) return {success:false,error:words.country};
  try {
    const db = gameDatabase();
    const { data, error } = await db.rpc("countrivo_publish_name", {p_run_id:runId,p_device:deviceId,p_ip:await dailyNetworkHash(),p_day:getTodayDateKey(),p_edition:await getEdition(),p_name:clean,p_place:placeCountry||null}).abortSignal(patience()).returns<AnonymousRunRow[]>();
    if(error) {
      const reason=error.message;
      return {success:false,error:reason.includes("publisher_banned")?words.banned:reason.includes("board_closed")?words.closed:reason.includes("network_throttled")?words.network:reason.includes("name_throttled")?words.often:words.failed};
    }
    const row=Array.isArray(data)?data[0]:undefined;
    if(row) {
      if(row.mode==='daily') {
        // Best effort: the row that was asked for has its name already.
        const others = await db.from("countrivo_runs").update({ display_name: row.display_name, place_country_code: row.place_country_code, published_at: new Date().toISOString() })
          .match(finishedDailies(deviceId)).eq("date_key", row.date_key).eq("edition", row.edition).eq("moderation_hidden", false).neq("id", row.id).abortSignal(patience());
        if (others.error) console.warn("[name] the other boards of the day kept their guest name", others.error.message);
      }
      // Empties the boards' cache on the server and everything the browser's router remembers: the home, the
      // leaderboards and the games page are asked for again when they are opened next.
      invalidateAnonymousLeaderboards();
    }
    // A name does not move a run among all runs: the card keeps the crowd standing it already shows.
    return row?{success:true,run:await mapAnonymousRun(row,{includeCrowd:false}),publishedName:row.display_name}:{success:false,error:words.unfinished};
  } catch {
    return { success: false, error: words.failed };
  }
}

/** Takes the name off a result and, for a daily, off everything this device finished that day and since. */
export async function withdrawLeaderboardName(runId: number, locale?: Locale): Promise<{ success: boolean; run?: ServerGameRun; error?: string }> {
  const words = wordsOf(locale);
  try {
    const device = await readDeviceId();
    if (!device || !Number.isSafeInteger(runId)) return { success: false, error: words.foreign };
    const db = gameDatabase();
    const { data: owned } = await db.from("countrivo_runs").select("mode").eq("id", runId).eq("device_id", device).abortSignal(patience()).maybeSingle<{ mode: string }>();
    if (!owned) return { success: false, error: words.foreign };
    const guest = { display_name: guestNameOf(device), place_country_code: null };
    const { data, error } = await db.from("countrivo_runs").update(guest).eq("id", runId).eq("device_id", device).eq("status", "complete")
      .select("*").abortSignal(patience()).maybeSingle<AnonymousRunRow>();
    if(!error&&data) {
      if (data.mode === "daily") {
        const others = await db.from("countrivo_runs").update(guest).match(finishedDailies(device)).gte("date_key", data.date_key).neq("id", data.id).abortSignal(patience());
        // A name that is still public somewhere must not be reported as gone.
        if (others.error) return { success: false, error: words.removeFailed };
      }
      invalidateAnonymousLeaderboards();
    }
    return !error && data ? { success: true, run: await mapAnonymousRun(data, { includeCrowd: false }) } : { success: false, error: words.removeFailed };
  } catch { return { success: false, error: words.removeFailed }; }
}

export async function reportLeaderboardName(runId: number, reason: string, locale?: Locale): Promise<{ success: boolean; error?: string }> {
  const words = wordsOf(locale);
  if (!Number.isSafeInteger(runId) || typeof reason !== "string" || reason.trim().length < 3 || reason.length > 120) return { success: false, error: words.reason };
  try {
    const device = await ensureDeviceId();
    const { data: run } = await gameDatabase().from("countrivo_runs").select("id").eq("id", runId).not("display_name", "is", null).abortSignal(patience()).maybeSingle();
    if (!run) return { success: false, error: words.gone };
    const {error}=await gameDatabase().rpc("countrivo_report_name",{p_run_id:runId,p_device:device,p_ip:await dailyNetworkHash(),p_reason:reason.trim()}).abortSignal(patience());
    if(!error)invalidateAnonymousLeaderboards();
    return error?{success:false,error:error.message.includes("report_throttled")?words.reports:words.reportFailed}:{success:true};
  } catch { return { success: false, error: words.reportFailed }; }
}


export async function blockLeaderboardPublisher(runId: number, locale?: Locale): Promise<{ success: boolean; error?: string }> {
  const words = wordsOf(locale);
  if (!Number.isSafeInteger(runId) || runId < 1) return { success: false, error: words.choosePlayer };
  try {
    const device = await ensureDeviceId();
    const { error } = await gameDatabase().rpc("countrivo_block_publisher", { p_run_id: runId, p_viewer: device }).abortSignal(patience());
    if (error) return { success: false, error: error.message.includes("block_limit") ? words.blockLimit : words.blockFailed };
    (await cookies()).set("cv_blocks", signValue("enabled"), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 * 2 });
    return { success: true };
  } catch { return { success: false, error: words.blockFailed }; }
}

export async function unblockLeaderboardPublishers(locale?: Locale): Promise<{ success: boolean; error?: string }> {
  const words = wordsOf(locale);
  try {
    const device = await readDeviceId();
    if (!device) return { success: false, error: words.original };
    const { error } = await gameDatabase().from("countrivo_publisher_blocks").delete().eq("viewer_id", device).abortSignal(patience());
    if (error) return { success: false, error: words.unblockFailed };
    (await cookies()).delete("cv_blocks");
    return { success: true };
  } catch { return { success: false, error: words.unblockFailed }; }
}

export async function forgetThisDevice(): Promise<void> {
  const device = await readDeviceId();
  if (device) {
    const { error } = await gameDatabase().rpc("countrivo_forget_device", { p_device_id: device }).abortSignal(patience());
    if (error) throw new Error("Could not clear your saved results. Try again.");
    const push = await gameDatabase().from("countrivo_push_tokens").delete().eq("device_id", device).abortSignal(patience());
    if (push.error) throw new Error("Could not clear your saved results. Try again.");
    invalidateAnonymousLeaderboards();
  }
  const jar = await cookies();
  for (const cookie of jar.getAll()) if (cookie.name.startsWith("cv_") || cookie.name.startsWith("sb-")) jar.delete(cookie.name);
}
