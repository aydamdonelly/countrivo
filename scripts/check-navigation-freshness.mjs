// Exercise real mutation handlers with in-memory persistence and cache boundaries.
//
// 24 December 2026: a move marks no path stale any more. Marking one made the answer to that move carry the whole
// page again (55 KB for the first move of a game instead of 2), and every page that shows the day is rendered per
// request, so there was nothing on the server to renew. What this check holds now:
//   - no move, no name and no withdrawal names a path;
//   - a finished daily, a name and a withdrawal empty the boards' cache (that also empties what the browser's router
//     remembers, and the page comes back in that one answer); a move in the middle, a practice and a retry do not;
//   - the browser's side: it remembers the revision of every daily it moved, a page carries the revisions the server
//     knew when it rendered, and a page that is behind is found (src/features/play/day-moves.ts, day-stamp.ts);
//   - the session hook tells that memory, and the home and the page of a daily stand inside the guard that asks again.
// The browser itself is watched in a production build: the proof of the fix round is in the report of the speed lane.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import Module from 'node:module';
import {require as tsxRequire} from 'tsx/cjs/api';

const day = '2026-10-27', device = '11111111-1111-4111-8111-111111111111';
let ticket, row, accepted = true, rpcError = false, paths = [], tagInvalidations = 0, cookieWrites = 0;
const database = {
  from() {
    let write, owned = false;
    const query = {
      insert(value) { write = value; return query; },
      update(value) { write = value; return query; },
      select(fields) { owned = fields === 'mode'; return query; },
      eq() { return query; },
      match() { return query; },
      gte() { return query; },
      neq() { return query; },
      abortSignal() { return query; },
      async maybeSingle() {
        if (write && !accepted) return {data:null, error:null};
        if (write) row = {...row, ...write};
        return {data:owned ? {mode:row.mode} : row, error:null};
      },
    };
    return query;
  },
  rpc(_name, values) {
    const call = {abortSignal: () => call, async returns() {return rpcError ? {data:null,error:{message:'network_throttled'}} : {data:[{...row,display_name:values.p_name}],error:null};}};
    return call;
  },
};
const originalLoad = Module._load, originalFetch = globalThis.fetch;
globalThis.fetch = () => {throw new Error('Network access is forbidden in this check');};
Module._load = function(request, parent, isMain) {
  if(request === 'server-only')return {};
  if(request === 'next/cache')return {revalidatePath:path => paths.push(path)};
  if(request === 'next/headers')return {cookies:async () => ({get:() => ({value:JSON.stringify({days:[day],current:1,best:1,played:1})}),set:() => {cookieWrites++;}})};
  if(/(?:^|\/)anonymous-identity(?:\.ts)?$/.test(request))return {readRunTicket:() => ticket,encodeRunTicket:() => 'signed-test-ticket',ensureDeviceId:async () => device,guestNameOf:() => 'guest-test',readDeviceId:async () => device,gameDatabase:() => database};
  if(/(?:^|\/)anonymous-runs(?:\.ts)?$/.test(request))return {mapAnonymousRun:async value => ({id:value.id,gameSlug:value.game_slug,mode:value.mode,scoreDisplay:value.score_display})};
  if(/(?:^|\/)leaderboard-cache(?:\.ts)?$/.test(request))return {invalidateAnonymousLeaderboards:() => {tagInvalidations++;}};
  if(/(?:^|\/)daily-seed(?:\.ts)?$/.test(request))return {getTodayDateKey:() => day};
  if(/(?:^|\/)edition(?:\.ts)?$/.test(request))return {getEdition:async () => 'test-edition'};
  if(/(?:^|\/)daily-board-state(?:\.ts)?$/.test(request))return {resolveDailyBoard:async game => ({state:game.create()})};
  if(/(?:^|\/)board-snapshots(?:\.ts)?$/.test(request))return {};
  if(/(?:^|\/)abuse-identity(?:\.ts)?$/.test(request))return {dailyNetworkHash:async () => 'test-network'};
  if(/(?:^|\/)replay-submission(?:\.ts)?$/.test(request))return {};
  if(request.endsWith('/data/games'))return {getGameBySlug:() => ({availableModes:['daily','practice']})};
  if(request.endsWith('/data/loader'))return {countries:[],sovereignIso3:[]};
  return originalLoad.call(this, request, parent, isMain);
};

function reset(mode, revision) {
  paths = []; tagInvalidations = 0; cookieWrites = 0; accepted = true; rpcError = false;
  ticket = {id:'test-session',slug:'country-draft',mode,dateKey:day,edition:'test-edition',seed:1,startedAt:`${day}T12:00:00Z`,contentVersion:1,
    ...(revision ? {cursor:{deviceId:device,revision,actionLog:'m'.repeat(revision)}} : {})};
  row = {id:1,session_id:ticket.id,device_id:device,game_slug:ticket.slug,mode,date_key:day,edition:ticket.edition,seed:1,
    status:revision >= 3 ? 'complete' : 'open',revision,action_log:'m'.repeat(revision),started_at:ticket.startedAt,state_json:{contentVersion:1},display_name:'guest-test',score_display:'3'};
}

