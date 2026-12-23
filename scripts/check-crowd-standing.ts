/*
 * Crowd standing regression: the pure parts. Formats against the engines, buckets, the
 * percentage, paging, the copy and the markup of the block. No database, no network, no
 * server: every population below is a fixture built from aggregate counts.
 *
 * Run: npx tsx scripts/check-crowd-standing.ts
 */
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CROWD_FORMATS, CROWD_MAX_PAGES, CROWD_MIN_RUNS, CROWD_PAGE_SIZE, collectCrowd, crowdBucket, crowdFormatFor, crowdStanding, tallyCrowd,
  type CrowdCounts, type CrowdFormat, type CrowdPage, type CrowdRun } from "../src/server/crowd-math";
import { CROWD_SENTENCE_FROM, CrowdStandingBlock, crowdChartLabel, crowdSentence, keepCrowdStanding } from "../src/ui/crowd-standing";
import { getDailyGames } from "../src/lib/data/games";
import { MAX_SCORE as DRAFT_MAX } from "../src/lib/game-logic/country-draft/tables";
import { MAX_GUESSES } from "../src/lib/game-logic/geo-wordle/engine";
import { DAILY_MAX } from "../src/lib/game-logic/higher-or-lower/engine";
import { PINPOINT_MAX } from "../src/lib/game-logic/pinpoint/engine";
import { MAX_SCORE as STAT_MAX } from "../src/lib/game-logic/stat-guesser/engine";
import { MAX_SCORE as SIZE_MAX } from "../src/lib/game-logic/size-up/rules";
import { MAX_SCORE as MIXER_MAX } from "../src/lib/game-logic/flag-mixer/rules";
import { BLIND_PICK_MAX_OVER, SOVEREIGN_STATES } from "../src/lib/game-logic/blind-pick/scoring";
import { BOARD_SIZE } from "../src/lib/game-logic/blind-pick/generator";
import { SPRINT_LENGTH } from "../src/lib/game-logic/flag-quiz/sprint";
import { QUIZ_MAX } from "../src/games/flag-quiz/legacy-module";
import type { CrowdStanding, ServerGameRun } from "../src/types/server";

let checks = 0;
function check(value: unknown, message: string): void { assert.ok(value, message); checks++; }
function equal<T>(actual: T, expected: T, message: string): void { assert.deepEqual(actual, expected, message); checks++; }
function format(slug: string): CrowdFormat {
  const found = CROWD_FORMATS.get(slug);
  assert.ok(found, `${slug} has a crowd format`);
  return found;
}

