/*
 * The day's table (src/lib/day-table.ts): points per board, places, goals and climbs, on made-up runs.
 * Run: npm run check:day
 */
import { dayRise, gapAhead } from "@/features/play/result/day-rise";
import { boardResult, fullResult } from "@/features/play/shell/board-words";
import { rowsOf } from "@/features/play/shell/game-rows";
import { scoreText } from "@/i18n/format";
import { beatShare, boardPoints, boardView, buildDayTable, climbBy, cutRows, dayView, EMPTY_DAY, goalsWithin, placeTells, raceAt, scoredNothing, standingIn, WHOLE_BOARD, type DayRun } from "@/lib/day-table";
import { mulberry32 } from "@/lib/seeded-random";
import { stripScore } from "@/ui/result-format";

let failed = 0, passed = 0;
function eq(actual: unknown, expected: unknown, label: string): void {
  if (JSON.stringify(actual) === JSON.stringify(expected)) { passed++; return; }
  failed++;
  console.error(`FAIL ${label}\n  expected ${JSON.stringify(expected)}\n  actual   ${JSON.stringify(actual)}`);
}

const ORDER = ["country-draft", "geo-wordle", "size-up"];
let minute = 0;
const run = (player: string, slug: string, sort: number, name: string | null = null): DayRun =>
  ({ player, slug, sort, display: String(sort), name, iso2: "DE", at: `2026-12-23T10:${String(minute++).padStart(2, "0")}:00Z` });

eq([10, 8, 8, 1].map(score => boardPoints("size-up", [10, 8, 8, 1], score)), [100, 75, 75, 25], "the winner gets 100, equal scores share a place, the last a share by place");
eq(boardPoints("size-up", [5], 5), 100, "alone on a board is first");
eq([scoredNothing("geo-wordle", 0), scoredNothing("pinpoint", 0), scoredNothing("pinpoint", 1), scoredNothing("blind-pick", 0), scoredNothing("blind-pick", -40)], [true, true, false, false, false], "nothing found or scored is nothing; Blind Pick's 0 is its best");
eq(boardPoints("geo-wordle", [0, 0, 0, 0], 0), 0, "nobody is first on a board nobody has solved");
eq(boardPoints("blind-pick", [0, -12, -40], 0), 100, "a perfect Blind Pick is worth the most");

const runs: DayRun[] = [
  run("ada", "country-draft", 150, "Ada"), run("ben", "country-draft", 140, "Ben"), run("cem", "country-draft", 120), run("dot", "country-draft", 90, "Dot"),
  run("ada", "geo-wordle", 4, "Ada"), run("cem", "geo-wordle", 5),
];
const table = buildDayTable(runs, ORDER, "2026-12-23", "ben");
eq(table.players.map(player => [player.name, player.points, player.rank, player.games.length]), [["Ada", 150, 1, 2], [null, 150, 1, 2], ["Ben", 75, 3, 1], ["Dot", 25, 4, 1]], "points add up across boards, equal points share a place, a name stands before a guest");
eq(table.boards["country-draft"].map(score => [score.name, score.rank, score.points, score.you ?? false]), [["Ada", 1, 100, false], ["Ben", 2, 75, true], [null, 3, 50, false], ["Dot", 4, 25, false]], "a board lists its results best first and marks the asking device");
eq(Object.keys(table.boards), ["country-draft", "geo-wordle"], "a game nobody played has no board");
eq(JSON.stringify(table).includes("ada"), false, "the device tags stay on the server");
eq(standingIn(table), { points: 75, rank: 3, of: 4, games: ["country-draft"] }, "the own standing");
eq(goalsWithin(table), [{ gain: 76, name: null, iso2: "DE", rank: 1 }, { gain: 76, name: "Ada", iso2: "DE", rank: 1 }].slice(0, 1), "one goal when the nearest and the best place cost the same");

const visitor = buildDayTable(runs, ORDER, "2026-12-23", "new");
eq(standingIn(visitor), { points: 0, rank: null, of: 5, games: [] }, "a new visitor would be one more player");
eq(goalsWithin(visitor), [{ gain: 26, name: "Dot", iso2: "DE", rank: 4 }, { gain: 76, name: "Ben", iso2: "DE", rank: 3 }], "a first game can pass the last player and, at best, Ben");

const tied = goalsWithin(buildDayTable([run("me", "size-up", 5), run("gus", "size-up", 5), run("kim", "size-up", 9, "Kim")], ORDER, "2026-12-23", "me"));
eq(tied, [{ gain: 34, name: "Kim", iso2: "DE", rank: 1 }], "somebody with as many points as you is not ahead of you: the next one with more is");
eq([gapAhead(tied[0], "en"), gapAhead(tied[0], "de"), gapAhead({ ...tied[0], name: null }, "en"), gapAhead({ ...tied[0], name: null }, "de")], ["33 points behind Kim", "33 Punkte hinter Kim", "33 points to 1st place", "Noch 33 bis Platz 1"], "the distance as the card of the next game tells it");
eq(goalsWithin(buildDayTable([run("me", "geo-wordle", 0), run("gus", "geo-wordle", 0)], ORDER, "2026-12-23", "me")), [], "nobody is ahead while nobody has a point");

