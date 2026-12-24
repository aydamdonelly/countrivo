"use server";

import { cookies } from "next/headers";
import { DEFAULT_LOCALE, isLocale, type Locale, type Localized } from "@/i18n/locale";
import { activityFromDates } from "@/lib/daily-activity";
import { getTodayDateKey } from "@/lib/daily-seed";
import { readTransferCode } from "@/lib/transfer-code";
import { dailyNetworkHash } from "@/server/abuse-identity";
import { ensureDeviceId, gameDatabase, readDeviceId, signValue } from "@/server/anonymous-identity";
import { newTransferCode, transferCodeHash } from "@/server/device-transfer";
import { deviceHistory } from "@/server/you";

/*
 * Taking name, streak and results to another device. No account and no address: the old device shows a
 * one-time code, the new device types it and from then on carries the old device's identity. Nothing is
 * copied or merged; what the new device had played before stays on the boards under its old identity.
 */

interface Words { noDevice: string; often: string; failed: string; shape: string; wrong: string; throttled: string; banned: string; same: string }

const WORDS: Localized<Words> = {
  en: {
    noDevice: "This browser has nothing to take along yet. Play a game first.",
    often: "That was the fifth code within an hour. Try again later.",
    failed: "That did not work. Try again.",
    shape: "A code has twelve letters and digits. Check it and type it again.",
    wrong: "This code is not right, was used already or is older than ten minutes. Ask for a new one on the other device.",
    throttled: "Too many tries. Wait an hour, then ask for a new code.",
    banned: "This browser cannot take a code.",
    same: "This is the code of this very device. Type it on the other one.",
  },
  de: {
    noDevice: "Dieser Browser hat noch nichts zum Mitnehmen. Spiel erst ein Spiel.",
    often: "Das war der fünfte Code in einer Stunde. Versuch es später wieder.",
    failed: "Das hat nicht geklappt. Versuch es noch einmal.",
    shape: "Ein Code hat zwölf Buchstaben und Ziffern. Schau noch einmal nach und gib ihn neu ein.",
    wrong: "Dieser Code stimmt nicht, wurde schon benutzt oder ist älter als zehn Minuten. Lass dir auf dem anderen Gerät einen neuen zeigen.",
    throttled: "Zu viele Versuche. Warte eine Stunde und lass dir dann einen neuen Code zeigen.",
    banned: "Dieser Browser kann keinen Code einlösen.",
    same: "Das ist der Code von genau diesem Gerät. Gib ihn auf dem anderen ein.",
  },
};
const wordsOf = (locale: unknown): Words => WORDS[isLocale(locale) ? locale : DEFAULT_LOCALE];

/** `ttlMs`: how long the code still lives, counted by the server, so a wrong clock on the phone does not matter. */
type TransferCodeReply = { success: true; code: string; ttlMs: number } | { success: false; error: string };

/** Makes the one-time code of this device. It is shown once and kept nowhere: the database holds its keyed hash. */
export async function createTransferCode(locale?: Locale): Promise<TransferCodeReply> {
  const words = wordsOf(locale);
  try {
    const device = await readDeviceId();
    if (!device) return { success: false, error: words.noDevice };
    const code = newTransferCode();
    const { data, error } = await gameDatabase().rpc("countrivo_transfer_issue", { p_device: device, p_code_hash: transferCodeHash(code) }).abortSignal(AbortSignal.timeout(6000));
    if (error) return { success: false, error: error.message.includes("transfer_issue_throttled") ? words.often : words.failed };
    const expiresAt = Date.parse(String(data));
    return Number.isFinite(expiresAt) ? { success: true, code, ttlMs: Math.max(0, expiresAt - Date.now()) } : { success: false, error: words.failed };
  } catch {
    return { success: false, error: words.failed };
  }
}

type TransferRedeemReply = { success: true } | { success: false; error: string };

/** The cookies that describe the device this browser was until now. `cv_device` is replaced, the rest is dropped or rewritten. */
const OWN_STATE = /^cv_(?:activity|streak|done|finished|session|blocks|sf_best|p_.+|nojs_.+)$/;

/**
 * Takes a code. On success this browser's device cookie is set to the identity the code belongs to, and the
 * small cookies that remembered the old identity's day and streak are written anew from that identity's runs.
 * A wrong code, a used one and an expired one get the same answer and count as a try.
 */
export async function redeemTransferCode(input: unknown, locale?: Locale): Promise<TransferRedeemReply> {
  const words = wordsOf(locale);
  const code = readTransferCode(input);
  if (!code) return { success: false, error: words.shape };
  try {
    // A browser that has never played has no identity yet; it gets one, so its tries can be counted.
    const device = await readDeviceId() ?? await ensureDeviceId();
    const db = gameDatabase();
    const { data, error } = await db.rpc("countrivo_transfer_redeem", { p_code_hash: transferCodeHash(code), p_device: device, p_network: await dailyNetworkHash() }).abortSignal(AbortSignal.timeout(6000));
    if (error) {
      const reason = error.message;
      return { success: false, error: reason.includes("transfer_throttled") ? words.throttled : reason.includes("transfer_banned") ? words.banned : reason.includes("transfer_same_device") ? words.same : words.failed };
    }
    const source = typeof data === "string" && /^[\da-f-]{36}$/.test(data) ? data : null;
    if (!source) return { success: false, error: words.wrong };

    const jar = await cookies(), secure = process.env.NODE_ENV === "production";
    for (const cookie of jar.getAll()) if (OWN_STATE.test(cookie.name)) jar.delete(cookie.name);
    jar.set("cv_device", signValue(source), { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 * 2 });

    // From here on everything is a convenience: the identity has moved even if one of these reads fails.
    const today = getTodayDateKey();
    const history = await deviceHistory(source);
    if (history.available && history.runs.length) {
      const activity = activityFromDates(history.runs.map(run => run.dateKey), today);
      const options = { path: "/", sameSite: "lax" as const, secure, maxAge: 31536000 };
      jar.set("cv_activity", JSON.stringify(activity), options);
      if (activity.current > 0) jar.set("cv_streak", JSON.stringify({ day: activity.days[activity.days.length - 1] ?? today, count: activity.current }), options);
    }
    try {
      const blocks = await db.from("countrivo_publisher_blocks").select("viewer_id", { count: "exact", head: true }).eq("viewer_id", source).abortSignal(AbortSignal.timeout(3000));
      if (!blocks.error && (blocks.count ?? 0) > 0) jar.set("cv_blocks", signValue("enabled"), { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 * 2 });
      // A phone that asked for the daily reminder keeps getting it, now for the identity it carries.
      await db.from("countrivo_push_tokens").update({ device_id: source, updated_at: new Date().toISOString() }).eq("device_id", device).abortSignal(AbortSignal.timeout(3000));
    } catch { /* The blocks and the reminder follow at the next visit of their own pages. */ }
    return { success: true };
  } catch {
    return { success: false, error: words.failed };
  }
}
