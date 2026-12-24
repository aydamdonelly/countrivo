// The daily reminder as rules: who is due, what the notification says, and when the app asks.
// No server, no browser, no database, nothing sent. Run: ./node_modules/.bin/tsx scripts/check-reminder.ts
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { boardDay, dueReminders, localParts, REMINDER_GAMES, REMINDER_HOUR, REMINDER_WINDOW_HOURS, reminderLanguage, reminderMessage, reminderPath, reminderPayload, streakBefore, type ReminderToken } from "../src/features/reach/reminder-push";
import { ASK_AFTER, askOpen, firstReminder, reminderDay, reminderWanted, type ReminderMemory } from "../src/features/reach/reminder-memory";
import { getDailyGames } from "../src/lib/data/registry";

let checks = 0;
function check(value: unknown, label: string) { assert.ok(value, label); checks++; }

// 1. The games a reminder can name are the nine dailies, each once, with its registered name.
const dailies = getDailyGames();
check(REMINDER_GAMES.length === 9 && dailies.length === 9, "Nine dailies");
for (const game of REMINDER_GAMES) check(dailies.some(daily => daily.slug === game.slug && daily.title === game.title), `${game.slug} is a daily with this name`);
check(new Set(REMINDER_GAMES.map(game => game.slug)).size === 9, "No game twice");
check(JSON.stringify(REMINDER_GAMES.map(game => game.slug)) === JSON.stringify(["country-draft", "geo-wordle", "size-up", "flag-mixer", "higher-or-lower", "pinpoint", "stat-guesser", "blind-pick", "flag-quiz"]), "The order of the day");

// 2. Every sentence, in both languages, for every streak and a whole year of days.
const days = Array.from({ length: 366 }, (_, index) => new Date(Date.UTC(2026, 11, 24 + index, 12)).toISOString().slice(0, 10));
const bodies = { en: new Set<string>(), de: new Set<string>() };
for (const language of ["en", "de"] as const) {
  for (const streak of [0, 1, 2, 7, 60, 365]) {
    let previous = "";
    const seen = new Set<string>(), named = new Set<string>();
    for (const board of days) {
      const message = reminderMessage({ language, board, streak });
      bodies[language].add(message.body);
      assert.equal(message.title, "Countrivo");
      assert.ok(message.body.length >= 30 && message.body.length <= 110, `fits a lock screen: ${message.body}`);
      assert.ok(!/[!\u2014\u2013]|\p{Extended_Pictographic}/u.test(message.body), `no exclamation mark, dash or emoji: ${message.body}`);
      assert.ok(/[.]$/.test(message.body), `ends as a sentence: ${message.body}`);
      assert.ok(reminderPath(message.path) === message.path, `opens an allowed address: ${message.path}`);
      assert.ok(language === "de" ? message.path.startsWith("/de") : !message.path.startsWith("/de"), "the address is in the language of the sentence");
      assert.notEqual(message.kind, previous, `two days in a row never read the same kind (${board})`);
      if (message.kind === "streak") assert.ok(streak >= 1, "a streak is only named when there is one");
      if (message.kind === "streak" && streak >= 2) assert.ok(message.body.includes(String(streak)), "the streak is the real number");
      if (message.kind === "game") {
        const game = REMINDER_GAMES.find(entry => message.path.endsWith(`/games/${entry.slug}`));
        assert.ok(game && message.body.includes(game.title), "the game in the sentence is the game the tap opens");
        named.add(game.slug);
      }
      previous = message.kind;
      seen.add(message.kind);
      checks++;
    }
    check(seen.size === (streak >= 1 ? 3 : 2), `${language}, streak ${streak}: ${streak >= 1 ? "three" : "two"} kinds of sentence alternate`);
    check(named.size === 9, `${language}, streak ${streak}: every game gets its turn`);
  }
}
check(bodies.en.size >= 12 && bodies.de.size >= 12, "At least twelve different sentences per language");
check([...bodies.de].every(body => !/\b(the|is up|today)\b/i.test(body)) && [...bodies.en].every(body => !/\b(heute|sind da|ist da)\b/i.test(body)), "No sentence mixes the languages");
check(reminderMessage({ language: "en", board: "2026-12-26", streak: 1 }).kind !== "streak" || /two days/.test(reminderMessage({ language: "en", board: "2026-12-26", streak: 1 }).body), "One day played is told as the chance for two");
check(reminderLanguage("de") === "de" && reminderLanguage("en") === "en" && reminderLanguage(null) === "en" && reminderLanguage("fr") === "en" && reminderLanguage(undefined) === "en", "Unknown languages read English");
const payload: unknown = JSON.parse(reminderPayload(reminderMessage({ language: "de", board: "2026-12-25", streak: 0 })));
check(typeof payload === "object" && payload !== null && "aps" in payload && "path" in payload, "The payload carries the alert and the address");
for (const bad of ["", "/admin", "/games", "/games/", "/games/size-up/play", "/de/", "//x", "https://countrivo.com/", "/games/Size-Up", "/de/de/games/x", 5, null]) check(reminderPath(bad) === null, `not an address a reminder opens: ${String(bad)}`);
for (const good of ["/", "/de", "/games/size-up", "/de/games/geo-wordle"]) check(reminderPath(good) === good, `an address a reminder opens: ${good}`);

