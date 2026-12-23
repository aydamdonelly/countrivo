import assert from 'node:assert/strict';
import Module, { createRequire } from 'node:module';

// The real src/server/crowd-standing.ts against an in-memory countrivo_runs, the real commit path of
// src/server/game-sessions.ts around it, and the real name actions of src/app/actions/anonymous-games.ts.
// No network, no database, no writes: the Supabase client, the Next cache and `after` are replaced
// before the modules load.
// Run with: node --import tsx scripts/check-crowd-standing-server.mjs
// The cache itself is a pass-through here; what a stale or a missing entry does is the subject of
// scripts/check-crowd-standing-cache.mjs, which runs the installed unstable_cache.
const require = createRequire(import.meta.url), load = Module._load;
// Only the session module gets stand-ins for its neighbours; crowd-standing.ts loads the real ones.
const sessionOnly = { on: false, stubs: [] };
Module._load = function (name, parent, main) {
  if (name === 'server-only') return {};
  if (sessionOnly.on) for (const [pattern, exports] of sessionOnly.stubs) if (pattern.test(name)) return exports;
  return load.call(this, name, parent, main);
};
function stub(name, exports) { const id = require.resolve(name); require.cache[id] = { id, filename: id, loaded: true, exports }; }

let rows = [], failPage = -1, failNext = 0, cacheCalls = 0, afterMode = 'run', scheduled = [];
const queries = [], cacheOptions = [], warnings = [];
// A lost standing leaves one line in the server log. The check reads those lines instead of printing them.
const realWarn = console.warn; console.warn = (...args) => { warnings.push(args.map(String).join(' ')); };
const forbidden = name => () => { throw new Error(`crowd standing must never call ${name}`); };
function query(table) {
  assert.equal(table, 'countrivo_runs', 'only real runs are read, never countrivo_bot_runs');
  const q = { table, filters: {}, columns: null, options: null, order: null, range: null, signal: null };
  queries.push(q);
  const api = {
    select(columns, options) { q.columns = columns; q.options = options; return api; },
    eq(key, value) { q.filters[key] = value; return api; },
    gte(key, value) { q.filters[`${key}>=`] = value; return api; },
    order(key, options) { q.order = [key, options]; return api; },
    range(from, to) { q.range = [from, to]; return api; },
    abortSignal(signal) { q.signal = signal; return api; },
    async returns() {
      const page = q.range[0] / 1000;
      if (page === failPage || failNext-- > 0) return { data: null, error: { message: 'offline' }, count: null };
      const matching = rows.filter(row => row.game_slug === q.filters.game_slug && row.mode === q.filters.mode && row.status === q.filters.status
        && row.score_max === q.filters.score_max && (!q.filters['date_key>='] || row.date_key >= q.filters['date_key>='])).sort((a, b) => b.id - a.id);
      return { data: matching.slice(q.range[0], q.range[1] + 1).map(row => ({ score_sort_value: row.score_sort_value })), error: null, count: q.options?.count === 'exact' ? matching.length : null };
    },
    insert: forbidden('insert'), update: forbidden('update'), upsert: forbidden('upsert'), delete: forbidden('delete'),
  };
  return api;
}
stub('@supabase/supabase-js', { createClient: () => ({ from: query, rpc: forbidden('rpc') }) });
stub('next/cache', { unstable_cache: (callback, key, options) => { cacheOptions.push({ key, options }); return (...args) => { cacheCalls++; return callback(...args); }; }, revalidatePath: () => {} });
stub('next/server', { after: task => { if (afterMode === 'outside') throw new Error('`after` was called outside a request scope'); scheduled.push(task); } });
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9';
process.env.COUNTRIVO_SUPABASE_SERVICE_KEY = 'offline-check';
const { crowdStandingForRun, warmCrowdStanding } = require('../src/server/crowd-standing.ts');
const { CROWD_FORMATS } = require('../src/server/crowd-math.ts');

let checks = 0;
function check(value, label) { assert.ok(value, label); checks++; }
let nextId = 1;
function seed(slug, max, values, extra = {}) {
  for (const value of values) rows.push({ id: nextId++, game_slug: slug, mode: 'daily', status: 'complete', date_key: '2026-12-01', score_max: max, score_sort_value: value,
    device_id: 'PRIVATE-DEVICE', display_name: 'PRIVATE NAME', ...extra });
}
const own = (slug, max, value, extra = {}) => ({ game_slug: slug, mode: 'daily', status: 'complete', date_key: '2026-12-21', score_max: max, score_sort_value: value, ...extra });
const spread = (counts, valueAt) => counts.flatMap((count, index) => Array.from({ length: count }, () => valueAt(index)));

