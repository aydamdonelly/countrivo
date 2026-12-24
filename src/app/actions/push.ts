"use server";

import { ensureDeviceId, gameDatabase, readDeviceId } from "@/server/anonymous-identity";

interface PushReply {
  success: boolean;
  error?: string;
}

function validTimeZone(value: unknown): string {
  if (typeof value !== "string" || value.length < 1 || value.length > 64) return "Europe/Berlin";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value;
  } catch {
    return "Europe/Berlin";
  }
}

/**
 * Stores this device's APNs token for the opt-in daily reminder (iOS app only), with the time zone the
 * reminder is timed by and the language it is written in. Called at the yes, and silently on later visits
 * of the app, so both follow the phone.
 */
export async function savePushToken(input: unknown): Promise<PushReply> {
  if (typeof input !== "object" || input === null) return { success: false, error: "invalid" };
  const token = "token" in input && typeof input.token === "string" ? input.token.toLowerCase() : "";
  if (!/^[0-9a-f]{64,200}$/.test(token)) return { success: false, error: "invalid" };
  const timezone = validTimeZone("timezone" in input ? input.timezone : undefined);
  const language = "language" in input && input.language === "de" ? "de" : "en";
  try {
    const deviceId = await ensureDeviceId();
    const row = { token, device_id: deviceId, timezone, enabled: true, updated_at: new Date().toISOString() };
    const saved = await gameDatabase().from("countrivo_push_tokens").upsert({ ...row, language }, { onConflict: "token" }).abortSignal(AbortSignal.timeout(6000));
    if (!saved.error) return { success: true };
    // A database that does not know the language column yet (the migration of 24 December 2026 comes with
    // the release) still keeps the token: the reminder is English there until the next visit of the app.
    const plain = await gameDatabase().from("countrivo_push_tokens").upsert(row, { onConflict: "token" }).abortSignal(AbortSignal.timeout(6000));
    return plain.error ? { success: false, error: "unavailable" } : { success: true };
  } catch {
    return { success: false, error: "unavailable" };
  }
}

/** Turns the reminder off for every token this device registered. */
export async function stopPushReminders(): Promise<PushReply> {
  try {
    const deviceId = await readDeviceId();
    if (!deviceId) return { success: true };
    const { error } = await gameDatabase().from("countrivo_push_tokens").delete().eq("device_id", deviceId).abortSignal(AbortSignal.timeout(6000));
    return error ? { success: false, error: "unavailable" } : { success: true };
  } catch {
    return { success: false, error: "unavailable" };
  }
}
