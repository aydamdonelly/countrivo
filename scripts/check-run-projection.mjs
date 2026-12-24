import assert from 'node:assert/strict';
import Module, { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';

/*
 * The run a result page gets (mapAnonymousRun in src/server/anonymous-runs.ts) and the table of the day it
 * carries (src/server/day-table.ts), on stand-ins for the database. No request leaves this process.
 *
 * Until December 2026 this file held the "rank preview" and the row window of the old result panel. Both went
 * with the panel. What they promised is held here on what a page reads now:
 *   - the place of a finished daily comes from today's table, equal results share it, your own row counts once
 *   - the board of the game is asked only for a run the table does not hold, and never twice past a budget
 *   - a hidden name gets no place it could tease, a failed read invents none
 *   - names a viewer has hidden stay hidden on the table; an unreadable block list shows no name at all
 *   - a saved result never waits longer than one budget for anything optional, and no read starts after it
 *   - lean, practice and open projections ask nothing
 * Run: node --import tsx scripts/check-run-projection.mjs
 */
const require = createRequire(import.meta.url), load = Module._load;
Module._load = function (name, parent, main) { return name === 'server-only' ? {} : load.call(this, name, parent, main); };
function stub(name, exports) { const id = require.resolve(name); require.cache[id] = { id, filename: id, loaded: true, exports }; }

let board = { entries: [], count: 0, average: 0, countries: [] }, boardUnavailable = false, missingRpc = false;
let dayRows = [], dayError = false, dayErrorAfterMs = 0;
let blockedCookie = false, blockError = false, editionUnavailable = false;
let crowdReads = 0, crowdResult, crowdBackJustLate = false;
const reads = { board: 0, legacy: 0, day: 0, blocks: 0 };
const boardQueries = [], dayQueries = [];
const gates = { board: null, day: null, edition: null, block: null, challenge: null, crowd: null };
const pause = () => new Promise(resolve => setImmediate(resolve));
function gate() { let release; const promise = new Promise(resolve => { release = resolve; }); return { promise, release }; }

stub('next/cache', { unstable_cache: callback => callback, updateTag: () => {} });
stub('next/headers', { cookies: async () => ({ get: key => key === 'cv_blocks' && blockedCookie ? { value: 'test-flag' } : undefined }) });
stub('../src/server/anonymous-identity.ts', { readDeviceId: async () => 'own-device', verifyValue: () => 'enabled', gameDatabase: () => ({
  from(table) {
    assert.equal(table, 'countrivo_runs', 'the only table read is the runs of the day');
    const filters = {}; dayQueries.push(filters);
    const query = { select(fields) { assert.ok(!/\*|seed|action_log|result_json|session_id/.test(fields), 'the table of the day reads no answer and no session'); return query; },
      eq(key, value) { filters[key] = value; return query; }, not(key) { filters[`${key}!`] = true; return query; }, in(key, values) { filters[key] = values; return query; },
      order() { return query; }, range(from) { filters.from = from; return query; }, abortSignal() { return query; },
      async returns() {
        reads.day++;
        if (gates.day) await gates.day.promise;
        if (dayErrorAfterMs) await new Promise(resolve => setTimeout(resolve, dayErrorAfterMs));
        if (dayError) return { data: null, error: { message: 'offline day' } };
        return { data: filters.from ? [] : dayRows.filter(entry => entry.date_key === filters.date_key && entry.edition === filters.edition), error: null };
      } };
    return query;
  },
  rpc(name, args) {
    assert.equal(name, 'countrivo_blocked_names'); reads.blocks++;
    const error = blockError ? { message: 'offline blocks' } : null;
    return { abortSignal() { return this; }, async returns() { if (gates.block) await gates.block.promise; return { data: [{ run_id: 1 }], error }; }, args };
  },
}) });
stub('@supabase/supabase-js', { createClient: () => ({ rpc(name, args) {
  assert.equal(name, 'countrivo_ranked_board'); reads.board++; boardQueries.push(args);
  const data = boardUnavailable || missingRpc ? null : board, error = missingRpc ? { code: 'PGRST202' } : boardUnavailable ? { code: 'offline' } : null;
  return { abortSignal() { return this; }, async returns() { if (gates.board) await gates.board.promise; return { data, error }; } };
}, from(table) {
  assert.equal(table, 'countrivo_leaderboard'); reads.legacy++; const snapshot = board;
  return { select() { return this; }, eq() { return this; }, order() { return this; }, limit() { return this; }, abortSignal() { return this; },
    async returns() { return { data: snapshot.entries, count: snapshot.count, error: null }; } };
} }) });
stub('../src/server/challenges.ts', { challengeUrlForRun: async () => { if (gates.challenge) await gates.challenge.promise; return 'https://countrivo.com/challenge/check'; } });
stub('../src/server/crowd-standing.ts', { crowdStandingForRun: async () => { crowdReads++; const asked = performance.now(); if (gates.crowd) await gates.crowd.promise;
  // Comes back a moment after the 600 ms of the result, and holds the loop so the budget's own timer has not had its turn yet.
  if (crowdBackJustLate) await new Promise(resolve => setTimeout(() => { while (performance.now() < asked + 615) { /* busy */ } resolve(); }, 580));
  return crowdResult; }, warmCrowdStanding: () => {} });
stub('../src/server/edition.ts', { getEdition: async (day = today) => { if (gates.edition) await gates.edition.promise; if (editionUnavailable) throw new Error('offline edition'); return day === today ? 'test-edition' : 'dealt-again'; } });
stub('../src/server/board-snapshots.ts', { getArchivedBoard: async () => null });
stub('../src/server/weekly.ts', { weekNote: async () => undefined });
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co'; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'isolated-test';
const { getTodayDateKey } = require('../src/lib/daily-seed.ts');
const { mapAnonymousRun, anonymousBoard } = require('../src/server/anonymous-runs.ts');
const { blockedLeaderboardRuns } = require('../src/server/leaderboard-cache.ts');
const { todayView } = require('../src/server/day-table.ts');

const today = getTodayDateKey();
const yesterday = (() => { const date = new Date(`${today}T12:00:00Z`); date.setUTCDate(date.getUTCDate() - 1); return date.toISOString().slice(0, 10); })();
const SLUG = 'country-draft';
const row = { id: 9999, device_id: 'own-device', game_slug: SLUG, mode: 'daily', date_key: today, edition: 'test-edition', status: 'complete', score_raw: 100, score_max: 195, score_sort_value: 100,
  score_display: '100 of 195', result_json: {}, display_name: 'guest-0a1b2c3d', completed_at: new Date().toISOString(), started_at: new Date().toISOString(), archived: false, moderation_hidden: false, place_country_code: null };
/** A finished daily as the table of the day reads it. */
function played(id, score, name = `Player ${id}`, device = `device-${id}`) {
  return { id, device_id: device, game_slug: SLUG, score_sort_value: score, score_display: `${score} of 195`, display_name: name, place_country_code: null, completed_at: row.completed_at, date_key: today, edition: 'test-edition' };
}
const mine = (score = row.score_sort_value, name = row.display_name) => played(row.id, score, name, 'own-device');
/** The same run as the board of the game lists it. */
function entry(id, score, rank = 1) { return { id, score_raw: score, score_max: 195, score_sort_value: score, score_display: `${score} of 195`, display_name: `Player ${id}`, rank_daily: rank, percentile: 0, completed_at: row.completed_at, place_country_code: null }; }
function setBoard(entries, count = entries.length) { board = { entries, count, average: 0, countries: [] }; }
const snapshot = () => ({ ...reads });
const since = before => Object.fromEntries(Object.keys(reads).map(key => [key, reads[key] - before[key]]));
const ownRow = run => run.day?.board?.rows.find(entry => entry.you);
let checks = 0;
const ok = (value, label) => { assert.ok(value, label); checks++; };
const same = (actual, expected, label) => { assert.deepEqual(actual, expected, label); checks++; };

// ── 1. The place of a finished daily of today comes from the table of the day ──────────────────────────
dayRows = [played(1, 120), played(2, 120), played(3, 90), played(4, 40), mine()];
let before = snapshot();
let run = await mapAnonymousRun(row);
same([run.rankDaily, run.dailyNameCount], [3, 5], 'two better results put you third of five');
same(since(before), { board: 0, legacy: 0, day: 1, blocks: 0 }, 'the table of the day is one read, and the board of the game is not asked at all');
same([ownRow(run)?.rank, run.day?.board?.players, run.day?.available], [3, 5, true], 'the table travels with the result, your own row in it');
ok(!('leaderboard' in run) && !('rankPreview' in run) && !('percentile' in run), 'nothing travels that no page reads: no row window, no preview, no percentile');
same(run.challengeUrl, 'https://countrivo.com/challenge/check', 'the challenge link of the run comes along');
same([run.scoreRaw, run.scoreMax, run.scoreDisplay, run.scoreSortValue, run.dailyDate, run.mode], [100, 195, '100 of 195', 100, today, 'daily'], 'the stored result is passed on as stored');
dayRows = [played(1, 120), played(2, 120), played(3, 90), played(4, 40), mine(120)];
same((await mapAnonymousRun({ ...row, score_sort_value: 120 })).rankDaily, 1, 'equal results share the first place');
dayRows = [played(1, 120), played(2, 120), played(3, 90), played(4, 40), mine(30)];
same((await mapAnonymousRun({ ...row, score_sort_value: 30 })).rankDaily, 5, 'the lowest result is last of five');
dayRows = [played(1, 120), played(2, 120), played(3, 90), played(4, 40), mine()];
run = await mapAnonymousRun(row);
same(run.day.board.rows.filter(entry => entry.you).length, 1, 'your own row is on the board once');
ok(!JSON.stringify(run.day).includes('own-device') && !JSON.stringify(run.day).includes('device-1'), 'no device id is in the table a browser gets');

// ── 2. A run the table does not hold asks the board of its game, once ─────────────────────────────────
// A name under review is on no public table: it gets no place to tease, only the size of the board.
dayRows = [played(1, 120), played(2, 120), played(3, 90), played(4, 40)];
setBoard([entry(1, 120, 1), entry(2, 120, 1), entry(3, 90, 3), entry(4, 40, 4)]);
before = snapshot();
run = await mapAnonymousRun({ ...row, moderation_hidden: true });
same([run.rankDaily, run.dailyNameCount, run.moderationHidden], [null, 4, true], 'a hidden name has no place, and the board is not said to hold it');
same(since(before), { board: 1, legacy: 0, day: 1, blocks: 0 }, 'the board is asked once, and not again with the hidden run in it');
ok(run.day?.available && !ownRow(run), 'the table of today comes along without a row for the hidden name');

// The table could not be read: the board answers, and no table is made up.
dayError = true; setBoard([entry(1, 120, 1), entry(row.id, 100, 2), entry(3, 90, 3)]);
const realError = console.error; const errors = []; console.error = (...args) => { errors.push(args.map(String).join(' ')); };
before = snapshot();
run = await mapAnonymousRun(row);
console.error = realError;
same([run.rankDaily, run.dailyNameCount, 'day' in run], [2, 3, false], 'an unreadable table leaves the place to the board and sends no empty table');
same(since(before).board, 1, 'one board read stands in for the table');
dayError = false;

// Neither could be read: the result is still the result, without a place.
dayError = true; boardUnavailable = true;
console.error = () => {};
run = await mapAnonymousRun(row);
console.error = realError;
same([run.rankDaily, run.dailyNameCount, run.scoreRaw, 'day' in run], [null, undefined, 100, false], 'no table and no board: the saved result goes out without an invented place');
dayError = false; boardUnavailable = false;

// An earlier day has no table of today: its place is asked of that day's board.
setBoard([entry(1, 120, 1), entry(row.id, 100, 2)]);
before = snapshot();
run = await mapAnonymousRun({ ...row, date_key: yesterday, edition: 'old-edition' });
same([run.rankDaily, run.dailyNameCount, 'day' in run], [2, 2, false], 'a run of yesterday has its place and no table of today');
same(since(before), { board: 1, legacy: 0, day: 0, blocks: 0 }, 'it reads that board once and no table');
same([boardQueries.at(-1).p_day, boardQueries.at(-1).p_edition, boardQueries.at(-1).p_slug], [yesterday, 'old-edition', SLUG], 'the board asked is the board of the run, not of today');

// The page of one run shows its place and nothing of the table.
before = snapshot();
run = await mapAnonymousRun(row, { includeCrowd: false, includeDay: false });
same([run.rankDaily, 'day' in run, since(before).day, since(before).board], [2, false, 0, 1], 'without the day: one board read, no table');

// A name below the rows the board serves is read once more with the run in it.
const all = Array.from({ length: 1000 }, (_, index) => entry(index + 1, 1000 - index, index + 1));
setBoard(all.slice(0, 500), 1000);
before = snapshot();
run = await mapAnonymousRun({ ...row, date_key: yesterday, display_name: 'Owner' });
same(since(before).board, 2, 'a published run outside the first 500 costs a second read');
same([boardQueries.at(-2).p_run_id, boardQueries.at(-1).p_run_id], [null, row.id], 'and that second read names the run');
same(run.rankDaily, null, 'a board that still does not hold the run gives no place');

// ── 3. Projections that show no place ask nothing ─────────────────────────────────────────────────────
dayRows = [played(1, 120), played(2, 120), played(3, 90), played(4, 40), mine()];
before = snapshot(); crowdReads = 0; crowdResult = { total: 100 };
run = await mapAnonymousRun(row, { includeLeaderboard: false, includeChallenge: false });
same([since(before), run.rankDaily, 'day' in run, 'crowd' in run, run.challengeUrl], [{ board: 0, legacy: 0, day: 0, blocks: 0 }, null, false, false, undefined], 'the lean projection (home, leaderboard page, You) reads nothing');
before = snapshot();
run = await mapAnonymousRun({ ...row, mode: 'practice' });
same([since(before), run.rankDaily, run.dailyDate, 'day' in run, 'crowd' in run], [{ board: 0, legacy: 0, day: 0, blocks: 0 }, null, null, false, false], 'a practice result has no place among today\'s players and asks no board');
before = snapshot();
run = await mapAnonymousRun({ ...row, mode: 'practice', date_key: '2020-01-01', edition: 'old-edition', archived: true });
same([since(before), run.rankDaily], [{ board: 0, legacy: 0, day: 0, blocks: 0 }, null], 'an archive board is practice: no place, no read');
before = snapshot();
run = await mapAnonymousRun({ ...row, status: 'open' });
same([since(before), run.rankDaily, 'day' in run], [{ board: 0, legacy: 0, day: 0, blocks: 0 }, null, false], 'an open run has no place and no table');
same(crowdReads, 0, 'and none of them asks for the crowd');
editionUnavailable = true;
same((await mapAnonymousRun({ ...row, mode: 'practice' })).scoreRaw, row.score_raw, 'a practice score never depends on the edition being readable');
console.error = () => {};
run = await mapAnonymousRun(row);
console.error = realError;
same([run.scoreRaw, 'day' in run], [100, false], 'a daily result goes out when the edition of the day cannot be read: the table is left out');
editionUnavailable = false;

// ── 4. Crowd standing: attached to finished daily results only, never a reason to wait ─────────────────
const crowdFixture = { total: 1430, percent: 63, top: false, bars: [7, 16, 34, 55, 78, 78, 100, 72, 64, 49, 24, 6], you: 7, low: 'Under 80', high: '180 or more' };
const crowdLog = [], realWarn = console.warn; console.warn = (...args) => { crowdLog.push(args.map(String).join(' ')); };
crowdResult = crowdFixture; crowdReads = 0;
same((await mapAnonymousRun(row)).crowd, crowdFixture, 'a finished daily result carries its crowd standing');
same(crowdReads, 1, 'read once');
same((await mapAnonymousRun(row, { includeCrowd: false })).crowd, undefined, 'a caller can leave the crowd standing out');
same(crowdReads, 1, 'and then it is not read');
dayRows = [played(1, 120), played(2, 120), played(3, 90), played(4, 40)];
same((await mapAnonymousRun({ ...row, moderation_hidden: true })).crowd, crowdFixture, 'a name under review keeps the standing of its score');
dayRows = [played(1, 120), played(2, 120), played(3, 90), played(4, 40), mine()];
crowdResult = undefined;
ok(!('crowd' in await mapAnonymousRun(row)), 'no standing leaves no key behind');
same(crowdLog.length, 0, 'a standing that arrives, one that is left out on purpose and one with nothing to show log nothing');
crowdResult = crowdFixture; gates.crowd = gate();
const crowdStarted = performance.now();
const withoutCrowd = await mapAnonymousRun(row);
const crowdElapsed = performance.now() - crowdStarted;
ok(crowdElapsed >= 550 && crowdElapsed < 880, `a held crowd read is given up after its own 600ms, got ${crowdElapsed}ms`);
same([withoutCrowd.crowd, withoutCrowd.rankDaily, withoutCrowd.day?.available], [undefined, 3, true], 'the result goes out without the standing, with the place and the table that did arrive');
ok(crowdLog.length === 1 && crowdLog[0].includes(SLUG) && crowdLog[0].includes('outlasted') && crowdLog[0].includes('600 ms'), `the result that went out without its standing left one line with the game and the budget, got ${JSON.stringify(crowdLog)}`);
ok(!/own-device|Player \d|guest-/.test(crowdLog[0]), 'the line carries no device and no name');
gates.crowd.release(); await pause(); gates.crowd = null;
same(crowdLog.length, 1, 'the read that comes back after the budget adds nothing');
// A read that is back a moment after the budget, before the budget's timer has run, is dropped all the same and must say so.
crowdBackJustLate = true; crowdLog.length = 0;
const justLateStarted = performance.now();
const justLate = await mapAnonymousRun(row);
const justLateElapsed = performance.now() - justLateStarted;
crowdBackJustLate = false; crowdResult = undefined;
ok(justLateElapsed >= 595 && justLateElapsed < 880, `the read came back just after its 600ms, got ${justLateElapsed}ms`);
same(justLate.crowd, undefined, 'a standing that is back after the budget is not shown');
ok(crowdLog.length === 1 && crowdLog[0].includes(SLUG) && crowdLog[0].includes('outlasted'), `a standing dropped at the boundary leaves its line too, got ${JSON.stringify(crowdLog)}`);
await pause(); same(crowdLog.length, 1, 'and only that one');
console.warn = realWarn;

// ── 5. One budget of 900 ms for everything optional; nothing starts after it ───────────────────────────
const deadlineResults = [];
async function bounded(label, input = row, options = {}) {
  const started = performance.now();
  const result = await mapAnonymousRun(input, options);
  const elapsed = performance.now() - started;
  ok(elapsed >= 850 && elapsed < 1500, `${label} uses one 900ms budget, got ${elapsed}ms`);
  same(result.scoreRaw, input.score_raw, `${label} preserves a committed score`);
  ok(result.resultJson === input.result_json, `${label} preserves the saved result`);
  same([result.rankDaily, result.dailyNameCount, 'day' in result], [null, undefined, false], `${label} sends no place, no count and no table it did not get`);
  deadlineResults.push({ label, elapsedMs: Math.round(elapsed) });
  return result;
}
setBoard([entry(1, 120, 1), entry(row.id, 100, 2)]);
gates.day = gate(); before = snapshot();
await bounded('held table of the day');
same(since(before).board, 0, 'a table that used the whole budget leaves none: no board read is started');
gates.day.release(); await pause(); gates.day = null;
same(since(before).board, 0, 'and the late table starts none either');

// The table fails early: the board gets what is left of the same budget, not a new one.
dayError = true; dayErrorAfterMs = 300; gates.board = gate(); before = snapshot();
console.error = () => {};
await bounded('failed table, then a held board');
console.error = realError;
same(since(before).board, 1, 'the board was asked once in the time that was left');
gates.board.release(); await pause(); gates.board = null; dayError = false; dayErrorAfterMs = 0;

gates.board = gate(); before = snapshot();
await bounded('held board of an earlier day', { ...row, date_key: yesterday, display_name: 'Owner' });
gates.board.release(); await pause(); gates.board = null;
same(since(before).board, 1, 'a late board cannot start the second read for the own row');

missingRpc = true; gates.board = gate(); before = snapshot();
await bounded('held missing board function', { ...row, date_key: yesterday });
gates.board.release(); await pause(); gates.board = null; missingRpc = false;
same(since(before).legacy, 0, 'an expired budget never starts the fallback read of the old view');

gates.edition = gate(); before = snapshot();
await bounded('held edition of the day');
gates.edition.release(); await pause(); gates.edition = null;
same(since(before).board, 0, 'an expired edition lookup starts no board read');

blockedCookie = true; gates.block = gate();
await bounded('held block list of the viewer');
gates.block.release(); await pause(); gates.block = null; blockedCookie = false;

gates.challenge = gate();
const started = performance.now();
run = await mapAnonymousRun(row);
ok(performance.now() - started >= 850 && performance.now() - started < 1500, 'a held challenge link uses one budget');
same([run.challengeUrl, run.rankDaily], [undefined, 3], 'the result goes out without the link, with its place');
gates.challenge.release(); await pause(); gates.challenge = null;

// Independent reads run side by side.
gates.day = gate(); gates.crowd = gate(); crowdResult = crowdFixture;
const parallelStart = performance.now();
const parallel = mapAnonymousRun(row);
const releaseParallel = setTimeout(() => { gates.day.release(); gates.crowd.release(); }, 300);
const parallelResult = await parallel; clearTimeout(releaseParallel);
ok(performance.now() - parallelStart < 600, 'the table and the crowd numbers are read at the same time');
same([parallelResult.rankDaily, parallelResult.crowd], [3, crowdFixture], 'and both arrive');
gates.day = gates.crowd = null; crowdResult = undefined;

// ── 6. Names a viewer has hidden stay hidden on the table of the day ───────────────────────────────────
blockedCookie = true;
before = snapshot();
run = await mapAnonymousRun(row);
const names = run.day.board.rows.map(entry => entry.name);
same(names, [null, 'Player 2', null, 'Player 3', 'Player 4'], 'the hidden player (run 1) is listed without a name, the guest row has none, every other name stands');
same([run.day.board.players, run.rankDaily, run.day.board.rows[0].rank], [5, 3, 1], 'a hidden name still counts: places and the number of players do not move');
ok(since(before).blocks >= 1, 'the block list of this viewer was read');
ok(!JSON.stringify(run.day).includes('Player 1'), 'the hidden name is nowhere in the table a browser gets');
blockError = true;
run = await mapAnonymousRun(row);
same(run.day.board.rows.map(entry => entry.name), [null, null, null, null, null], 'a block list that cannot be read shows no name rather than one the viewer has hidden');
same([run.rankDaily, run.day.board.players], [3, 5], 'and the places stay');
await assert.rejects(() => blockedLeaderboardRuns(SLUG, `${today}-x`, 'test-edition'), /blocked-player settings/, 'the leaderboard page is told that the block list failed'); checks++;
blockError = false; blockedCookie = false;
before = snapshot();
await mapAnonymousRun(row);
same(since(before).blocks, 0, 'a viewer who never hid anybody costs no block read');

// ── 7. The full board of a game keeps the fallback for a database without the board function ──────────
setBoard([entry(1, 120, 1), entry(2, 90, 2)]);
missingRpc = true; before = snapshot();
same((await anonymousBoard(SLUG, yesterday, { edition: 'older-edition' })).available, true, 'the leaderboard page falls back to the view when the function is missing');
same(since(before).legacy, 1, 'with one read of the view');
missingRpc = false;

console.log('Optional context deadline regressions:', JSON.stringify(deadlineResults));
mkdirSync('.check-render/result-context', { recursive: true });
writeFileSync('.check-render/result-context/report.json', JSON.stringify({
  checkedAt: new Date().toISOString(), method: 'Controlled held-read regression; no production latency claim or network/database writes',
  budgetMs: 900, results: deadlineResults, independentReadsParallel: true, noQueriesStartedAfterDeadline: true,
  scorePreserved: true, timedOutNamesAndRanksOmitted: true,
}, null, 2) + '\n');

// ── A day that was dealt twice ────────────────────────────────────────────────────────────────────────
// The owner can reset a day: the boards are dealt again under a new edition. The next morning, while hardly anybody
// has played, yesterday's board stands beside the game. It is the board of the second deal, not of the first.
dayRows = [mine(), ...[1, 2].map(id => ({ ...played(id, 150), date_key: yesterday })), ...[3, 4, 5].map(id => ({ ...played(id, 90 + id), date_key: yesterday, edition: 'dealt-again' }))];
const morning = await todayView(SLUG);
same([morning.board.players, morning.yesterday?.players, morning.yesterday?.rows.map(entry => entry.name)], [1, 3, ['Player 5', 'Player 4', 'Player 3']], 'yesterday is read under the edition of yesterday');

// ── 8. The name this browser remembers ────────────────────────────────────────────────────────────────
const store = new Map(); globalThis.window = {}; globalThis.localStorage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
const { rememberedLeaderboardName, rememberLeaderboardName } = require('../src/lib/leaderboard-name.ts');
same(rememberedLeaderboardName(), '', 'nothing remembered at first'); rememberLeaderboardName('  Last   Name '); same(rememberedLeaderboardName(), 'Last Name', 'a name is remembered trimmed');
same(store.get('countrivo_leaderboard_name'), '"Last Name"', 'preference uses the prefix erased by Forget this device');
for (const value of [null, {}, ['Someone'], '<script>', 'x', 'x'.repeat(21)]) { store.set('countrivo_leaderboard_name', JSON.stringify(value)); same(rememberedLeaderboardName(), '', `a stored ${JSON.stringify(value)} is no name`); }
Module._load = load;
console.log(`check-run-projection: ${checks} checks passed; the place from the table of the day, the board only as a stand-in, hidden names, one budget, crowd standing, lean reads and safe remembered names. No database call.`);