async function main(): Promise<void> {
  // 1. Formats follow the engines. A changed maximum or a new daily game fails here, so the
  //    buckets and the population are decided again instead of silently comparing two rule sets.
  equal([...CROWD_FORMATS.keys()].sort(), getDailyGames().map(game => game.slug).sort(), "every daily game has exactly one crowd format");
  equal(format("country-draft").scoreMax, DRAFT_MAX, "Country Draft maximum");
  equal(format("geo-wordle").scoreMax, MAX_GUESSES, "GeoWordle maximum");
  equal(format("higher-or-lower").scoreMax, DAILY_MAX, "Higher or Lower maximum");
  equal(format("pinpoint").scoreMax, PINPOINT_MAX, "Pinpoint maximum");
  equal(format("stat-guesser").scoreMax, STAT_MAX, "Stat Guesser maximum");
  // Blind Pick stores min(BLIND_PICK_MAX_OVER, countries on the board x sovereign states): the board size is part of the format.
  equal(format("blind-pick").scoreMax, Math.min(BLIND_PICK_MAX_OVER, BOARD_SIZE * SOVEREIGN_STATES), "Blind Pick maximum for today's board size");
  equal(format("flag-quiz").scoreMax, SPRINT_LENGTH, "Flag Quiz sprint maximum");
  equal(format("size-up").scoreMax, SIZE_MAX, "Size Up maximum");
  equal(format("flag-mixer").scoreMax, MIXER_MAX, "Flag Mixer maximum");
  check(QUIZ_MAX !== SPRINT_LENGTH, "the ten-flag quiz and the sprint differ in their stored maximum");
  equal(format("geo-wordle").buckets, MAX_GUESSES + 1, "GeoWordle: one bar per outcome, a miss and six wins");
  equal(format("higher-or-lower").start + format("higher-or-lower").buckets - 1, DAILY_MAX, "Higher or Lower: the last bar is the maximum");
  equal(format("pinpoint").start + format("pinpoint").step * (format("pinpoint").buckets - 1), PINPOINT_MAX, "Pinpoint: the last bar is a perfect board");
  // The two estimation games share one cut until real runs say otherwise: the last bar starts at 560 of 600.
  for (const slug of ["size-up", "flag-mixer"]) equal(format(slug).start + format(slug).step * (format(slug).buckets - 1), 560, `${slug}: the last bar starts at 560`);
  for (const [slug, item] of CROWD_FORMATS) {
    check(Number.isInteger(item.buckets) && item.buckets >= 5 && item.buckets <= 14 && item.step > 0, `${slug}: between 5 and 14 bars`);
    check(!/[\u2014\u2013!]|\p{Extended_Pictographic}/u.test(item.low + item.high), `${slug}: captions follow the copy rules`);
  }

  // 2. Buckets: worst on the left, best on the right, everything outside lands in an end bar.
  const bucketCases: [string, [number, number][]][] = [
    ["country-draft", [[0, 0], [62, 0], [79, 0], [80, 1], [142, 7], [179, 10], [180, 11], [195, 11]]],
    ["geo-wordle", [[0, 0], [1, 1], [3, 3], [6, 6]]],
    ["higher-or-lower", [[0, 0], [3, 0], [4, 1], [9, 6], [13, 10]]],
    ["pinpoint", [[0, 0], [299, 0], [300, 1], [1199, 9], [1200, 10]]],
    ["stat-guesser", [[28, 0], [99, 0], [100, 1], [549, 9], [550, 10], [600, 10]]],
    ["blind-pick", [[0, 12], [-49, 12], [-50, 11], [-86, 11], [-599, 1], [-600, 0], [-856, 0], [-1560, 0]]],
    ["flag-quiz", [[0, 0], [2, 0], [3, 1], [9, 7], [14, 12], [15, 13], [60, 13]]],
    ["size-up", [[0, 0], [239, 0], [240, 1], [420, 5], [559, 8], [560, 9], [600, 9]]],
    ["flag-mixer", [[0, 0], [239, 0], [240, 1], [400, 5], [559, 8], [560, 9], [600, 9]]],
  ];
  for (const [slug, cases] of bucketCases) for (const [value, bucket] of cases) equal(crowdBucket(format(slug), value), bucket, `${slug}: ${value} falls into bar ${bucket}`);

  // 3. Which runs have a population.
  const run = (patch: Partial<CrowdRun> = {}): CrowdRun => ({ game_slug: "flag-quiz", mode: "daily", status: "complete", date_key: "2026-12-21", score_max: 60, score_sort_value: 9, ...patch });
  check(crowdFormatFor(run()) === format("flag-quiz"), "a finished sprint run stands among the sprint runs");
  check(crowdFormatFor(run({ score_max: "60", score_sort_value: "9" })) === format("flag-quiz"), "numeric columns may arrive as text");
  check(crowdFormatFor(run({ score_max: 13 })) === null, "a ten-flag quiz run is never compared with sprint runs");
  check(crowdFormatFor(run({ mode: "practice" })) === null, "practice has no crowd standing");
  check(crowdFormatFor(run({ status: "open" })) === null, "an unfinished run has no crowd standing");
  check(crowdFormatFor(run({ score_sort_value: null })) === null && crowdFormatFor(run({ score_max: null })) === null, "a run without a stored result has none");
  check(crowdFormatFor(run({ score_sort_value: "x" })) === null, "a result that is not a number has none");
  check(crowdFormatFor(run({ game_slug: "speed-flags" })) === null && crowdFormatFor(run({ game_slug: "constructor" })) === null, "unknown slugs have none");
  const dated = new Map<string, CrowdFormat>([["flag-quiz", { ...format("flag-quiz"), since: "2026-12-01" }]]);
  check(crowdFormatFor(run({ date_key: "2026-11-30" }), dated) === null && crowdFormatFor(run({ date_key: "2026-12-01" }), dated) !== null, "a dated format starts on its first day");

  // 4. Tally and paging.
  equal(tallyCrowd([3, 1, 3, Number.NaN, 2, 3]), { total: 5, counts: [[1, 1], [2, 1], [3, 3]] }, "tally counts values in ascending order and drops what is not a number");
  async function paged(count: number | null, failPage = -1, rowCap = CROWD_PAGE_SIZE, missing = 0): Promise<{ result: CrowdCounts | null; asked: number[]; together: number }> {
    const asked: number[] = [];
    let open = 0, together = 0;
    const fetchPage = async (page: number): Promise<CrowdPage> => {
      asked.push(page); open++; together = Math.max(together, open);
      await new Promise(resolve => setTimeout(resolve, 5));
      open--;
      if (page === failPage) throw new Error("offline");
      const size = Math.max(0, Math.min(rowCap, (count ?? 0) - missing - page * CROWD_PAGE_SIZE));
      return { values: Array.from({ length: size }, (_, index) => (page * CROWD_PAGE_SIZE + index) % 7), count: page === 0 ? count : null };
    };
    try { return { result: await collectCrowd(fetchPage), asked, together }; } catch { return { result: null, asked, together }; }
  }
  const one = await paged(708);
  check(one.result?.total === 708 && one.asked.join() === "0", "a population under 1,000 runs is one request");
  const exact = await paged(1000);
  check(exact.result?.total === 1000 && exact.asked.join() === "0", "exactly 1,000 runs need no second page");
  const two = await paged(1430);
  check(two.result?.total === 1430 && two.asked.join() === "0,1", "1,430 runs are two requests");
  const five = await paged(4200);
  check(five.result?.total === 4200 && five.asked.length === 5 && five.together === 4, "later pages load together after the first");
  const capped = await paged(50000);
  check(capped.result?.total === CROWD_MAX_PAGES * CROWD_PAGE_SIZE && capped.asked.length === CROWD_MAX_PAGES, "a huge population stops at the page cap");
  check((await paged(0)).result?.total === 0, "an empty population is not an error");
  check((await paged(2500, 2)).result === null, "one failed page fails the whole read");
  check((await paged(null)).result === null && (await paged(Number.NaN)).result === null, "a missing row count fails the read");
  check((await paged(1430, -1, 500)).result === null, "pages cut short by a smaller row cap fail the read instead of skewing the numbers");
  check((await paged(1430, -1, CROWD_PAGE_SIZE, 1)).result?.total === 1429, "one row that went away between the count and the pages is tolerated");

  // 5. The numbers. Fixtures are the real aggregate shapes of 21 December 2026.
  function population(values: readonly number[], runs: readonly number[]): CrowdCounts {
    return { total: runs.reduce((sum, item) => sum + item, 0), counts: values.map((value, index): [number, number] => [value, runs[index]]) };
  }
  function standing(slug: string, crowd: CrowdCounts, value: number): CrowdStanding {
    const result = crowdStanding(format(slug), crowd, value);
    assert.ok(result, `${slug}: ${value} has a standing`);
    return result;
  }
  const geo = population([0, 1, 2, 3, 4, 5, 6], [420, 152, 221, 238, 203, 100, 22]);
  const higher = population([3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], [5, 18, 33, 53, 95, 115, 156, 142, 108, 48, 41]);
  const flags = population([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], [1, 1, 4, 9, 29, 39, 53, 47, 40, 44, 38, 23, 13, 13, 5, 4, 5]);
  const draft = population([75, 85, 95, 105, 115, 125, 135, 145, 155, 165, 175, 185], [17, 40, 84, 135, 192, 191, 246, 178, 158, 120, 58, 11]);
  const blind = population([-625, -575, -525, -475, -425, -375, -325, -275, -225, -175, -125, -75, -25], [30, 17, 16, 42, 36, 58, 75, 77, 86, 103, 73, 52, 43]);
  const pinpoint = population([250, 350, 450, 550, 650, 750, 850, 950, 1050, 1150, 1200], [46, 20, 71, 69, 96, 85, 134, 96, 119, 59, 122]);

  equal(standing("geo-wordle", geo, 3), { total: 1356, percent: 58, top: false, bars: [100, 36, 53, 57, 48, 24, 6], you: 3, low: "Missed", high: "1 guess" }, "GeoWordle in four guesses");
  const miss = standing("geo-wordle", geo, 0);
  check(miss.percent === 0 && !miss.top && miss.you === 0, "a GeoWordle miss: nobody scored lower, and it is not the best either");
  const ace = standing("geo-wordle", geo, 6);
  check(ace.top && ace.percent === 98 && ace.you === 6 && ace.bars[6] === 10, "GeoWordle in one guess shares the best result; its own bar is never a sliver");
  const low = standing("higher-or-lower", higher, 4);
  check(low.percent === 0 && !low.top && low.you === 1, "5 of 814 lower runs is under 1 percent");
  check(standing("higher-or-lower", higher, 5).percent === 2, "23 of 814 lower runs is 2 percent, rounded down");
  check(standing("higher-or-lower", higher, 13).top, "the maximum is the best result even when 41 runs share it");
  equal(standing("flag-quiz", flags, 9).percent, 60, "nine flags beat 223 of 368 sprint runs");
  equal(standing("flag-quiz", flags, 9).you, 7, "nine flags sit in bar 8 of 14");
  const beyond = standing("flag-quiz", flags, 20);
  check(beyond.top && beyond.percent === 99 && beyond.you === 13, "a result above everything cached is the best, and the percentage never reaches 100");
  equal(standing("country-draft", draft, 142).bars, [7, 16, 34, 55, 78, 78, 100, 72, 64, 49, 24, 6], "Country Draft bars follow the bucket counts, with a visible minimum");
  check(standing("country-draft", draft, 142).you === 7 && standing("country-draft", draft, 142).percent === 63, "142 points: bar 8 of 12, better than the 905 runs in lower bars");
  check(standing("blind-pick", blind, -86).you === 11 && standing("blind-pick", blind, -86).percent === 86, "Blind Pick +86: fewer places over is further right");
  check(standing("blind-pick", blind, 0).top && standing("blind-pick", blind, 0).you === 12, "a perfect Blind Pick board is the best result");
  check(standing("pinpoint", pinpoint, 1200).top && standing("pinpoint", pinpoint, 1200).percent === 86, "a perfect Pinpoint board is shared by 122 runs and still the best");
  check(standing("pinpoint", pinpoint, 0).percent === 0 && standing("pinpoint", pinpoint, 0).you === 0, "the lowest Pinpoint result lands in the first bar");
  const tied = population([5, 6], [10, 90]);
  check(standing("higher-or-lower", tied, 6).percent === 10 && standing("higher-or-lower", tied, 6).top, "ties never raise the percentage");
  const hole = population([3, 13], [30, 30]);
  const inHole = standing("higher-or-lower", hole, 8);
  check(inHole.bars[inHole.you] === 10 && inHole.bars[2] === 0 && inHole.percent === 50, "the player's bar shows in an empty bucket; other empty buckets stay empty");
  check(crowdStanding(format("higher-or-lower"), population([3, 13], [24, 25]), 8) === null, `under ${CROWD_MIN_RUNS} runs there is no standing`);
  check(crowdStanding(format("higher-or-lower"), population([3, 13], [25, 25]), 8) !== null, `${CROWD_MIN_RUNS} runs are enough`);
  check(crowdStanding(format("higher-or-lower"), higher, Number.NaN) === null, "a result that is not a number has no standing");
  for (const [slug, crowd, value] of [["geo-wordle", geo, 3], ["country-draft", draft, 142], ["blind-pick", blind, -86], ["flag-quiz", flags, 9], ["pinpoint", pinpoint, 800]] as const) {
    const result = standing(slug, crowd, value);
    check(result.bars.length === format(slug).buckets && Math.max(...result.bars) === 100 && result.bars.every(bar => Number.isInteger(bar) && bar >= 0 && bar <= 100), `${slug}: one whole-number bar per bucket, the tallest at 100`);
    check(result.percent >= 0 && result.percent <= 99 && Number.isInteger(result.percent), `${slug}: the percentage is a whole number from 0 to 99`);
    equal(Object.keys(result).sort(), ["bars", "high", "low", "percent", "top", "total", "you"], `${slug}: only aggregates leave the server`);
  }

  // 6. Copy, exactly as shown.
  const normal: CrowdStanding = { total: 1430, percent: 63, top: false, bars: [7, 16, 34, 55, 78, 78, 100, 72, 64, 49, 24, 6], you: 7, low: "Under 80", high: "180 or more" };
  //    "all" names the population (every day), next to a cell that counts today's board only.
  //    Under a quarter the card compares nothing: a sentence there would only say that most runs were better.
  equal(CROWD_SENTENCE_FROM, 25, "the card compares from a quarter of the runs on");
  equal(crowdSentence(normal), "Better than 63% of all 1,430 runs", "the comparing sentence names its population");
  equal(crowdSentence({ ...normal, percent: 25 }), "Better than 25% of all 1,430 runs", "a quarter is still said");
  equal(crowdSentence({ ...normal, percent: 24 }), null, "under a quarter there is no sentence");
  equal(crowdSentence({ ...normal, percent: 6 }), null, "a low result is not rubbed in");
  equal(crowdSentence({ ...normal, percent: 0 }), null, "under 1 percent there is no sentence");
  equal(crowdSentence({ ...normal, top: true, percent: 99, total: 917 }), "Best score of all 917 runs", "the best result");
  equal(crowdSentence({ ...normal, top: true, percent: 0, total: 50 }), "Best score of all 50 runs", "best wins over a low percentage");
  check([crowdSentence(normal), crowdSentence({ ...normal, top: true })].every(line => !!line && /\bof all [\d,]+ runs$/.test(line)), "every sentence ends on the population: all runs, counted");
  equal(crowdChartLabel(normal), "Bar chart of all runs, from under 80 to 180 or more. Your run is in bar 8 of 12.", "the chart in words");
  equal(crowdChartLabel({ ...miss }), "Bar chart of all runs, from missed to 1 guess. Your run is in bar 1 of 7.", "the chart in words for a miss");

  // 7. Markup of the block.
  const html = (crowd: CrowdStanding): string => renderToStaticMarkup(createElement(CrowdStandingBlock, { crowd }));
  const text = (markup: string): string => markup.replace(/<!--.*?-->/g, "").replace(/<[^>]+>/g, "");
  const shown = html(normal);
  check(text(shown) === "Better than 63% of all 1,430 runsYouUnder 80180 or more", "the block reads: sentence, You, the two captions");
  check((shown.match(/<i /g) ?? []).length === 12 && (shown.match(/<i class="you"/g) ?? []).length === 1, "twelve bars, exactly one of them the player's");
  check(shown.includes('<i class="you" style="height:72%">') && shown.includes('role="img"') && shown.includes(`aria-label="${crowdChartLabel(normal)}"`), "the player's bar carries its height; the chart is one labelled image");
  check((shown.match(/aria-hidden="true"/g) ?? []).length === 3, "the label row, the bars and the captions are hidden from the accessibility tree");
  check(!/<(?:a|button|input|select|textarea)\b|tabindex/i.test(shown), "the block adds nothing focusable");
  check(text(html({ ...normal, percent: 0 })).startsWith("How all 1,430 runs scored"), "under 1 percent the chart keeps a neutral caption");
  check(text(html({ ...normal, percent: 24 })).startsWith("How all 1,430 runs scored") && !text(html({ ...normal, percent: 24 })).includes("24"), "under a quarter the caption is neutral and names no percentage");
  check(text(html({ ...normal, percent: 25 })).startsWith("Better than 25% of all 1,430 runs"), "from a quarter on the block compares");
  check(text(html({ ...normal, top: true, total: 917 })).startsWith("Best score of all 917 runs"), "the best result is named");
  for (const crowd of [normal, { ...normal, percent: 24 }, { ...normal, percent: 0 }, { ...normal, top: true, percent: 3 }]) {
    const said = crowdSentence(crowd);
    check(said === null ? text(html(crowd)).startsWith("How all") : text(html(crowd)).startsWith(said), `the block and the plain sentence agree at ${crowd.top ? "the top" : `${crowd.percent} percent`}`);
  }
  check(!/[\u2014\u2013!]|\p{Extended_Pictographic}/u.test(text(shown) + text(html({ ...normal, percent: 0 })) + text(html({ ...normal, top: true })) + crowdChartLabel(normal)), "no dash, exclamation mark or emoji in the copy");

  // 8. A name change answers with a run that has no standing: the card keeps the one it shows.
  const stored = (patch: Partial<ServerGameRun>): ServerGameRun => ({ id: 41, gameSlug: "country-draft", mode: "daily", dailyDate: "2026-12-21", scoreRaw: 142, scoreMax: 195,
    scoreDisplay: "142", scoreSortValue: 142, scoreNormalized: 0.73, rankDaily: null, percentile: null, isPersonalBest: false, resultJson: {}, completedAt: "2026-12-21T10:00:00.000Z", ...patch });
  const shownRun = stored({ crowd: normal }), renamed = stored({ displayName: "Ada", rankDaily: 3 });
  const kept = keepCrowdStanding(shownRun, renamed);
  check(kept.crowd === normal && kept.displayName === "Ada" && kept.rankDaily === 3 && kept !== renamed && renamed.crowd === undefined, "a renamed run keeps the standing the card shows, and nothing else of the old run");
  const fresher: CrowdStanding = { ...normal, total: 1431 };
  check(keepCrowdStanding(shownRun, stored({ crowd: fresher })).crowd === fresher, "a run that brings its own standing keeps its own");
  check(keepCrowdStanding(shownRun, stored({ id: 42 })).crowd === undefined, "another run never inherits a standing");
  check(keepCrowdStanding(null, renamed) === renamed && keepCrowdStanding(stored({}), renamed) === renamed && keepCrowdStanding(undefined, renamed) === renamed, "nothing to keep leaves the run as it came");
}

main().then(() => {
  console.log(`${checks} crowd standing checks passed: formats follow the engines, buckets, population rules, paging, the numbers, the copy and the markup. No database or network.`);
}, (error: unknown) => {
  console.error(error);
  process.exit(1);
});