check(cacheOptions.length === 0, 'importing the module builds no cached reader and asks nothing of the cache');

// Country Draft: 1,430 real runs need two pages; other populations in the table are not mixed in.
seed('country-draft', 195, spread([17, 40, 84, 135, 192, 191, 246, 178, 158, 120, 58, 11], index => 75 + index * 10));
seed('country-draft', 195, [190, 190, 190], { mode: 'practice' });
seed('country-draft', 195, [190, 190], { status: 'open' });
seed('flag-quiz', 13, spread([110], () => 11));
seed('flag-quiz', 60, spread([1, 1, 4, 9, 29, 39, 53, 47, 40, 44, 38, 23, 13, 13, 5, 4, 5], index => index));
seed('geo-wordle', 6, spread([20, 20], index => index));
// One sprint row without a value. It must be left out, not counted as a run with 0 flags.
seed('flag-quiz', 60, [null]);

const draft = await crowdStandingForRun(own('country-draft', 195, 142));
assert.deepEqual(draft, { total: 1430, percent: 63, top: false, bars: [7, 16, 34, 55, 78, 78, 100, 72, 64, 49, 24, 6], you: 7, low: 'Under 80', high: '180 or more' }); checks++;
check(cacheOptions.length === 1 && cacheOptions[0].options.revalidate === 600 && !('tags' in cacheOptions[0].options) && cacheOptions[0].key[0] === 'crowd-standing-v1',
  'one cached reader, built on first use: ten minutes, its own key, no leaderboard tag');
check(queries.length === 2 && queries.every(q => q.columns === 'score_sort_value'), 'two requests, and the only column read is the result value');
assert.deepEqual(queries.map(q => q.range), [[0, 999], [1000, 1999]]); checks++;
assert.deepEqual(queries[0].filters, { game_slug: 'country-draft', mode: 'daily', status: 'complete', score_max: 195 }); checks++;
assert.deepEqual(queries.map(q => q.options?.count ?? null), ['exact', null]); checks++;
assert.deepEqual(queries[0].order, ['id', { ascending: false }]); checks++;
check(queries.every(q => q.signal instanceof AbortSignal) && queries[0].signal === queries[1].signal, 'all pages of one read share one deadline');
check(!JSON.stringify(draft).includes('PRIVATE'), 'no device or name can leave with the standing');
// The deadline itself: 900 ms for a whole read. A longer one would hold a final move that meets a stale entry.
const deadline = queries[0].signal, armedAt = performance.now();
check(!deadline.aborted, 'the deadline of a read that came back in time has not struck yet');
const struckAfter = await new Promise(resolve => {
  // The timer of AbortSignal.timeout does not keep the process alive, and a longer deadline must fail here, not hang.
  const giveUp = setTimeout(() => resolve(Infinity), 2000);
  deadline.addEventListener('abort', () => { clearTimeout(giveUp); resolve(performance.now() - armedAt); }, { once: true });
});
check(deadline.reason?.name === 'TimeoutError' && struckAfter > 700 && struckAfter < 1000, `one read gets 900 ms and not more (the signal struck ${Math.round(struckAfter)} ms after the read returned)`);
check(warnings.length === 0, 'a standing that arrives leaves no line in the log');

queries.length = 0;
const sprint = await crowdStandingForRun(own('flag-quiz', 60, 9));
check(sprint.total === 368 && sprint.percent === 60 && sprint.you === 7 && queries.length === 1 && queries[0].filters.score_max === 60, 'a sprint run is compared with the 368 sprint runs only');
check(sprint.total === 368 && sprint.bars[0] === 11, 'a stored row without a value is left out of the total and of the first bar');
queries.length = 0;
check(await crowdStandingForRun(own('flag-quiz', 13, 11)) === undefined && queries.length === 0, 'a ten-flag quiz run gets no standing and reads nothing');
check(await crowdStandingForRun(own('country-draft', 195, 142, { mode: 'practice' })) === undefined && queries.length === 0, 'practice reads nothing');
check(await crowdStandingForRun(own('country-draft', 195, 142, { status: 'open' })) === undefined && queries.length === 0, 'an open run reads nothing');
check(await crowdStandingForRun(own('speed-flags', 30, 12)) === undefined && queries.length === 0, 'a game without a daily format reads nothing');
check(await crowdStandingForRun(own('geo-wordle', 6, 3)) === undefined && queries.length === 1, '40 runs are read and then held back: under 50 there is no standing');
check(warnings.length === 0, 'a run without a population, and a population under 50, are not failures: nothing is logged');

