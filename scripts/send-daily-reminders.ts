/**
 * Hourly sender for the opt-in iOS daily reminder (GitHub Actions, .github/workflows/daily-reminders.yml).
 * A phone is due when it is 8:00 there (and up to three hours later, for an hour the job missed) and it
 * has had no reminder on its local date. It gets one notification in its own language unless the device
 * has already finished a daily on the Berlin board that is open. The rules and the sentences are in
 * src/features/reach/reminder-push.ts; this file only reads, sends and stamps.
 * Without APNs secrets it exits quietly, so the schedule is harmless until configured.
 *
 * Usage: npx tsx scripts/send-daily-reminders.ts [--dry-run] [--now 2026-12-24T07:02:00Z]
 *   --dry-run  reads the tokens and the runs, prints who would get which sentence, sends and writes nothing
 *   --now      the moment to plan for (dry run only)
 * Env: NEXT_PUBLIC_SUPABASE_URL, COUNTRIVO_SUPABASE_SERVICE_KEY, APNS_KEY_P8, APNS_KEY_ID, APNS_TEAM_ID,
 *      optional APNS_TOPIC (com.countrivo.app), APNS_HOST (api.push.apple.com), REMINDER_HOUR (8).
 */
import { connect } from "node:http2";
import { createPrivateKey, sign } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { boardDay, dueReminders, REMINDER_HOUR, reminderMessage, reminderPayload, streakBefore, type DueReminder, type ReminderMessage, type ReminderToken } from "../src/features/reach/reminder-push";

const dryRun = process.argv.includes("--dry-run");
const nowFlag = process.argv.indexOf("--now");
const hour = Number(process.env.REMINDER_HOUR ?? REMINDER_HOUR);
const topic = process.env.APNS_TOPIC ?? "com.countrivo.app";
const host = process.env.APNS_HOST ?? "api.push.apple.com";
/** A streak is counted over this many days at most; nobody is told a longer one. */
const STREAK_DAYS = 400;