// 3. The streak ends yesterday.
check(streakBefore([], "2026-12-24") === 0, "No runs, no streak");
check(streakBefore(["2026-12-23"], "2026-12-24") === 1, "Yesterday alone is one day");
check(streakBefore(["2026-12-21", "2026-12-22", "2026-12-23"], "2026-12-24") === 3, "Three days up to yesterday");
check(streakBefore(["2026-12-20", "2026-12-22", "2026-12-23"], "2026-12-24") === 2, "A gap ends it");
check(streakBefore(["2026-12-22"], "2026-12-24") === 0, "A missed yesterday is no streak");
check(streakBefore(["2026-12-23", "2026-12-24"], "2026-12-24") === 1, "Today is not counted in");
check(streakBefore(["2026-02-27", "2026-02-28", "2026-03-01"], "2026-03-02") === 3 && streakBefore(["2026-12-31", "2027-01-01"], "2027-01-02") === 2, "Month and year ends");

// 4. Who is due: 8:00 where the phone is, once per device and local date.
const token = (id: string, device: string, timezone: string, extra: Partial<ReminderToken> = {}): ReminderToken => ({ token: id.repeat(64), device_id: device, timezone, language: "en", last_sent_on: null, updated_at: "2026-12-20T10:00:00Z", ...extra });
const rows = [
  token("a", "berlin", "Europe/Berlin", { language: "de" }),
  token("b", "newyork", "America/New_York"),
  token("c", "tokyo", "Asia/Tokyo"),
  token("d", "auckland", "Pacific/Auckland"),
  token("e", "kolkata", "Asia/Kolkata"),
  token("f", "broken", "Not/AZone"),
];
check(REMINDER_HOUR === 8 && REMINDER_WINDOW_HOURS === 3, "8:00, and three hours for a late job");
const at = (iso: string) => dueReminders(rows, new Date(iso)).map(entry => entry.deviceId).sort().join(",");
check(at("2026-12-24T07:02:00Z") === "berlin,broken", "07:02 UTC in winter: 8:02 in Berlin (an unknown zone is read as Berlin)");
check(at("2026-12-24T13:02:00Z") === "newyork", "13:02 UTC: 8:02 in New York");
check(at("2026-12-23T23:02:00Z") === "tokyo", "23:02 UTC: 8:02 in Tokyo");
check(at("2026-12-24T02:32:00Z") === "kolkata", "A half-hour zone: 8:02 in Kolkata");
check(at("2026-12-24T01:02:00Z") === "tokyo", "10:02 in Tokyo is still inside the window");
check(at("2026-12-23T19:02:00Z") === "auckland", "19:02 UTC: 8:02 in Auckland");
check(!at("2026-12-24T06:59:00Z").includes("berlin") && at("2026-12-24T16:30:00Z") === "", "Not at 7:59 in Berlin, and nobody of these six at 16:30 UTC");
check(at("2026-12-24T09:59:00Z") === "berlin,broken" && at("2026-12-24T10:00:00Z") === "", "Due until 10:59 in Berlin, not at 11:00");
check(at("2026-07-01T06:02:00Z") === "berlin,broken", "Summer time: 8:02 in Berlin is 06:02 UTC");
const berlin = dueReminders(rows, new Date("2026-12-24T07:02:00Z")).find(entry => entry.deviceId === "berlin");
check(berlin?.language === "de" && berlin.localDate === "2026-12-24", "The language and the local date travel with the entry");
check(dueReminders(rows, new Date("2026-12-23T19:02:00Z"))[0].localDate === "2026-12-24", "Auckland is already on the next date");
// One a day: after a send the device is quiet for the rest of its window and due again the next morning.
const sent = rows.map(row => row.device_id === "berlin" ? { ...row, last_sent_on: "2026-12-24" } : row);
check(!dueReminders(sent, new Date("2026-12-24T08:02:00Z")).some(entry => entry.deviceId === "berlin"), "Sent today: not due an hour later");
check(dueReminders(sent, new Date("2026-12-25T07:02:00Z")).some(entry => entry.deviceId === "berlin"), "Due again the next morning");
let pushes = 0;
{
  let state = [token("a", "berlin", "Europe/Berlin")];
  for (let minute = 0; minute < 3 * 24 * 60; minute += 20) {
    const now = new Date(Date.parse("2026-12-24T00:02:00Z") + minute * 60_000);
    for (const entry of dueReminders(state, now)) { pushes++; state = state.map(row => entry.tokens.includes(row.token) ? { ...row, last_sent_on: entry.localDate } : row); }
  }
}
check(pushes === 3, "A job every twenty minutes for three days sends three reminders, one a day");
// Two tokens of one device are one reminder, to the newer one; a send on either keeps both quiet.
const pair = [token("a", "phone", "Europe/Berlin", { updated_at: "2026-11-01T10:00:00Z" }), token("b", "phone", "Europe/Berlin", { updated_at: "2026-12-20T10:00:00Z", language: "de" })];
const one = dueReminders(pair, new Date("2026-12-24T07:02:00Z"));
check(one.length === 1 && one[0].token === "b".repeat(64) && one[0].tokens.length === 2 && one[0].language === "de", "Two tokens, one reminder, to the newer token in its language");
check(dueReminders([{ ...pair[0], last_sent_on: "2026-12-24" }, pair[1]], new Date("2026-12-24T07:02:00Z")).length === 0, "A send on the older token counts for the device");
check(boardDay(new Date("2026-12-23T22:59:00Z")) === "2026-12-23" && boardDay(new Date("2026-12-23T23:00:00Z")) === "2026-12-24", "The board changes at midnight in Berlin");
check(localParts(new Date("2026-12-24T07:02:00Z"), "Europe/Berlin").hour === 8, "Local hour");

