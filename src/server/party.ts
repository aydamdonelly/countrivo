import "server-only";

/*
 * Party rooms on the server. A room lives in countrivo_party_rooms / countrivo_party_members; every call
 * here is ONE database function. The database owns the clock, the seats, the judging of an answer and the
 * winner; this file deals the questions from the room's seed and turns the answer of the database into
 * what one player may see: the question on their own screen, never a later one, never the key, never the seed.
 *
 * Nothing of a room goes to countrivo_runs, a leaderboard, the streak or the day.
 */
import { createHmac, randomInt } from "node:crypto";
import { statName } from "@/content/stats";
import { thatIs } from "@/games/quick-words";
import { countryName } from "@/i18n/countries";
import type { Locale } from "@/i18n/locale";
import { flagPlaceByIso3 } from "@/lib/data/flag-places";
import { clayFlagSrc } from "@/lib/flag-assets";
import { countryOf } from "@/lib/game-logic/flag-quiz/engine";
import { isGuestName } from "@/lib/guest-flag";
import { capitalName } from "@/i18n/capitals";
import { drawPartyCode, isPartyCode } from "@/lib/party/code";
import { dealParty, type PartyDeal, type PartyQuestion } from "@/lib/party/deal";
import { COUNTDOWN_MS, PARTY_RULES, isPartyKind, type PartyKind } from "@/lib/party/games";
import { cleanPlayerName, playerNameProblem } from "@/lib/player-name";
import { bestMoment } from "@/lib/party/standing";
import type { PartyEntry, PartyError, PartyLook, PartyPlayerView, PartyQuestionView, PartyReply, PartyRevealView, PartyView } from "@/lib/party/types";
import { partyValue } from "@/lib/party/values";
import { mulberry32 } from "@/lib/seeded-random";
import { dailyNetworkHash } from "./abuse-identity";
import { ensureDeviceId, gameDatabase, readDeviceId, requestDeviceId } from "./anonymous-identity";

const QUERY_TIMEOUT_MS = 4000;

// ── the questions of a round ───────────────────────────────────────────────────────────────────

/** A few deals kept between two polls of the same round. A cache of something the seed gives again at any time. */
const deals = new Map<string, PartyDeal>();

function dealFor(kind: PartyKind, seed: number): PartyDeal {
  const id = `${kind}:${seed}`;
  const hit = deals.get(id);
  if (hit) return hit;
  const deal = dealParty(kind, mulberry32(seed));
  if (deals.size >= 64) { const oldest = deals.keys().next(); if (!oldest.done) deals.delete(oldest.value); }
  deals.set(id, deal);
  return deal;
}

/**
 * The file a flag is served under: the same opaque name the Flag Quiz uses (`opaqueFlagSrc` in
 * quick-sessions.ts, files in public/quiz-flags and public/clay-flags/quiz), so the address of the picture
 * does not name the country.
 */
function flagSrc(iso2: string): string {
  const secret = process.env.COUNTRIVO_GAME_SECRET;
  if (!secret) throw new Error("Flag assets are not configured");
  return clayFlagSrc(`/quiz-flags/${createHmac("sha256", secret).update(`flag|${iso2.toLowerCase()}`).digest("hex").slice(0, 40)}.svg`);
}

const nameOf = (locale: Locale, iso3: string): string => countryName(locale, iso3, countryOf(iso3).displayName);

const CALLS: Readonly<Record<Locale, readonly [string, string]>> = { en: ["Higher", "Lower"], de: ["Höher", "Niedriger"] };

function questionView(question: PartyQuestion, locale: Locale): PartyQuestionView {
  if (question.kind === "flags") return { kind: "flags", src: flagSrc(countryOf(question.iso3).iso2), options: question.options.map(iso3 => nameOf(locale, iso3)) };
  if (question.kind === "capitals") return { kind: "capitals", country: countryName(locale, question.iso3, question.country), iso2: question.iso2, options: question.options.map(city => capitalName(locale, city)) };
  return {
    kind: "higher", stat: statName(question.stat, locale), options: CALLS[locale],
    left: { name: countryName(locale, question.left.iso3, question.left.name), iso2: question.left.iso2, value: partyValue(question.stat, question.left.value, locale) },
    right: { name: countryName(locale, question.right.iso3, question.right.name), iso2: question.right.iso2 },
  };
}