function providerToken(keyP8: string, keyId: string, teamId: string): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${encode({ alg: "ES256", kid: keyId })}.${encode({ iss: teamId, iat: Math.floor(Date.now() / 1000) })}`;
  const signature = sign("sha256", Buffer.from(unsigned), { key: createPrivateKey(keyP8), dsaEncoding: "ieee-p1363" });
  return `${unsigned}.${signature.toString("base64url")}`;
}

function tokenRows(data: unknown): ReminderToken[] {
  if (!Array.isArray(data)) return [];
  const text = (row: object, key: string) => { const value: unknown = Reflect.get(row, key); return typeof value === "string" ? value : null; };
  return data.flatMap((row: unknown) => {
    if (typeof row !== "object" || row === null) return [];
    const token = text(row, "token"), device = text(row, "device_id");
    return token && device ? [{ token, device_id: device, timezone: text(row, "timezone") ?? "Europe/Berlin", language: text(row, "language"), last_sent_on: text(row, "last_sent_on"), updated_at: text(row, "updated_at") }] : [];
  });
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.COUNTRIVO_SUPABASE_SERVICE_KEY;
  const keyP8 = process.env.APNS_KEY_P8?.replace(/\\n/g, "\n");
  const keyId = process.env.APNS_KEY_ID;
  const teamId = process.env.APNS_TEAM_ID;
  if (!url || !serviceKey || (!dryRun && (!keyP8 || !keyId || !teamId))) {
    console.log("Daily reminders: not configured (database or APNs secrets missing); nothing sent.");
    return;
  }
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) throw new Error("REMINDER_HOUR must be a whole hour from 0 to 23.");
  const now = dryRun && nowFlag > 0 ? new Date(process.argv[nowFlag + 1] ?? "") : new Date();
  if (Number.isNaN(now.getTime())) throw new Error("--now needs an ISO time, for example 2026-12-24T07:02:00Z.");
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const board = boardDay(now);
  // Every column: a database that has no language column yet still answers, and those phones read English.
  const { data, error } = await db.from("countrivo_push_tokens").select("*").eq("enabled", true).limit(10000);
  if (error) throw new Error(`Could not read reminder tokens: ${error.message}`);
  const rows = tokenRows(data);
  const due = dueReminders(rows, now, hour);
  if (!due.length) { console.log(`Daily reminders${dryRun ? " (dry run)" : ""}: ${rows.length} tokens, none due at ${now.toISOString()}.`); return; }

  const since = new Date(Date.parse(`${board}T12:00:00Z`) - STREAK_DAYS * 86_400_000).toISOString().slice(0, 10);
  const plan: { due: DueReminder; message: ReminderMessage }[] = [];
  let played = 0;
  for (const entry of due) {
    const { data: runs, error: runError } = await db.from("countrivo_runs").select("date_key").eq("device_id", entry.deviceId).eq("mode", "daily").eq("status", "complete").eq("archived", false).gte("date_key", since).limit(STREAK_DAYS * 9);
    if (runError) throw new Error(`Could not read the runs of a device: ${runError.message}`);
    const days = new Set<string>((Array.isArray(runs) ? runs : []).flatMap((run: unknown) => { const value: unknown = typeof run === "object" && run !== null ? Reflect.get(run, "date_key") : null; return typeof value === "string" ? [value] : []; }));
    if (days.has(board)) { played++; continue; }
    plan.push({ due: entry, message: reminderMessage({ language: entry.language, board, streak: streakBefore(days, board) }) });
  }
  console.log(`Daily reminders${dryRun ? " (dry run)" : ""}: board ${board}, ${rows.length} tokens, ${due.length} devices due, ${played} already played, ${plan.length} to send.`);
  if (dryRun) {
    // No token is printed: the first eight characters of the device id are enough to follow a row.
    for (const { due: entry, message } of plan) console.log(`  ${entry.deviceId.slice(0, 8)} ${entry.localDate} ${entry.language} ${message.kind.padEnd(6)} ${message.path.padEnd(28)} ${message.body}`);
    return;
  }
  if (!plan.length || !keyP8 || !keyId || !teamId) return;
  const jwt = providerToken(keyP8, keyId, teamId);
  const session = connect(`https://${host}`);
  let sent = 0, dropped = 0, failed = 0;
  try {
    for (const { due: entry, message } of plan) {
      const status = await new Promise<{ code: number; reason: string }>((resolve) => {
        const request = session.request({ ":method": "POST", ":path": `/3/device/${entry.token}`, authorization: `bearer ${jwt}`, "apns-topic": topic, "apns-push-type": "alert", "apns-priority": "10", "apns-collapse-id": `daily-${board}`, "content-type": "application/json" });
        let code = 0, text = "";
        request.on("response", (headers) => { code = Number(headers[":status"]); });
        request.on("data", (chunk: Buffer) => { text += chunk.toString(); });
        request.on("end", () => resolve({ code, reason: text }));
        request.on("error", () => resolve({ code: 0, reason: "network" }));
        request.end(reminderPayload(message));
      });
      // Every token of the device carries the date, so an older token of the same phone is never a second reminder.
      if (status.code === 200) { sent++; await db.from("countrivo_push_tokens").update({ last_sent_on: entry.localDate }).in("token", entry.tokens); }
      else if (status.code === 410 || /BadDeviceToken|Unregistered|DeviceTokenNotForTopic/.test(status.reason)) { dropped++; await db.from("countrivo_push_tokens").update({ enabled: false }).eq("token", entry.token); }
      else { failed++; console.log(`APNs ${status.code}: ${status.reason.slice(0, 120)}`); }
    }
  } finally { session.close(); }
  console.log(`Daily reminders: sent ${sent}, disabled ${dropped} stale tokens, ${failed} failed.`);
  if (failed && !sent) process.exitCode = 1;
}

void main();