const after = buildDayTable([...runs, run("ben", "size-up", 400, "Ben")], ORDER, "2026-12-23", "ben");
const climb = climbBy(after, "size-up");
eq(climb && { ...climb, passed: climb.passed.map(player => player.name) }, { before: 75, after: 175, gained: 100, rank: 1, from: 3, passed: ["Ada", null], passedCount: 2 }, "a new game lifts Ben over two players, the named one first");
eq(climbBy(table, "country-draft"), { before: 0, after: 75, gained: 75, rank: 3, from: null, passed: [{ name: "Dot", iso2: "DE" }], passedCount: 1 }, "the first game of the day comes from no place");
eq(climbBy(after, "geo-wordle"), null, "no climb from a game Ben has not played");
eq(beatShare(table.boards["country-draft"]), { beaten: 2, others: 3 }, "two of three others were worse");
eq(beatShare(buildDayTable([run("ada", "size-up", 1)], ORDER, "2026-12-23", "ada").boards["size-up"]), null, "alone on a board nobody is beaten");
eq(standingIn(EMPTY_DAY("2026-12-23")), { points: 0, rank: null, of: 1, games: [] }, "an empty day has room for one");

const renamed = buildDayTable([run("eve", "country-draft", 1, "Old"), run("eve", "geo-wordle", 1, "New"), run("eve", "size-up", 1)], ORDER, "2026-12-23", null);
eq(renamed.players.map(player => player.name), ["New"], "the newest chosen name speaks for the player");

const long = Array.from({ length: 30 }, (_, index) => ({ id: index, ...(index === 20 ? { you: true as const } : {}) }));
eq(cutRows(long, 3, 1).map(row => [row.id, row.gap ?? 0]), [[0, 0], [1, 0], [2, 0], [19, 16], [20, 0], [21, 0]], "a long table keeps its leaders and the rows around you, and counts the gap");
eq(cutRows(long.slice(0, 2), 3, 1).length, 2, "a short table stays whole");

const draft = boardView(table, "country-draft");
eq(raceAt(draft, 130), { passed: 2, others: 3, rank: 2, next: table.boards["country-draft"][0] }, "a running score passes the lower results, your own row does not count");
eq(raceAt(draft, 200), { passed: 3, others: 3, rank: 1, next: null }, "ahead of everyone nobody comes next");
eq(raceAt(draft, 0).passed, 0, "nobody is passed at zero");
eq(raceAt(boardView(table, "size-up"), 10), { passed: 0, others: 0, rank: 1, next: null }, "an empty board has nobody to race");

const crowd = buildDayTable(Array.from({ length: WHOLE_BOARD + 30 }, (_, index) => run(`p${index}`, "size-up", index, `P${index}`)), ORDER, "2026-12-23", "p5");
const cut = boardView(crowd, "size-up");
eq([cut.players, cut.rows.length < cut.players, cut.sorts?.length], [WHOLE_BOARD + 30, true, WHOLE_BOARD + 30], "a big board is cut, its scores are not");
eq([raceAt(cut, 50).passed, raceAt(cut, 50).others], [49, WHOLE_BOARD + 29], "the race counts every result of a cut board, without your own");

const view = dayView(table, ORDER, "geo-wordle", null);
eq(view.games["country-draft"], { players: 4, best: { name: "Ada", iso2: "DE", display: "150" }, you: { display: "140", rank: 2, points: 75 } }, "one line per game with the leader and your own result");
eq(view.games["size-up"], { players: 0, best: null, you: null }, "a game nobody played says so");
eq([view.board?.players, view.climb, view.yesterday], [2, null, null], "the board on screen travels along, without a climb before you played");
eq(dayView(EMPTY_DAY("2026-12-23"), ORDER, "geo-wordle", table).yesterday?.players, 2, "yesterday keeps an empty board company");
eq(dayView(EMPTY_DAY("2026-12-23"), ORDER, "size-up", table).yesterday, null, "a board that was empty yesterday too stays away");