// 5. When the app asks, and when the rating sheet waits.
const memory = (extra: Partial<ReminderMemory> = {}): ReminderMemory => ({ seenOn: null, answer: null, at: 0, ...extra });
check(ASK_AFTER === 2, "After the second daily");
check(!askOpen(memory(), "2026-12-24", 0) && !askOpen(memory(), "2026-12-24", 1), "Not after the first daily");
check(askOpen(memory(), "2026-12-24", 2) && askOpen(memory(), "2026-12-24", 5), "From the second daily on");
check(askOpen(memory({ seenOn: "2026-12-24" }), "2026-12-24", 3), "Seen and unanswered: still there on the same day");
check(!askOpen(memory({ seenOn: "2026-12-24" }), "2026-12-25", 2), "Seen and left alone: never again on a later day");
for (const answer of ["yes", "no", "off", "failed"] as const) check(!askOpen(memory({ seenOn: "2026-12-24", answer }), "2026-12-24", 2) && !askOpen(memory({ answer }), "2026-12-30", 9), `An answer (${answer}) closes the question for good`);
check(reminderDay(memory({ seenOn: "2026-12-24" }), "2026-12-24") && !reminderDay(memory({ seenOn: "2026-12-24" }), "2026-12-25") && !reminderDay(memory(), "2026-12-24"), "The rating sheet waits on the day of the question only");
check(reminderWanted(memory({ answer: "yes" })) && reminderWanted(memory()) && !reminderWanted(memory({ answer: "off" })) && !reminderWanted(memory({ answer: "no" })) && !reminderWanted(memory({ answer: "failed" })), "On means a yes, or a permission from before the question existed");

