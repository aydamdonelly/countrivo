/*
 * The reminder on the phone's side (24 December 2026): what this device was asked and what it answered,
 * whether iOS has decided yet, and the one way a token reaches the server. Used by the question after the
 * second daily (`reminder-ask.tsx`), the switch on You (`@/ui/reminder-optin`) and the rating sheet, which
 * stays away on the day of the question (`@/ui/app-review-prompt`).
 *
 * Nothing here runs on the website: every function answers "not the app" before it touches a plugin.
 */
import { savePushToken, stopPushReminders } from "@/app/actions/push";
import { readReminder, reminderWanted, writeReminder, type ReminderAnswer } from "./reminder-memory";
import type { ReminderLanguage } from "./reminder-push";

/** How long iOS gets to hand over a token before the answer is "that did not work". */
const REGISTER_LIMIT_MS = 10_000;


type ReminderPermission = "web" | "undecided" | "granted" | "denied";

/** What iOS says about notifications for the app. `web` everywhere else, and when the plugin does not answer. */
export async function reminderPermission(): Promise<ReminderPermission> {
  try {
    const { Capacitor } = await import("@capacitor/core");
    if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "ios" || !Capacitor.isPluginAvailable("PushNotifications")) return "web";
    const { PushNotifications } = await import("@capacitor/push-notifications");
    const state = (await PushNotifications.checkPermissions()).receive;
    return state === "granted" ? "granted" : state === "denied" ? "denied" : "undecided";
  } catch {
    return "web";
  }
}

/** German for a German page or a German phone, English for everybody else. */
function deviceLanguage(pageLocale: ReminderLanguage): ReminderLanguage {
  if (pageLocale === "de") return "de";
  const first = typeof navigator === "undefined" ? "" : navigator.languages?.[0] ?? navigator.language ?? "";
  return first.toLowerCase().startsWith("de") ? "de" : "en";
}

type RegisterResult = "saved" | "refused" | "failed";

/**
 * Hands the phone's token to the server. iOS answers with a token or an error; when it says nothing within
 * the limit, or the server cannot keep the token, the result is `failed` and the caller says so.
 */
async function registerForReminders(pageLocale: ReminderLanguage, limit: number = REGISTER_LIMIT_MS): Promise<RegisterResult> {
  try {
    const { PushNotifications } = await import("@capacitor/push-notifications");
    return await new Promise<RegisterResult>(resolve => {
      let settled = false;
      const handles: { remove: () => Promise<void> }[] = [];
      const finish = (result: RegisterResult) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        for (const handle of handles) void handle.remove().catch(() => undefined);
        resolve(result);
      };
      const timer = window.setTimeout(() => finish("failed"), limit);
      void (async () => {
        handles.push(await PushNotifications.addListener("registration", token => {
          void savePushToken({ token: token.value, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, language: deviceLanguage(pageLocale) })
            .then(reply => finish(reply.success ? "saved" : "failed"), () => finish("failed"));
        }));
        handles.push(await PushNotifications.addListener("registrationError", () => finish("failed")));
        if (settled) { for (const handle of handles) void handle.remove().catch(() => undefined); return; }
        await PushNotifications.register();
      })().catch(() => finish("failed"));
    });
  } catch {
    return "failed";
  }
}

let refreshed = false;

/**
 * Once per page: when the reminder is on, the token goes to the server again, so its time zone and its
 * language follow the phone (a journey, a new language) and a token iOS has renewed replaces the old one.
 */
export async function refreshReminder(pageLocale: ReminderLanguage): Promise<void> {
  if (refreshed) return;
  refreshed = true;
  if (await reminderPermission() !== "granted" || !reminderWanted(readReminder())) return;
  await registerForReminders(pageLocale);
}

/** A yes: the system dialog (only now), then the token. Remembers how it ended. */
export async function turnReminderOn(pageLocale: ReminderLanguage, dateKey: string | null): Promise<RegisterResult> {
  const memory = readReminder();
  const remember = (answer: ReminderAnswer) => writeReminder({ seenOn: memory.seenOn ?? dateKey, answer, at: Date.now() });
  try {
    const { PushNotifications } = await import("@capacitor/push-notifications");
    const permission = await PushNotifications.requestPermissions();
    if (permission.receive !== "granted") { remember("failed"); return "refused"; }
  } catch {
    remember("failed");
    return "failed";
  }
  const result = await registerForReminders(pageLocale);
  remember(result === "saved" ? "yes" : "failed");
  return result;
}

/** The switch on You, off: the server forgets this device's tokens. */
export async function turnReminderOff(): Promise<boolean> {
  try {
    const reply = await stopPushReminders();
    if (!reply.success) return false;
    writeReminder({ ...readReminder(), answer: "off", at: Date.now() });
    return true;
  } catch {
    return false;
  }
}
