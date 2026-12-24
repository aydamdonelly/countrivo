// Pure rules of the next-game handoff: the cyclic daily order and what the last game of the day hands over.
// No server, no browser, no database. Run: ./node_modules/.bin/tsx scripts/check-next-daily.ts
import assert from "node:assert/strict";
import { dailyProgress, nextDailyAfter } from "../src/features/play/daily-progress";
import { getDailyGames } from "../src/lib/data/registry";
import { isGameSlug } from "../src/ui/types";

let checks = 0;
function check(value: unknown, label: string) { assert.ok(value, label); checks++; }

// The same list the play page hands to every host (features/play/server.ts, dailyRefs).
// A new daily needs its own branch in the play page as well: the generic host and the lockout branch
// still list their next dailies in table order, and no current daily reaches either of them.
const table = getDailyGames().flatMap((game) => isGameSlug(game.slug) ? [{ slug: game.slug, title: game.title }] : []);
const order: string[] = table.map((daily) => daily.slug);
check(JSON.stringify(order) === JSON.stringify(["country-draft", "geo-wordle", "size-up", "flag-mixer", "higher-or-lower", "pinpoint", "stat-guesser", "blind-pick", "flag-quiz"]), "The table order this check was written against");

// 1. With nothing else finished every game hands over to its successor; the last one wraps to the first.
order.forEach((slug, index) => {
  check(nextDailyAfter(table, new Set([slug]), slug)?.slug === order[(index + 1) % order.length], `${slug} hands over to its successor`);
});
check(nextDailyAfter(table, new Set(["geo-wordle"]), "geo-wordle")?.slug === "size-up", "A GeoWordle start is offered Size Up, the next in the owner's order");
check(nextDailyAfter(table, new Set(["geo-wordle", "size-up"]), "size-up")?.slug === "flag-mixer" && nextDailyAfter(table, new Set(["geo-wordle", "size-up", "flag-mixer"]), "flag-mixer")?.slug === "higher-or-lower", "Size Up hands over to Flag Mixer, Flag Mixer to Higher or Lower");

// 2. Every set of finished games, every game just played, against an independent reference by rotation.
for (let mask = 0; mask < 1 << order.length; mask++) {
  const finished = new Set(order.filter((_, bit) => mask & (1 << bit)));
  for (const [index, slug] of order.entries()) {
    const expected = [...order.slice(index + 1), ...order.slice(0, index)].find((other) => !finished.has(other));
    const actual = nextDailyAfter(table, finished, slug)?.slug;
    assert.equal(actual, expected, `after ${slug} with ${[...finished].join(",") || "nothing"} finished`);
    assert.ok(actual !== slug && (actual === undefined || !finished.has(actual)), "never the game just played, never a finished game");
    checks++;
  }
}

// 3. Edges.
check(nextDailyAfter(table, new Set(order), "pinpoint") === undefined, "All finished: nothing to offer");
check(nextDailyAfter([], new Set<string>(), "pinpoint") === undefined, "An empty table offers nothing");
check(nextDailyAfter(table, new Set<string>(), "speed-flags")?.slug === "country-draft", "A slug outside the table starts from the top");
check(nextDailyAfter(table, new Set(["country-draft"]), "capital-quiz")?.slug === "geo-wordle", "Outside the table, finished games are still skipped");
check(nextDailyAfter(table, new Set(["flag-quiz", "country-draft"]), "flag-quiz")?.slug === "geo-wordle", "The wrap skips finished games at the top");
check(nextDailyAfter([{ slug: "only" }], new Set<string>(), "only") === undefined, "A single daily never offers itself");

// 4. dailyProgress: only `next` changes its order, nothing else moves.
const base = { dailies: table, dayScores: { "country-draft": "142 / 195" }, dateKey: "2026-12-21", activity: undefined };
const mid = dailyProgress({ ...base, shotToday: ["country-draft"] }, "pinpoint", "880 of 1,200");
check(mid.next?.slug === "stat-guesser", "After Pinpoint with Draft done: Stat Guesser");
check(mid.done === 2 && mid.total === 9 && mid.dayShare === undefined, "Counts and the day share are untouched");
check(JSON.stringify(mid.dailies.map((daily) => daily.slug)) === JSON.stringify(order), "The day strip keeps table order");
check(mid.scores.pinpoint === "880 of 1,200" && mid.scores["country-draft"] === "142 / 195", "Scores carry the game just played");
const first = dailyProgress({ ...base, dayScores: {}, shotToday: [] }, "geo-wordle", "3/6");
check(first.next?.slug === "size-up" && first.done === 1, "The first game of the day is GeoWordle: Size Up is next");
const reload = dailyProgress({ ...base, shotToday: ["country-draft", "pinpoint"] }, "pinpoint", undefined);
check(reload.next?.slug === "stat-guesser" && reload.done === 2, "A reload of a finished game (its slug already in shotToday) gives the same answer");
const last = dailyProgress({ ...base, shotToday: order.filter((slug) => slug !== "geo-wordle") }, "geo-wordle", "3/6");
check(last.next === undefined && typeof last.dayShare === "string" && last.done === 9, "The last game completes the day");
// A device that finished every older daily before Size Up and Flag Mixer became dailies: the day is open again, and the two new games are what it is offered.
const before = ["country-draft", "geo-wordle", "higher-or-lower", "pinpoint", "stat-guesser", "blind-pick", "flag-quiz"];
const releaseDay = dailyProgress({ ...base, shotToday: before }, "flag-quiz", undefined);
check(releaseDay.done === 7 && releaseDay.total === 9 && releaseDay.next?.slug === "size-up" && releaseDay.dayShare === undefined, "Every older daily finished before the release: 7 of 9, Size Up is next, the day is not complete");
const releaseLast = dailyProgress({ ...base, dayScores: Object.fromEntries([...before, "size-up"].map((slug) => [slug, "1"])), shotToday: [...before, "size-up"] }, "flag-mixer", "412 of 600");
check(releaseLast.done === 9 && releaseLast.next === undefined && typeof releaseLast.dayShare === "string", "The two new games complete that day again");
const shared = (releaseLast.dayShare ?? "").split("\n");
check(shared.length === 11 && shared[3] === "Size Up: 1" && shared[4] === "Flag Mixer: 412 of 600", "A full day shares a title line, nine score lines in table order and the link");
const wrap = dailyProgress({ ...base, shotToday: ["pinpoint", "stat-guesser", "higher-or-lower"] }, "country-draft", "142 of 195");
check(wrap.next?.slug === "geo-wordle", "After Country Draft comes the next unfinished game");

console.log(`check-next-daily: ${checks} checks passed; pure functions only.`);