/** What a wrong answer is told: the truth of that question. */
function revealLine(question: PartyQuestion, locale: Locale): string {
  if (question.kind === "flags") return thatIs({ iso3: question.iso3, name: nameOf(locale, question.iso3) }, locale);
  if (question.kind === "capitals") return capitalName(locale, question.options[question.correct] ?? "");
  return `${countryName(locale, question.right.iso3, question.right.name)}: ${partyValue(question.stat, question.right.value, locale)}`;
}

/** The thing a fastest answer named, for the podium: `Peru`, `Lima`. */
function answerLabel(question: PartyQuestion | undefined, locale: Locale): string | null {
  if (!question) return null;
  if (question.kind === "flags") return nameOf(locale, question.iso3);
  if (question.kind === "capitals") return capitalName(locale, question.options[question.correct] ?? "");
  return countryName(locale, question.right.iso3, question.right.name);
}

// ── reading what the database says ─────────────────────────────────────────────────────────────

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const num = (o: Json, key: string): number | null => { const v = o[key]; return typeof v === "number" && Number.isFinite(v) ? v : null; };
const int = (o: Json, key: string): number => num(o, key) ?? 0;
const str = (o: Json, key: string): string | null => { const v = o[key]; return typeof v === "string" ? v : null; };
const flag = (o: Json, key: string): boolean => o[key] === true;

const ERRORS: readonly PartyError[] = ["not_found", "over", "removed", "full", "rate_limited", "not_host", "stale"];
function errorOf(raw: unknown): PartyError | null {
  if (!isObject(raw)) return "offline";
  const code = raw.error;
  if (code === undefined || code === null) return null;
  return ERRORS.find(known => known === code) ?? "offline";
}

function statusOf(value: unknown): "lobby" | "running" | "finished" {
  return value === "running" || value === "finished" ? value : "lobby";
}

function project(raw: Json, locale: Locale): PartyView | null {
  const game = raw.game, me = raw.me, players = raw.players;
  if (!isPartyKind(game) || !isObject(me) || !Array.isArray(players)) return null;
  const code = str(raw, "code"), now = num(raw, "now"), expiresAt = num(raw, "expiresAt");
  if (!code || now === null || expiresAt === null) return null;
  const status = statusOf(raw.status);
  const seed = num(raw, "seed"), startsAt = num(raw, "startsAt"), endsAt = num(raw, "endsAt");
  const deal = seed !== null && status !== "lobby" ? dealFor(game, seed) : null;
  const meId = int(me, "id");
  const rows = players.filter(isObject);
  const mine = rows.find(row => int(row, "id") === meId);
  const view: PartyView = {
    code, game, status, round: int(raw, "round"), seconds: int(raw, "seconds"), lockMs: int(raw, "lockMs"),
    total: deal ? deal.questions.length : PARTY_RULES[game].total, now, startsAt, endsAt, expiresAt, meId,
    lockedUntil: null, winnerId: num(raw, "winner"), question: null, reveal: null,
    players: rows.map((row): PartyPlayerView => {
      const place = flagPlaceByIso3(str(row, "place"));
      const fastestPosition = num(row, "fastestPosition");
      const playing = flag(row, "playing");
      return {
        id: int(row, "id"), name: str(row, "name"), iso2: place && !place.locked ? place.iso2 : null, host: flag(row, "host"), playing,
        position: int(row, "position"), correct: int(row, "correct"), wrong: int(row, "wrong"), reachedAt: num(row, "reachedAt"),
        wins: int(row, "wins"), points: int(row, "points"), rounds: int(row, "rounds"), away: flag(row, "away"),
        // Which flag somebody named fastest would give a question away while the race runs.
        moment: status === "finished" && playing
          ? bestMoment({ correct: int(row, "correct"), wrong: int(row, "wrong"), bestStreak: int(row, "bestStreak"), fastestMs: num(row, "fastestMs") },
            deal && fastestPosition !== null ? answerLabel(deal.questions[fastestPosition], locale) : null)
          : null,
      };
    }),
  };
  if (status !== "running" || !deal || !mine || !flag(mine, "playing") || startsAt === null || endsAt === null || now < startsAt) return view;
  const lockedUntil = num(me, "lockedUntil"), lastPosition = num(me, "lastPosition"), lastChoice = num(me, "lastChoice");
  if (lockedUntil !== null && lockedUntil > now && lastPosition !== null && lastChoice !== null && me.lastCorrect === false) {
    const answered = deal.questions[lastPosition];
    if (answered) {
      const reveal: PartyRevealView = { question: questionView(answered, locale), picked: lastChoice, correct: answered.correct, line: revealLine(answered, locale),
        ...(answered.kind === "higher" ? { value: partyValue(answered.stat, answered.right.value, locale) } : {}) };
      return { ...view, lockedUntil, reveal };
    }
  }
  const next = now < endsAt ? deal.questions[int(mine, "position")] : undefined;
  return next ? { ...view, question: questionView(next, locale) } : view;
}