// A format that starts on a given day reads only the runs from that day on, and gives older runs no standing.
const sprintFormat = CROWD_FORMATS.get('flag-quiz');
CROWD_FORMATS.set('flag-quiz', { ...sprintFormat, since: '2026-12-10' });
seed('flag-quiz', 60, spread([70], () => 14), { date_key: '2026-12-15' });
queries.length = 0;
const recent = await crowdStandingForRun(own('flag-quiz', 60, 9));
check(queries.length === 1 && queries[0].filters['date_key>='] === '2026-12-10', 'a format with a first day sends that day to the database');
assert.deepEqual(queries[0].filters, { game_slug: 'flag-quiz', mode: 'daily', status: 'complete', score_max: 60, 'date_key>=': '2026-12-10' }); checks++;
check(recent.total === 70 && recent.percent === 0 && recent.top === false, 'only the 70 runs since that day are compared; the 368 older ones are left out');
queries.length = 0;
check(await crowdStandingForRun(own('flag-quiz', 60, 9, { date_key: '2026-12-09' })) === undefined && queries.length === 0, 'a run from before that day has no population and reads nothing');
CROWD_FORMATS.set('flag-quiz', sprintFormat);
rows = rows.filter(row => row.date_key !== '2026-12-15');
queries.length = 0;
check((await crowdStandingForRun(own('flag-quiz', 60, 9))).total === 368 && !('date_key>=' in queries[0].filters), 'without a first day every date counts again');
check(warnings.length === 0, 'none of this is a failure');

failPage = 1; queries.length = 0;
check(await crowdStandingForRun(own('country-draft', 195, 142)) === undefined, 'a failed page gives no standing instead of half a population');
check(warnings.length === 1 && warnings[0].includes('country-draft') && warnings[0].includes('the read failed'), 'a failed read leaves one line with the game in the server log');
failPage = 0;
check(await crowdStandingForRun(own('pinpoint', 1200, 800)) === undefined, 'a failed first page gives no standing');
check(warnings.length === 2 && warnings[1].includes('pinpoint') && !warnings[1].includes('country-draft'), 'each lost standing is one line, and the line names its own game');
failPage = -1;
check((await crowdStandingForRun(own('country-draft', 195, 142))).total === 1430, 'the next read works again: a failure is not remembered');
check(warnings.length === 2, 'and the read that works again logs nothing');

// The budget of the result. While it runs, a failed read is this module's line to write. Once it has run out the
// result has gone out without the standing and src/server/anonymous-runs.ts has said so at that moment
// (scripts/check-leaderboard-preview.mjs), so nothing that happens to the late read adds a second line.
warnings.length = 0;
const inTime = await crowdStandingForRun(own('country-draft', 195, 142), { active: () => true });
check(inTime.total === 1430 && warnings.length === 0, 'a read inside the budget is a standing and no log line');
failPage = 0;
check(await crowdStandingForRun(own('country-draft', 195, 142), { active: () => true }) === undefined && warnings.length === 1 && warnings[0].includes('country-draft') && warnings[0].includes('the read failed'),
  'a read that fails inside the budget is one line');
check(await crowdStandingForRun(own('country-draft', 195, 142), { active: () => false }) === undefined && warnings.length === 1, 'a read that fails after the budget adds no second line: the caller has logged the loss');
failPage = -1;
await crowdStandingForRun(own('country-draft', 195, 142), { active: () => false });
check(warnings.length === 1, 'a read that comes back after the budget logs nothing either');
check(await crowdStandingForRun(own('speed-flags', 30, 12), { active: () => false }) === undefined && warnings.length === 1, 'no population, no line, whatever the budget says');
check(!warnings.some(line => /PRIVATE|device|guest-/i.test(line)), 'the log lines carry the game and the reason, never a device or a name');
warnings.length = 0;

