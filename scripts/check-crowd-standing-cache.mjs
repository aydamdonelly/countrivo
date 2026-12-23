// The cache contract the crowd standing rests on: the real src/server/crowd-standing.ts through the
// REAL unstable_cache of the installed Next, inside a hand-made request scope with an in-memory
// incremental cache and an in-memory countrivo_runs. No server, no network, no writes.
//   node --import tsx scripts/check-crowd-standing-cache.mjs
// It reaches into next/dist for the two request scopes. If a Next upgrade moves them or changes what
// a stale entry does, this fails first, and the latency promises of the result card are read again.
// What it pins: the ten minutes of an entry, the 900 ms of a read, one key per game and format, the
// one retry of the warm task, and that a stale entry is read again after a move, where nobody waits for it.
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import Module, { createRequire } from 'node:module';

// Next installs this global in its own server start; without it its request scopes cannot run.
globalThis.AsyncLocalStorage = AsyncLocalStorage;

const require = createRequire(import.meta.url), load = Module._load;
Module._load = function (name, parent, main) { return name === 'server-only' ? {} : load.call(this, name, parent, main); };
function stub(name, exports) { const id = require.resolve(name); require.cache[id] = { id, filename: id, loaded: true, exports }; }

let rows = [], requests = 0, failing = false, slowMs = 0;
stub('@supabase/supabase-js', { createClient: () => ({ from() {
  const q = { filters: {}, range: [0, 999], count: false, signal: null };
  const api = {
    select(_columns, options) { q.count = options?.count === 'exact'; return api; },
    eq(key, value) { q.filters[key] = value; return api; },
    gte() { return api; }, order() { return api; },
    range(from, to) { q.range = [from, to]; return api; },
    abortSignal(signal) { q.signal = signal; return api; },
    async returns() {
      requests++;
      if (slowMs) await new Promise((resolve, reject) => { const timer = setTimeout(resolve, slowMs); q.signal.addEventListener('abort', () => { clearTimeout(timer); reject(new Error('aborted')); }); }).catch(() => { failing = 'aborted'; });
      if (failing) { const was = failing; if (was === 'aborted') failing = false; return { data: null, error: { message: String(was) }, count: null }; }
      const all = rows.filter(row => row.game_slug === q.filters.game_slug && row.score_max === q.filters.score_max);
      return { data: all.slice(q.range[0], q.range[1] + 1).map(row => ({ score_sort_value: row.score_sort_value })), error: null, count: q.count ? all.length : null };
    },
  };
  return api;
} }) });
const scheduled = [];
stub('next/server', { after: task => { scheduled.push(task); } });
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9';
process.env.COUNTRIVO_SUPABASE_SERVICE_KEY = 'offline-check';

const { workAsyncStorage } = require('next/dist/server/app-render/work-async-storage.external.js');
const { workUnitAsyncStorage } = require('next/dist/server/app-render/work-unit-async-storage.external.js');
const { crowdStandingForRun, warmCrowdStanding } = require('../src/server/crowd-standing.ts');
Module._load = load;

// The incremental cache, reduced to what unstable_cache asks of it. Staleness follows Next's rule:
// an entry is stale once it is older than its revalidate window, and it is still returned.
let now = 1_000_000;
const entries = new Map(); const sets = [];
const incrementalCache = {
  isOnDemandRevalidate: false,
  async generateCacheKey(key) { return `key:${key.length}:${key.slice(-60)}`; },
  async get(key, context) { const entry = entries.get(key); return entry ? { value: entry.value, isStale: (now - entry.at) / 1000 > context.revalidate } : null; },
  async set(key, value) { sets.push(key); entries.set(key, { value, at: now }); },
};
/** One request: an action or a page render. Returns what the code saw and the refreshes Next would still await. */
async function request(work) {
  const workStore = { incrementalCache, isStaticGeneration: false, isOnDemandRevalidate: false, isDraftMode: false, nextFetchId: 1, route: '/(play)/games/[slug]/play/page' };
  const unit = { type: 'request', phase: 'action', url: { pathname: '/games/country-draft/play', search: '' }, implicitTags: { tags: ['_N_T_/layout', '_N_T_/games/country-draft/play'] } };
  const started = performance.now();
  const value = await workAsyncStorage.run(workStore, () => workUnitAsyncStorage.run(unit, work));
  const returnedAfterMs = performance.now() - started;
  const pending = Object.values(workStore.pendingRevalidates ?? {});
  await Promise.all(pending);
  return { value, returnedAfterMs, pending: pending.length, settledAfterMs: performance.now() - started };
}