async function call(name: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await gameDatabase().rpc(name, args).abortSignal(AbortSignal.timeout(QUERY_TIMEOUT_MS));
  if (error) throw new Error(error.message);
  const raw: unknown = data;
  return raw;
}

function reply(raw: unknown, locale: Locale): PartyReply {
  const error = errorOf(raw);
  if (error) return { ok: false, error };
  const view = isObject(raw) ? project(raw, locale) : null;
  return view ? { ok: true, view } : { ok: false, error: "offline" };
}

// ── the calls ──────────────────────────────────────────────────────────────────────────────────

/** A room as this browser sees it: from inside, from the door, or not at all. One query. */
export async function lookAtParty(code: string, locale: Locale): Promise<PartyLook> {
  if (!isPartyCode(code)) return { kind: "error", error: "not_found" };
  // The door of a room is no row of this device: a browser that is new here sees it too.
  const device = await requestDeviceId();
  if (!device) return { kind: "error", error: "offline" };
  try {
    const raw = await call("countrivo_party_state", { p_device: device, p_code: code, p_network: await dailyNetworkHash() });
    const error = errorOf(raw);
    if (error) return { kind: "error", error };
    if (!isObject(raw)) return { kind: "error", error: "offline" };
    if (raw.door === true) {
      const game = raw.game;
      return { kind: "door", door: { code, game: isPartyKind(game) ? game : "flags", status: statusOf(raw.status), count: int(raw, "count"), host: str(raw, "host") } };
    }
    const view = project(raw, locale);
    return view ? { kind: "room", view } : { kind: "error", error: "offline" };
  } catch {
    return { kind: "error", error: "offline" };
  }
}

/** The poll of somebody in the room. One query. */
export async function syncParty(code: string, locale: Locale): Promise<PartyReply> {
  const look = await lookAtParty(code, locale);
  if (look.kind === "room") return { ok: true, view: look.view };
  // Somebody who is polling and finds only the door has left the room in another tab.
  return { ok: false, error: look.kind === "error" ? look.error : "left" };
}

interface Person { name: string; place: string | null }

function person(name: unknown, place: unknown): Person | PartyError {
  if (typeof name !== "string") return "name_letters";
  const clean = cleanPlayerName(name);
  const problem = playerNameProblem(clean);
  if (problem) return problem === "other" ? "name_other" : "name_letters";
  const country = typeof place === "string" ? flagPlaceByIso3(place) : undefined;
  return { name: clean, place: country && !country.locked ? country.iso3 : null };
}

export async function openParty(game: unknown, name: unknown, place: unknown): Promise<PartyEntry> {
  const who = person(name, place);
  if (typeof who === "string") return { ok: false, error: who };
  if (!isPartyKind(game)) return { ok: false, error: "offline" };
  try {
    const device = await ensureDeviceId();
    const network = await dailyNetworkHash();
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const code = drawPartyCode(() => randomInt(0, 1_000_000) / 1_000_000);
      const raw = await call("countrivo_party_open", { p_device: device, p_code: code, p_game: game, p_name: who.name, p_place: who.place, p_network: network });
      if (isObject(raw) && raw.error === "code_taken") continue;
      const error = errorOf(raw);
      if (error) return { ok: false, error };
      return { ok: true, code, guest: isObject(raw) && raw.guest === true };
    }
    return { ok: false, error: "offline" };
  } catch {
    return { ok: false, error: "offline" };
  }
}

export async function joinParty(code: unknown, name: unknown, place: unknown): Promise<PartyEntry> {
  if (!isPartyCode(code)) return { ok: false, error: "code" };
  const who = person(name, place);
  if (typeof who === "string") return { ok: false, error: who };
  try {
    const device = await ensureDeviceId();
    const raw = await call("countrivo_party_join", { p_device: device, p_code: code, p_name: who.name, p_place: who.place, p_network: await dailyNetworkHash() });
    const error = errorOf(raw);
    if (error) return { ok: false, error };
    return { ok: true, code, guest: isObject(raw) && raw.guest === true };
  } catch {
    return { ok: false, error: "offline" };
  }
}