/* A game that brought nothing: on its board without a place, worth no points, and nobody's best. */
const quiet = buildDayTable([...["ada", "ben", "cem"].map(player => run(player, "geo-wordle", 0)), run("ben", "country-draft", 120, "Ben")], ORDER, "2026-12-23", "ben");
eq(quiet.boards["geo-wordle"].map(score => [score.rank, score.points]), [[null, 0], [null, 0], [null, 0]], "four who all failed are not all first");
const morning = dayView(quiet, ORDER, "geo-wordle");
eq([morning.games["geo-wordle"].best, morning.games["geo-wordle"].players], [null, 3], "a board nobody has solved has no best result");
eq(standingIn(quiet).points, 100, "the day keeps what the other games brought");

/* The day line of a result, in both languages. */
const many = (own: Record<string, number>): DayRun[] => [...Array.from({ length: 6 }, (_, index) => ORDER.map(slug => run(`o${index}`, slug, 50 + index, index ? null : "Kofi"))).flat(), ...Object.entries(own).map(([slug, sort]) => run("me", slug, sort))];
const lineOf = (own: Record<string, number>, slug: string, locale: "en" | "de"): string => {
  const rise = dayRise(dayView(buildDayTable(many(own), ORDER, "2026-12-23", "me"), ORDER, slug), locale);
  return rise ? `${rise.before ?? "-"} ${rise.after} ${rise.text}` : "";
};
eq(lineOf({ "size-up": 10 }, "size-up", "en"), "- 14 points for the day, by your place on each board. Two games left to climb.", "a first result at the bottom hears where its points come from and what is open, not that it is last");
eq(lineOf({ "size-up": 10 }, "size-up", "de"), "- 14 Punkte für den Tag, je nach Platz in jedem Spiel. Noch zwei Spiele zum Aufholen.", "in German");
eq(lineOf({ "size-up": 90, "geo-wordle": 90 }, "geo-wordle", "en"), "100 200 points by place. You passed 2 guests: 3rd of 7 overall.", "a second game says the sum, the same source, who fell behind and the place it earned");
eq(lineOf({ "size-up": 10, "geo-wordle": 90 }, "geo-wordle", "en"), "14 114 points by place. You passed Kofi and one more.", "a climb names who was passed, and no place while the place says nothing yet");
eq(lineOf({ "size-up": 10, "geo-wordle": 90 }, "geo-wordle", "de"), "14 114 Punkte nach Platz. Du hast Kofi und noch jemanden überholt.", "in German");
eq(lineOf({ "size-up": 10, "geo-wordle": 0 }, "geo-wordle", "en"), "- 14 points for the day, none from this game. One game left to climb.", "a game that brought nothing says so");
eq(lineOf({ "geo-wordle": 0 }, "geo-wordle", "de"), "- 0 Punkte aus diesem Spiel. Noch zwei Spiele zum Aufholen.", "also as the first one of the day");
eq(lineOf({ "size-up": 10, "geo-wordle": 10, "country-draft": 10 }, "country-draft", "en"), "28 42 points by place. Still 7th of 7 overall.", "with all games played the place is told, whatever it is");
eq([placeTells({ points: 9, rank: 17, of: 17, games: ["a"] }), placeTells({ points: 9, rank: 2, of: 17, games: ["a"] }), placeTells({ points: 9, rank: 17, of: 17, games: ["a", "b", "c"] }), placeTells({ points: 0, rank: null, of: 3, games: [] })], [false, true, true, false], "the place across all nine is told from the third game on, or when it is a good one");
eq([placeTells({ points: 0, rank: 1, of: 1, games: ["a"] }), placeTells({ points: 0, rank: 4, of: 4, games: ["a", "b", "c"] })], [false, false], "without a point there is no place to tell: nobody is 1st of 1 with nothing");

// The line has two lines on a phone: with the figures it stays under ninety letters, whoever was passed.
const longNames = (own: Record<string, number>): DayRun[] => [...["Maximilian-Alexander", "Saint Vincent Fan 99", "Wilhelmina Karolina", "Kofi", "Mara", "Ines"].flatMap((name, index) => ORDER.map(slug => run(`o${index}`, slug, 50 + index, name))), ...Array.from({ length: 110 }, (_, index) => run(`g${index}`, "size-up", 1)), ...Object.entries(own).map(([slug, sort]) => run("me", slug, sort))];
const lastOf = (own: Record<string, number>): string => Object.keys(own)[Object.keys(own).length - 1];
const FIRST: Record<string, number>[] = [{ "size-up": 10 }, { "size-up": 53 }, { "size-up": 90 }, { "geo-wordle": 0 }];
const LATER: Record<string, number>[] = [{ "size-up": 53, "geo-wordle": 5 }, { "size-up": 10, "geo-wordle": 90 }, { "size-up": 53, "geo-wordle": 53, "country-draft": 53 }, { "size-up": 10, "geo-wordle": 10, "country-draft": 10 }];
const LONG: Record<string, number>[] = [{ "size-up": 53, "geo-wordle": 53 }, { "size-up": 53, "geo-wordle": 53, "country-draft": 53 }, { "size-up": 10, "geo-wordle": 60 }, { "size-up": 49, "geo-wordle": 60, "country-draft": 60 }];
for (const locale of ["en", "de"] as const) {
  const lines = [
    ...[...FIRST, ...LATER].map(own => dayRise(dayView(buildDayTable(many(own), ORDER, "2026-12-23", "me"), ORDER, lastOf(own)), locale)),
    ...LONG.map(own => dayRise(dayView(buildDayTable(longNames(own), ORDER, "2026-12-23", "me"), ORDER, lastOf(own)), locale)),
    dayRise(dayView(buildDayTable([run("me", "size-up", 5)], ORDER, "2026-12-23", "me"), ORDER, "size-up"), locale),
  ];
  for (const rise of lines) {
    const whole = rise ? `${rise.before === null ? "" : `${rise.before} → `}${rise.after} ${rise.text}` : "";
    eq(whole.length > 20 && whole.length <= 90 ? "fits" : whole, "fits", `${locale}: the line about the day fits two lines of a phone`);
    eq(rise ? /[—!]|\.\.|  /.test(rise.text) : true, false, `${locale}: no dash, no exclamation mark, no double stop in "${rise?.text}"`);
    if (process.argv.includes("--print")) console.log(`  ${locale} ${whole}`);
  }
}