let checks = 0;
const check = (value, label) => { assert.ok(value, label); checks++; };
const draftRun = { game_slug: 'country-draft', mode: 'daily', status: 'complete', date_key: '2026-12-21', score_max: 195, score_sort_value: 142 };
const fill = (count, value = index => 75 + (index % 12) * 10) => { rows = Array.from({ length: count }, (_, index) => ({ game_slug: 'country-draft', score_max: 195, score_sort_value: value(index) })); };
const errors = []; const realError = console.error; console.error = (...args) => { errors.push(String(args[0])); };
// The module's own log line for a standing that a result lost.
const warnings = []; const realWarn = console.warn; console.warn = (...args) => { warnings.push(args.map(String).join(' ')); };

// 1. A missing entry is read in the foreground, stored once, and serialised without loss.
fill(1430);
const cold = await request(() => crowdStandingForRun(draftRun));
check(cold.value.total === 1430 && requests === 2 && cold.pending === 1 && sets.length === 1, 'cold: two page requests, one stored entry');
const stored = JSON.parse([...entries.values()][0].value.data.body);
check(stored.total === 1430 && Array.isArray(stored.counts) && stored.counts.length === 12 && stored.counts[0].length === 2, 'the cached value is the value-count table and nothing else');
check(!JSON.stringify(stored).includes('device') && Object.keys(stored).sort().join() === 'counts,total', 'no run, device or name is cached');

// 2. A fresh entry answers without the database.
requests = 0; now += 599_000;
const fresh = await request(() => crowdStandingForRun(draftRun));
check(fresh.value.total === 1430 && requests === 0 && fresh.pending === 0, 'fresh: a pure cache hit for ten minutes');

// 3. A stale entry is returned at once; the refresh is what the request still has pending.
fill(1500); now += 2_000; slowMs = 150; requests = 0;
const stale = await request(() => crowdStandingForRun(draftRun));
check(stale.value.total === 1430 && stale.returnedAfterMs < 60, `stale: the old numbers come back immediately (${stale.returnedAfterMs.toFixed(0)}ms)`);
check(stale.pending === 1 && stale.settledAfterMs >= 250 && requests === 2, `stale: one refresh of two sequential stages stays pending for the request (${stale.settledAfterMs.toFixed(0)}ms)`);
slowMs = 0; requests = 0;
check((await request(() => crowdStandingForRun(draftRun))).value.total === 1500 && requests === 0, 'after the refresh the new numbers are served from the cache');

// 4. A refresh that fails keeps the stale numbers; nothing wrong is stored.
now += 601_000; failing = 'offline'; const setsBefore = sets.length;
const failed = await request(() => crowdStandingForRun(draftRun));
check(failed.value.total === 1500 && failed.pending === 1 && sets.length === setsBefore, 'a failed refresh leaves the stale entry in place');
check(errors.some(line => line.startsWith('revalidating cache with key')), 'Next logs the failed refresh; the result is unaffected');
check(warnings.length === 0, 'the result kept its standing, so the module itself logs nothing');
failing = false;

// 4b. The warm task meets the same stale entry while the database is down. The cache answers with the stale
// numbers, so the task's read does not reject and its second try never starts: one refresh attempt, no more.
failing = 'offline'; requests = 0; scheduled.length = 0;
const warmedStale = await request(async () => { warmCrowdStanding('country-draft'); return scheduled[0](); });
check(warmedStale.value === undefined && requests === 1 && warmedStale.pending === 1 && sets.length === setsBefore, 'warming a stale entry starts one refresh; a failed one is left to the next request');
failing = false;