/** The host starts round `round` (the one after the room's last). Deals from a fresh seed; the key stays in the database. */
export async function startParty(code: unknown, round: unknown, game: unknown, locale: Locale): Promise<PartyReply> {
  if (!isPartyCode(code) || !isPartyKind(game) || typeof round !== "number" || !Number.isInteger(round) || round < 1 || round > 1000) return { ok: false, error: "stale" };
  const device = await readDeviceId();
  if (!device) return { ok: false, error: "offline" };
  try {
    const seed = randomInt(1, 2_147_483_647);
    const rules = PARTY_RULES[game];
    const started = await call("countrivo_party_start", { p_device: device, p_code: code, p_round: round, p_game: game, p_seed: seed,
      p_key: [...dealFor(game, seed).key], p_seconds: rules.seconds, p_lock_ms: rules.lockMs, p_countdown_ms: COUNTDOWN_MS });
    const error = errorOf(started);
    // A second press finds the round already running: the room as it stands is the answer.
    if (error && error !== "stale") return { ok: false, error };
    return await syncParty(code, locale);
  } catch {
    return { ok: false, error: "offline" };
  }
}

/** One answer to the question at `position` of round `round`. One query: the database judges it and answers with the room. */
export async function answerParty(code: unknown, round: unknown, position: unknown, choice: unknown, locale: Locale): Promise<PartyReply> {
  const whole = (value: unknown, max: number): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= max;
  if (!isPartyCode(code) || !whole(round, 1000) || !whole(position, 500) || !whole(choice, 3)) return { ok: false, error: "stale" };
  const device = await readDeviceId();
  if (!device) return { ok: false, error: "offline" };
  try {
    return reply(await call("countrivo_party_answer", { p_device: device, p_code: code, p_round: round, p_position: position, p_choice: choice, p_network: await dailyNetworkHash() }), locale);
  } catch {
    return { ok: false, error: "offline" };
  }
}

export async function choosePartyGame(code: unknown, game: unknown, locale: Locale): Promise<PartyReply> {
  if (!isPartyCode(code) || !isPartyKind(game)) return { ok: false, error: "stale" };
  const device = await readDeviceId();
  if (!device) return { ok: false, error: "offline" };
  try {
    const error = errorOf(await call("countrivo_party_game", { p_device: device, p_code: code, p_game: game }));
    if (error && error !== "stale") return { ok: false, error };
    return await syncParty(code, locale);
  } catch {
    return { ok: false, error: "offline" };
  }
}

/** Leave the room, or as the host take somebody out of it. */
export async function leaveParty(code: unknown, member: unknown, locale: Locale): Promise<PartyReply | { ok: true; left: true }> {
  if (!isPartyCode(code) || (member !== null && (typeof member !== "number" || !Number.isSafeInteger(member)))) return { ok: false, error: "stale" };
  const device = await readDeviceId();
  if (!device) return { ok: false, error: "offline" };
  try {
    const raw = await call("countrivo_party_leave", { p_device: device, p_code: code, p_member: member });
    const error = errorOf(raw);
    if (error) return { ok: false, error };
    if (isObject(raw) && raw.left === true) return { ok: true, left: true };
    return await syncParty(code, locale);
  } catch {
    return { ok: false, error: "offline" };
  }
}

/** The name this browser last put on a leaderboard, to fill the name field of a room in the first HTML. */
export async function rememberedPartyName(): Promise<{ name: string; place: string | null }> {
  const none = { name: "", place: null };
  try {
    const device = await readDeviceId();
    if (!device) return none;
    const { data } = await gameDatabase().from("countrivo_runs").select("display_name,place_country_code,moderation_hidden")
      .eq("device_id", device).eq("mode", "daily").not("published_at", "is", null)
      .order("published_at", { ascending: false }).limit(1).abortSignal(AbortSignal.timeout(2500))
      .maybeSingle<{ display_name: string | null; place_country_code: string | null; moderation_hidden: boolean }>();
    if (!data || data.moderation_hidden || !data.display_name || isGuestName(data.display_name)) return none;
    return { name: data.display_name, place: data.place_country_code };
  } catch {
    return none;
  }
}