/*
 * The board beside a running game shows the places everybody would have if the game ended here: yours, and those of
 * the people you have passed, who are one further down. So it is held against the board of the finished game.
 */
const rand = mulberry32(20261224);
let wrongPlaces = "";
for (let turn = 0; turn < 1500 && !wrongPlaces; turn++) {
  const crowded = turn % 10 === 0, others = crowded ? WHOLE_BOARD + 1 + Math.floor(rand() * 200) : Math.floor(rand() * 30), top = 2 + Math.floor(rand() * 40);
  const runs = Array.from({ length: others }, (_, index) => run(`o${index}`, "size-up", Math.floor(rand() * (top + 1)), `N${index}`));
  const score = 1 + Math.floor(rand() * top);
  const running = rowsOf(boardView(buildDayTable(runs, ORDER, "2026-12-23", "me"), "size-up"), { value: String(score), sort: score });
  const over = buildDayTable([...runs, run("me", "size-up", score)], ORDER, "2026-12-23", "me").boards["size-up"];
  const placeOf = new Map(over.map(row => [row.you ? "me" : row.name, row.rank]));
  let stands = 0;
  for (const row of running) {
    if (row.kind === "missed") { wrongPlaces = "a missed line in Size Up"; break; }
    stands += 1 + (row.kind === "you" ? row.gap : row.row.gap ?? 0);
    const rank = row.kind === "you" ? row.rank : row.row.rank, wanted = placeOf.get(row.kind === "you" ? "me" : row.row.name);
    if (rank !== wanted) { wrongPlaces = `${row.kind === "you" ? "you" : row.row.name} with ${row.kind === "you" ? score : row.row.sort}: ${rank}, the finished board says ${wanted} (${others} others)`; break; }
    // Your row stands where its place says: with nobody level, exactly there.
    if (row.kind === "you" && rank !== null && stands !== rank) { wrongPlaces = `you are ${rank}th and stand in line ${stands} (${others} others)`; break; }
  }
  if (!running.some(row => row.kind === "you")) wrongPlaces ||= "no row for the running game";
}
eq(wrongPlaces, "", "a running game shows the places the finished board will have, on 1,500 boards of up to 320 players");
eq(rowsOf(boardView(buildDayTable([run("ada", "size-up", 9, "Ada"), run("ben", "size-up", 8, "Ben")], ORDER, "2026-12-23", null), "size-up"), { value: "9", sort: 9 }).map(row => row.kind === "you" ? `you ${row.rank}` : row.kind === "score" ? `${row.row.name} ${row.row.rank}` : ""),
  ["you 1", "Ada 1", "Ben 3"], "level with the first, the next one is third");
eq(rowsOf(boardView(table, "size-up"), { value: "", sort: null }).map(row => row.kind === "you" ? [row.rank, row.value] : null), [[null, null]], "before the first round the row holds a dash");

/* A figure is spelled one way everywhere, also the first one of a stored `1200 of 1,200`. */
for (const [locale, value, whole] of [["en", "1,200", "1,200 of 1,200"], ["de", "1.200", "1.200 von 1.200"]] as const)
  eq([boardResult("pinpoint", "1200 of 1,200", locale), stripScore("pinpoint", "1200 of 1,200", locale).value, fullResult("pinpoint", "1200 of 1,200", locale), scoreText("1200 of 1,200", locale)], [value, value, whole, whole], `${locale}: a score of four digits has its separator on the board, in the strip and in the result`);

console.log(`check-day-table: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