// 6. What a yes promises, seen from the phone (the check runs in whatever zone the machine has, so the
// expectation is computed the same independent way: the Berlin date of the next local 8:00).
for (const iso of ["2026-12-24T06:00:00Z", "2026-12-24T12:00:00Z", "2026-12-24T20:00:00Z", "2026-12-25T02:00:00Z"]) {
  const now = new Date(iso), next = new Date(now);
  next.setHours(8, 0, 0, 0);
  const today = next > now;
  if (!today) next.setDate(next.getDate() + 1);
  const board = boardDay(now), expected = boardDay(next) === board ? "later" : today ? "today" : "tomorrow";
  check(firstReminder(board, now) === expected, `A yes at ${iso} promises "${expected}"`);
}

// 7. The parts that only a phone can prove are at least written the way the rules say.
const ask = readFileSync("src/features/reach/reminder-ask.tsx", "utf8"), native = readFileSync("src/features/reach/reminder.ts", "utf8"), review = readFileSync("src/ui/app-review-prompt.tsx", "utf8"), shell = readFileSync("src/features/play/shell/play-shell.tsx", "utf8");
check(ask.includes('data-usage="remind"') && ask.includes('data-usage="remind_later"'), "Both answers are counted");
check(ask.includes("Remind me when tomorrow’s games are up?") && ask.includes("Yes, at 8:00") && ask.includes("Not now") && ask.includes("Soll ich dich erinnern, wenn die Spiele von morgen da sind?") && ask.includes("Ja, um 8 Uhr") && ask.includes("Nicht jetzt"), "The question and its answers in both languages");
check(!/requestPermissions|\.register\(/.test(ask) && native.split("requestPermissions").length === 2 && native.indexOf("requestPermissions") > native.indexOf("export async function turnReminderOn"), "The system dialog is opened in one place only: after a yes");
check(/window\.setTimeout\(\(\) => finish\("failed"\), limit\)/.test(native), "Registering has a time limit");
check(review.includes("reminderDay(") && review.includes("askOpen("), "The rating sheet asks the reminder first");
check(shell.indexOf("<ReminderAsk") > shell.indexOf('className="play-next"') && shell.indexOf("<ReminderAsk") < shell.indexOf("<ResultRest"), "The question stands below the next game and above the rest");
const migration = readFileSync("supabase/migrations/20261224110000_countrivo_reminder_language.sql", "utf8");
check(/add column if not exists language text not null default 'en'/.test(migration) && /enable row level security/.test(migration) && /revoke all on public\.countrivo_push_tokens from public, anon, authenticated/.test(migration) && !/\b(?:drop|truncate)\b|delete from/i.test(migration), "The migration adds the language and takes nothing away");

console.log(`Reminder: ${checks} checks passed; games, sentences in two languages over a year, streak, who is due in six zones, one a day, the question, the rating sheet, the promise of a yes.`);
