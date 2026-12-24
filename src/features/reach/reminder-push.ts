/*
 * The daily reminder as pure rules (24 December 2026): who is due, and what the one notification says.
 * No database, no clock of its own, no network: `scripts/send-daily-reminders.ts` does the reading and the
 * sending, `scripts/check-reminder.ts` holds these rules.
 *
 * One notification a day at most, at 8:00 where the phone is, in the phone's language, and none for
 * somebody who has already played the board that is open. The sentence names something that is true today
 * (the streak, one of the nine games) and never an answer.
 */
import { dateOffset } from "@/lib/daily-activity";

export type ReminderLanguage = "en" | "de";

/** The hour of the day, where the phone is, at which the reminder goes out. The question in the app promises it. */
export const REMINDER_HOUR = 8;
/** The hourly job may run late or miss an hour: a phone stays due this many hours, and is still asked once. */
export const REMINDER_WINDOW_HOURS = 3;

export function reminderLanguage(value: unknown): ReminderLanguage {
  return value === "de" ? "de" : "en";
}

/** The nine in the order of the day. A name is a name: it is the same in German. */
export const REMINDER_GAMES = [
  { slug: "country-draft", title: "Country Draft", en: "Five rounds, one cabinet.", de: "Fünf Runden, ein Kabinett." },
  { slug: "geo-wordle", title: "GeoWordle", en: "One hidden country, six guesses.", de: "Ein verstecktes Land, sechs Versuche." },
  { slug: "size-up", title: "Size Up", en: "Five countries to size by eye.", de: "Fünf Länder, ihre Größe nach Augenmaß." },
  { slug: "flag-mixer", title: "Flag Mixer", en: "Five flags, one colour off in each.", de: "Fünf Flaggen, an jeder stimmt eine Farbe nicht." },
  { slug: "higher-or-lower", title: "Higher or Lower", en: "Ten calls on one number, the last three count double.", de: "Zehn Vergleiche, die letzten drei zählen doppelt." },
  { slug: "pinpoint", title: "Pinpoint", en: "Five countries to place on a blank map.", de: "Fünf Länder, eine leere Karte." },
  { slug: "stat-guesser", title: "Stat Guesser", en: "Five numbers about the world.", de: "Fünf Zahlen über die Welt." },
  { slug: "blind-pick", title: "Blind Pick", en: "Eight countries, eight world rankings.", de: "Acht Länder, acht Ranglisten." },
  { slug: "flag-quiz", title: "Flag Quiz", en: "Twenty seconds, as many flags as you can name.", de: "Zwanzig Sekunden, so viele Flaggen wie du schaffst." },
] as const;

type ReminderKind = "streak" | "game" | "plain";

export interface ReminderMessage {
  kind: ReminderKind;
  title: string;
  body: string;
  /** What a tap opens: the home, or the game the sentence names. */
  path: string;
}

interface Words {
  streak: (days: number) => string;
  second: string;
  game: (title: string, fact: string) => string;
  plain: string;
}

const WORDS: Readonly<Record<ReminderLanguage, Words>> = {
  en: {
    streak: days => `Your streak stands at ${days} days. Today’s nine games are up.`,
    second: "You played yesterday. Today makes it two days in a row.",
    game: (title, fact) => `Today’s ${title} is up. ${fact}`,
    plain: "Nine new geography games are up. The first one takes under a minute.",
  },
  de: {
    streak: days => `Deine Serie steht bei ${days} Tagen. Die neun Spiele von heute sind da.`,
    second: "Du hast gestern gespielt. Heute wären es zwei Tage in Folge.",
    game: (title, fact) => `${title} von heute ist da. ${fact}`,
    plain: "Neun neue Geografie-Spiele sind da. Das erste dauert keine Minute.",
  },
};

const DAY = 86_400_000;

function dayNumber(dateKey: string): number {
  return Math.round(Date.parse(`${dateKey}T12:00:00Z`) / DAY);
}