try {
  const {commitGameSession} = tsxRequire('../src/server/game-sessions.ts', import.meta.url);
  const {publishAnonymousRun,withdrawLeaderboardName} = tsxRequire('../src/app/actions/anonymous-games.ts', import.meta.url);
  const game = {slug:'country-draft',contentVersion:1,create:() => ({moves:0}),reduce:state => ({moves:state.moves+1}),done:state => state.moves === 3,
    codec:{enc:actions => 'm'.repeat(actions.length),dec:log => [...log].map(() => ({t:'move'}))},
    payload:() => ({scoreRaw:3,scoreMax:3,scoreSortValue:3,scoreDisplay:'3',resultJson:{}})};
  for(const mode of ['daily','practice'])for(const revision of [0,1,2]) {
    reset(mode,revision);
    const result = await commitGameSession(game, state => state, {sessionToken:'test-ticket',revision,action:{t:'move'}});
    assert(result.success && result.revision === revision+1, 'Real commit handler accepts and returns the stored revision');
    assert.deepEqual(paths, [], 'A move names no path: its answer is the board, not the page');
    assert.equal(tagInvalidations, mode === 'daily' && revision === 2 ? 1 : 0);
    assert.equal(cookieWrites,0,'Same-day completion freshness does not rely on another streak cookie');
  }
  reset('daily',1); accepted = false; row.revision = 2; row.action_log = 'mm';
  const retry = await commitGameSession(game, state => state, {sessionToken:'test-ticket',revision:1,action:{t:'move'}});
  assert(retry.success && retry.revision === 2, 'A repeated move returns the authoritative stored revision');
  assert.deepEqual(paths,[],'A retry does not repeat navigation invalidation');
  reset('daily',3);
  assert((await publishAnonymousRun(1,'Test Player')).success);
  assert.deepEqual(paths,[],'A name names no path');
  assert.equal(tagInvalidations,1,'A name empties the boards, on the server and in the router');
  reset('daily',3);
  assert((await withdrawLeaderboardName(1)).success);
  assert.deepEqual(paths,[],'A withdrawal names no path');
  assert.equal(tagInvalidations,1,'A withdrawal empties the boards');
  reset('daily',3); rpcError = true;
  assert.equal((await publishAnonymousRun(1,'Test Player')).success,false);
  assert.deepEqual(paths,[],'Rejected name edits do not invalidate navigation');
  assert.equal(tagInvalidations,0,'A rejected name empties nothing');

  // The browser's side of a move in the middle of a game.
  const {dayStamp,readDayStamp} = tsxRequire('../src/features/play/day-stamp.ts', import.meta.url);
  const {noteDailyMove,missingMoves,forgetMoves} = tsxRequire('../src/features/play/day-moves.ts', import.meta.url);
  const rows = [{game_slug:'size-up',revision:3},{game_slug:'geo-wordle',revision:0},{game_slug:'higher-or-lower',revision:13}];
  assert.equal(dayStamp(rows),'higher-or-lower:13,size-up:3','The stamp names every board that was begun, in a fixed order');
  assert.equal(dayStamp([]),'','A device without rows has an empty stamp');
  assert.deepEqual([...readDayStamp('higher-or-lower:13,size-up:3')],[['higher-or-lower',13],['size-up',3]]);
  assert.deepEqual([...readDayStamp('')],[],'An empty stamp reads as nothing');
  assert.deepEqual(missingMoves(day,''),[],'A browser that has not moved finds no page behind');
  noteDailyMove(day,'geo-wordle',1);
  assert.deepEqual(missingMoves(day,''),[`${day}|geo-wordle`],'A page from before the first move is behind');
  assert.deepEqual(missingMoves(day,'size-up:3'),[`${day}|geo-wordle`],'So is one that knows other boards only');
  assert.deepEqual(missingMoves(day,'geo-wordle:1'),[],'A page that shows the move is not');
  noteDailyMove(day,'geo-wordle',3); noteDailyMove(day,'geo-wordle',2);
  assert.deepEqual(missingMoves(day,'geo-wordle:2'),[`${day}|geo-wordle`],'The highest confirmed revision counts, also for a move in the middle');
  assert.deepEqual(missingMoves(day,'geo-wordle:3,size-up:1'),[]);
  assert.deepEqual(missingMoves('2026-10-28',''),[],'Yesterday\'s moves say nothing about today\'s pages');
  forgetMoves(missingMoves(day,''));
  assert.deepEqual(missingMoves(day,''),[],'Moves the server does not know are forgotten, so no page is asked for twice');

  // Where the two sides meet.
  const source = file => readFileSync(new URL(`../${file}`, import.meta.url),'utf8');
  assert.match(source('src/features/play/use-session.ts'),/if \(mode === 'daily'\) noteDailyMove\(dateKey, slug, reply\.revision\);/,'The session hook notes every confirmed daily move');
  assert.match(source('src/features/home/home-page.tsx'),/<DayFresh dateKey=\{clock\.dateKey\} stamp=\{dayStamp\(rows\)\}><BoardKeeper /,'The home stands inside the guard, keeper included');
  assert.match(source('src/features/play/game-page.tsx'),/<DayFresh \{\.\.\.await todayStamp\(\)\}>\{board\}<\/DayFresh>/,'The page of a daily stands inside the guard');
  assert.match(source('src/features/play/day-fresh.tsx'),/router\.refresh\(\)/,'A page that is behind is asked for again');
  for (const file of ['src/server/game-sessions.ts','src/app/actions/anonymous-games.ts']) assert.doesNotMatch(source(file),/revalidatePa(?:th|ge)\(/,`${file} marks no path stale`);
  console.log('Navigation freshness: no move names a path; completion, rename and guest reset empty the boards; a page behind this browser\'s moves is found; no network writes.');
} finally {
  Module._load = originalLoad;
  globalThis.fetch = originalFetch;
}