// Warming: scheduled after the response, never awaited by the page, never able to throw.
queries.length = 0; scheduled = [];
check(warmCrowdStanding('country-draft') === undefined && scheduled.length === 1 && queries.length === 0, 'warming only schedules work; nothing is read before the response');
await scheduled[0]();
check(queries.length === 2, 'the scheduled task reads the population');
failNext = 1; queries.length = 0; scheduled = []; warmCrowdStanding('country-draft');
check(await scheduled[0]() === undefined && queries.length === 3, 'a warm read that fails once is tried once more: one failed request, then the two pages');
failPage = 0; queries.length = 0; scheduled = []; warmCrowdStanding('pinpoint');
check(await scheduled[0]() === undefined && queries.length === 2, 'a warm read that fails twice gives up quietly after the second try');
failPage = -1; failNext = 0; scheduled = [];
warmCrowdStanding('speed-flags'); warmCrowdStanding('constructor');
check(scheduled.length === 0, 'unknown games schedule nothing');
afterMode = 'outside';
check(warmCrowdStanding('country-draft') === undefined, 'outside a request warming does nothing and does not throw');
check(cacheCalls > 0 && cacheOptions.length === 1, 'every read went through the one cached reader');
check(warnings.length === 0, 'warming is silent: only a standing that a result lost is logged');

// The commit path. A daily move that does not end the game warms the numbers once its response is out,
// so the move that ends the game meets an entry as old as the move before it and waits for no refresh.
afterMode = 'run'; scheduled = [];
const today = require('../src/lib/daily-seed.ts').getTodayDateKey(), device = '11111111-1111-4111-8111-111111111111';
let ticket, stored;
const sessions = { from() {
  let write;
  const q = { insert(value) { write = value; return q; }, update(value) { write = value; return q; }, select() { return q; }, eq() { return q; },
    async maybeSingle() { if (write) stored = { ...stored, ...write }; return { data: stored, error: null }; } };
  return q;
} };
sessionOnly.stubs = [
  [/^next\/headers$/, { cookies: async () => ({ get: () => ({ value: JSON.stringify({ days: [today], current: 1, best: 1, played: 1 }) }), set() {} }) }],
  [/(?:^|\/)anonymous-identity(?:\.ts)?$/, { readRunTicket: () => ticket, encodeRunTicket: () => 'signed-check-ticket', ensureDeviceId: async () => device, readDeviceId: async () => device, gameDatabase: () => sessions }],
  [/(?:^|\/)anonymous-runs(?:\.ts)?$/, { mapAnonymousRun: async row => ({ id: row.id }), invalidateAnonymousLeaderboards() {} }],
  [/(?:^|\/)edition(?:\.ts)?$/, { getEdition: async () => 'check-edition' }],
  [/(?:^|\/)daily-board-state(?:\.ts)?$/, { resolveDailyBoard: async game => ({ state: game.create() }) }],
  [/(?:^|\/)board-snapshots(?:\.ts)?$/, {}],
  [/(?:^|\/)remembered-name(?:\.ts)?$/, { publishRememberedName: async row => row }],
];
sessionOnly.on = true;
const { commitGameSession } = require('../src/server/game-sessions.ts');
sessionOnly.on = false;
const game = slug => ({ slug, contentVersion: 1, create: () => ({ moves: 0 }), reduce: state => ({ moves: state.moves + 1 }), done: state => state.moves === 3,
  codec: { enc: actions => 'm'.repeat(actions.length), dec: log => [...log].map(() => ({ t: 'move' })) },
  payload: () => ({ scoreRaw: 3, scoreMax: 3, scoreSortValue: 3, scoreDisplay: '3', resultJson: {} }) });