// 5. The deadline: a refresh that hangs is abandoned at 900ms, so a request never waits longer for it.
slowMs = 5_000; requests = 0;
const hung = await request(() => crowdStandingForRun(draftRun));
check(hung.value.total === 1500 && hung.returnedAfterMs < 60 && hung.settledAfterMs >= 850 && hung.settledAfterMs < 1_300, `a hanging refresh is cut at its deadline (${hung.settledAfterMs.toFixed(0)}ms)`);
slowMs = 0; failing = false;

// 6. A failed first fill is not cached, and the warm task tries once more.
entries.clear(); sets.length = 0; requests = 0; failing = 'offline';
const none = await request(() => crowdStandingForRun(draftRun));
check(none.value === undefined && entries.size === 0, 'a failed first read stores nothing and shows nothing');
check(warnings.length === 1 && warnings[0].includes('country-draft') && warnings[0].includes('the read failed'), 'the standing that was lost leaves one line with the game in the log');
failing = 'aborted'; requests = 0; scheduled.length = 0;
const warmed = await request(async () => { warmCrowdStanding('country-draft'); return scheduled[0](); });
check(warmed.value === undefined && requests === 3 && entries.size === 1, 'warming: the first try fails, the second fills the cache (1 + 2 requests)');
requests = 0;
check((await request(() => crowdStandingForRun(draftRun))).value.total === 1500 && requests === 0, 'the result that follows is a pure cache hit');

check(warnings.length === 1, 'the warm task and the hit after it log nothing');

// 7. One key per game and format; the route is not part of it.
check(new Set(sets).size === 1, 'every write went to the same key');
check(sets[0].endsWith('crowd-standing-v1-["country-draft",195,null]'), 'the key is the reader, its version and the game, the maximum and the first day');

// 8. What the task after every move buys. The entry went stale while the player played. The move before the
// last one answers without touching it; the task Next runs after that response refreshes it; the move that ends
// the game then reads a fresh entry and has nothing left pending, however slow the database is by then.
now += 601_000; fill(1510); slowMs = 150; requests = 0; scheduled.length = 0;
const moveBefore = await request(async () => { warmCrowdStanding('country-draft'); return 'answered'; });
check(moveBefore.value === 'answered' && moveBefore.pending === 0 && requests === 0 && scheduled.length === 1 && moveBefore.settledAfterMs < 60, 'a move only schedules the refresh: it reads nothing and holds nothing');
const afterMove = await request(() => scheduled[0]());
check(afterMove.pending === 1 && requests === 2, 'the task after that response refreshes the stale entry');
slowMs = 5_000; requests = 0;
const finalMove = await request(() => crowdStandingForRun(draftRun));
check(finalMove.value.total === 1510 && finalMove.pending === 0 && requests === 0 && finalMove.settledAfterMs < 60, `the move that ends the game reads the refreshed numbers and waits for nothing (${finalMove.settledAfterMs.toFixed(0)}ms)`);
slowMs = 0;
// A final move that meets a stale entry carries the refresh itself, as in case 3 and case 5. After the task that
// is left for one case only: the entry turns ten minutes old between the last two moves of a game.
now += 601_000; slowMs = 150; requests = 0;
const unwarmed = await request(() => crowdStandingForRun(draftRun));
check(unwarmed.value.total === 1510 && unwarmed.pending === 1 && unwarmed.settledAfterMs >= 250, `a final move that meets a stale entry shows the stale numbers and carries the refresh (${unwarmed.settledAfterMs.toFixed(0)}ms)`);
// And a task that finds a fresh entry leaves it alone: a move costs the database nothing while the numbers are young.
slowMs = 0; requests = 0; scheduled.length = 0;
await request(async () => { warmCrowdStanding('country-draft'); });
const idle = await request(() => scheduled[0]());
check(idle.pending === 0 && requests === 0, 'the task after a move reads nothing while the entry is fresh');
slowMs = 0;
console.error = realError; console.warn = realWarn;
console.log(`${checks} crowd standing cache checks passed against the installed unstable_cache: cold fill, fresh hit, stale-while-refresh, failed refresh, deadline, retry, the refresh after a move. In-memory only.`);