/** Days in a row that end yesterday. Today does not count: who has played today gets no reminder. */
export function streakBefore(playedDays: Iterable<string>, board: string): number {
  const played = new Set(playedDays);
  let days = 0;
  while (played.has(dateOffset(board, -days - 1))) days++;
  return days;
}

/**
 * The sentence of the day. It alternates from one day to the next (streak, a game, the plain line; without
 * a streak a game and the plain line), and the game moves on every time its turn comes.
 */
export function reminderMessage(input: { language: ReminderLanguage; board: string; streak: number }): ReminderMessage {
  const { language, board, streak } = input;
  const words = WORDS[language], home = language === "de" ? "/de" : "/";
  const kinds: readonly ReminderKind[] = streak >= 1 ? ["streak", "game", "plain"] : ["game", "plain"];
  const day = dayNumber(board);
  const kind = kinds[day % kinds.length];
  if (kind === "streak") return { kind, title: "Countrivo", body: streak >= 2 ? words.streak(streak) : words.second, path: home };
  if (kind === "plain") return { kind, title: "Countrivo", body: words.plain, path: home };
  const game = REMINDER_GAMES[Math.floor(day / kinds.length) % REMINDER_GAMES.length];
  return { kind, title: "Countrivo", body: words.game(game.title, game[language]), path: `${language === "de" ? "/de" : ""}/games/${game.slug}` };
}

/** The only addresses a notification may open: a home or a game page, in either language. */
export function reminderPath(value: unknown): string | null {
  return typeof value === "string" && /^(?:\/|\/de|(?:\/de)?\/games\/[a-z0-9-]{1,40})$/.test(value) ? value : null;
}

export interface ReminderToken {
  token: string;
  device_id: string;
  timezone: string;
  language?: string | null;
  last_sent_on: string | null;
  updated_at?: string | null;
}

export interface DueReminder {
  deviceId: string;
  /** The newest token of the device: an older one belongs to an earlier install of the same phone. */
  token: string;
  /** Every token of the device, so that all of them carry today's date afterwards. */
  tokens: string[];
  language: ReminderLanguage;
  /** The date where the phone is. */
  localDate: string;
}

export function localParts(now: Date, timeZone: string): { date: string; hour: number } {
  let zone = timeZone;
  try { new Intl.DateTimeFormat("en-CA", { timeZone: zone }); } catch { zone = "Europe/Berlin"; }
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const get = (type: string) => parts.find(part => part.type === type)?.value ?? "";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, hour: Number(get("hour")) };
}

/** The Berlin day whose board is open at `now`. */
export function boardDay(now: Date): string {
  return localParts(now, "Europe/Berlin").date;
}

/**
 * Who is due at `now`: one entry per device whose local time is inside the window after `hour` and that has
 * had no reminder on its local date, on any of its tokens.
 */
export function dueReminders(rows: readonly ReminderToken[], now: Date, hour: number = REMINDER_HOUR): DueReminder[] {
  const devices = new Map<string, ReminderToken[]>();
  for (const row of rows) devices.set(row.device_id, [...(devices.get(row.device_id) ?? []), row]);
  const due: DueReminder[] = [];
  for (const [deviceId, tokens] of devices) {
    const newest = [...tokens].sort((a, b) => (b.updated_at ?? "").localeCompare(a.updated_at ?? "") || a.token.localeCompare(b.token))[0];
    const local = localParts(now, newest.timezone);
    if (local.hour < hour || local.hour >= hour + REMINDER_WINDOW_HOURS) continue;
    if (tokens.some(row => row.last_sent_on === local.date)) continue;
    due.push({ deviceId, token: newest.token, tokens: tokens.map(row => row.token), language: reminderLanguage(newest.language), localDate: local.date });
  }
  return due;
}

/** What Apple's service is handed for one phone. `path` travels beside `aps` and comes back in the tap. */
export function reminderPayload(message: ReminderMessage): string {
  return JSON.stringify({ aps: { alert: { title: message.title, body: message.body }, sound: "default" }, path: message.path });
}