async function move(slug, mode, revision) {
  ticket = { id: 'check-session', slug, mode, dateKey: today, edition: 'check-edition', seed: 1, startedAt: `${today}T10:00:00Z`, contentVersion: 1,
    ...(revision ? { cursor: { deviceId: device, revision, actionLog: 'm'.repeat(revision) } } : {}) };
  stored = { id: 1, session_id: ticket.id, device_id: device, game_slug: slug, mode, date_key: today, edition: ticket.edition, seed: 1, status: 'open', revision, action_log: 'm'.repeat(revision),
    started_at: ticket.startedAt, state_json: { contentVersion: 1 }, display_name: null, archived: false };
  scheduled = []; queries.length = 0;
  const answer = await commitGameSession(game(slug), state => state, { sessionToken: 'check-ticket', revision, action: { t: 'move' } });
  assert.ok(answer.success && answer.revision === revision + 1, `the ${mode} move at revision ${revision} is committed`);
  return { warmed: scheduled.length, readBeforeResponse: queries.length, finished: stored.status === 'complete' };
}
const first = await move('country-draft', 'daily', 0), middle = await move('country-draft', 'daily', 1);
check(first.warmed === 1 && middle.warmed === 1 && !first.finished && !middle.finished, 'every daily move that leaves the game open schedules one refresh of its numbers');
check(first.readBeforeResponse === 0 && middle.readBeforeResponse === 0, 'the refresh is only scheduled: no move waits for the population');
await scheduled[0]();
check(queries.length === 2 && queries[0].filters.game_slug === 'country-draft', 'the scheduled refresh reads the population of the game that was played');
const last = await move('country-draft', 'daily', 2);
check(last.finished && last.warmed === 0, 'the move that ends the game schedules nothing: its result reads the entry itself');
const practiceMoves = [await move('country-draft', 'practice', 0), await move('country-draft', 'practice', 1), await move('country-draft', 'practice', 2)];
check(practiceMoves.every(result => result.warmed === 0) && practiceMoves[2].finished, 'practice moves never warm: practice has no standing');
check((await move('speed-flags', 'daily', 0)).warmed === 0, 'a game without a crowd format schedules nothing');
check(warnings.length === 0, 'the commit path logs nothing');

// The name actions. A name does not move a run among all runs, so publishing one, refreshing the place today and
// taking the name back answer without the standing: no second population read, and the card keeps the one it shows
// (keepCrowdStanding in scripts/check-crowd-standing.ts). The real actions run here on a stand-in row.
const named = { id: 7, game_slug: 'country-draft', mode: 'daily', status: 'complete', date_key: today, display_name: 'Ada' };
const nameTable = { rpc: () => ({ returns: async () => ({ data: [named], error: null }) }),
  from() { const q = { select: () => q, update: () => q, eq: () => q, abortSignal: () => q, maybeSingle: async () => ({ data: named, error: null }) }; return q; } };
const projected = [];
sessionOnly.stubs = [
  [/^next\/headers$/, { cookies: async () => ({ get: () => undefined, set() {} }) }],
  [/(?:^|\/)anonymous-identity(?:\.ts)?$/, { readDeviceId: async () => device, ensureDeviceId: async () => device, gameDatabase: () => nameTable }],
  [/(?:^|\/)anonymous-runs(?:\.ts)?$/, { mapAnonymousRun: async (row, options) => { projected.push(options); return { id: row.id }; }, invalidateAnonymousLeaderboards() {}, anonymousLeaderboard: async () => null }],
  [/(?:^|\/)edition(?:\.ts)?$/, { getEdition: async () => 'check-edition' }],
  [/(?:^|\/)abuse-identity(?:\.ts)?$/, { dailyNetworkHash: async () => 'check-network' }],
  [/(?:^|\/)replay-submission(?:\.ts)?$/, { replaySubmission: () => null }],
];
sessionOnly.on = true;
const nameActions = require('../src/app/actions/anonymous-games.ts');
sessionOnly.on = false;
queries.length = 0;
const publishedName = await nameActions.publishAnonymousRun(7, 'Ada');
check(publishedName.success && publishedName.run.id === 7 && projected.length === 1 && projected[0]?.includeCrowd === false, 'publishing a name answers without reading the standing again');
const refreshedPlace = await nameActions.refreshResultStanding(7);
check(refreshedPlace?.id === 7 && projected.length === 2 && projected[1]?.includeCrowd === false, 'refreshing the place today answers without reading the standing again');
const withdrawnName = await nameActions.withdrawLeaderboardName(7);
check(withdrawnName.success && withdrawnName.run.id === 7 && projected.length === 3 && projected[2]?.includeCrowd === false, 'taking the name back answers without reading the standing again');
check(queries.length === 0 && warnings.length === 0, 'none of the three touched the population or the log');
Module._load = load;
console.warn = realWarn;
console.log(`${checks} crowd standing server checks passed: query shape, format isolation, first day, paging, the 900 ms deadline, failures and their one log line, warming, the commit path, the name actions. In-memory rows only, no writes.`);
