import "server-only";

import { randomInt, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { getTodayDateKey } from "@/lib/daily-seed";
import type { Action, GameModule } from "@/games/types";
import type { Mode } from "@/ui/types";
import { DEFAULT_LOCALE, isLocale, type Locale, type Localized } from "@/i18n/locale";
import type { ServerGameRun } from "@/types/server";
import { replay } from "@/features/play/replay";
import { encodeRunTicket, ensureDeviceId, gameDatabase, readDeviceId, readRunTicket, type RunTicket } from "./anonymous-identity";
import { mapAnonymousRun, type AnonymousRunRow } from "./anonymous-runs";
import { invalidateAnonymousLeaderboards } from "./leaderboard-cache";
import { getEdition } from "./edition";
import { archivedState, frozenBoardSnapshot, frozenBoardState } from "./board-snapshots";
import {resolveDailyBoard} from './daily-board-state';
import { publishRememberedName } from './remembered-name';
import { warmCrowdStanding } from './crowd-standing';
import { activityFromDates, readActivity, withCompletedDay } from '@/lib/daily-activity';

export interface SessionSeed {
  slug: string;
  mode: Mode;
  dateKey: string;
  edition: string;
  seed: number;
  startedAt: string;
  archived?: boolean;
  practiceCountry?: string;
  practiceStat?: string;
  practiceRegion?: string;
  resumeToken?: string;
  /** The language the player reads. The board, the seed and everything stored are the same in both. */
  locale?: Locale;
}

/** What a player may see of a state, in their language. It is computed on every request and never read back. */
export type SessionView<S, V> = (state: S, locale: Locale) => V;

interface SessionWords { practiceUpdated: string; closed: string; unsaved: string; interrupted: string; invalid: string; lost: string }
const WORDS: Localized<SessionWords> = {
  en: { practiceUpdated: 'Practice roster updated. A fresh draft is ready.', closed: "This daily board has closed. Play today's board.", unsaved: "Couldn't save this move. Try again.",
    interrupted: 'Connection interrupted. Try this move again.', invalid: 'Choose a valid move.', lost: "Your browser did not keep this site's cookie, so the move was not saved. Allow cookies, then try again." },
  de: { practiceUpdated: 'Die Übung wurde erneuert. Hier ist ein frisches Spiel.', closed: 'Dieses Tagesspiel ist vorbei. Spiel das von heute.', unsaved: 'Der Zug wurde nicht gespeichert. Versuch es noch einmal.',
    interrupted: 'Die Verbindung war kurz weg. Versuch den Zug noch einmal.', invalid: 'Dieser Zug geht nicht. Wähl einen anderen.',
    lost: 'Dein Browser hat das Cookie dieser Seite nicht behalten, darum wurde der Zug nicht gespeichert. Erlaube Cookies und versuch es noch einmal.' },
};
/** How long a move waits for the database before it says that it was not saved. */
const MOVE_BUDGET_MS = 8000;
const readLocale = (value: unknown): Locale => isLocale(value) ? value : DEFAULT_LOCALE;

export interface SessionResponse<V> {
  success: boolean;
  reset?: boolean;
  /** The daily of this ticket is over: midnight in Berlin, or a new edition. The board then offers today's instead of a second try. */
  closed?: true;
  /** The browser that began this board is not the one that asks: its cookie was refused, cleared or replaced. Only a new page helps. */
  lost?: true;
  view: V;
  sessionToken: string;
  revision: number;
  run?: ServerGameRun;
  publishedName?: string | null;
  error?: string;
}

function rowTicket(row: AnonymousRunRow): RunTicket {
  return { id: row.session_id, slug: row.game_slug, mode: row.mode, dateKey: row.date_key, edition: row.edition, seed: row.seed, startedAt: row.started_at, archived: row.archived, practiceCountry: row.state_json?.practiceCountry, practiceStat: row.state_json?.practiceStat, practiceRegion: row.state_json?.practiceRegion,
    contentVersion: row.state_json?.contentVersion,
    cursor: row.status === 'open' && row.action_log.length <= 512 ? {deviceId:row.device_id,revision:row.revision,actionLog:row.action_log} : undefined };
}

function currentContent(version: number | undefined, ticket: Pick<RunTicket, 'mode' | 'archived' | 'contentVersion'>): boolean {
  return ticket.mode !== 'practice' || ticket.archived === true || version === undefined || ticket.contentVersion === version;
}
function freshPractice<S, A extends Action, V>(module: GameModule<S, A>, view: (state: S) => V, old: RunTicket, locale: Locale): SessionResponse<V> {
  const ticket: RunTicket = {...old,id:randomUUID(),seed:randomInt(0,2147483647),startedAt:new Date().toISOString(),contentVersion:module.contentVersion,cursor:undefined};
  return {success:false,reset:true,error:WORDS[locale].practiceUpdated,view:view(module.create(ticket.seed,ticket.mode,ticket.dateKey)),sessionToken:encodeRunTicket(ticket),revision:0};
}
function sessionMetadata(ticket: RunTicket): AnonymousRunRow['state_json'] {
  return ticket.contentVersion !== undefined || ticket.practiceCountry || ticket.practiceStat || ticket.practiceRegion
    ? {contentVersion:ticket.contentVersion,practiceCountry:ticket.practiceCountry,practiceStat:ticket.practiceStat,practiceRegion:ticket.practiceRegion} : null;
}

export async function prepareGameSession<S, A extends Action, V>(module: GameModule<S, A>, project: SessionView<S, V>, input: SessionSeed, knownRun?:AnonymousRunRow|null|Promise<AnonymousRunRow|null>): Promise<SessionResponse<V>> {
  const locale=readLocale(input.locale);
  const view=(state:S)=>project(state,locale);
  if(input.archived&&input.dateKey>=getTodayDateKey())throw new Error('Archived board not found');
  // After this page is sent: refresh the game's crowd numbers, so the result that follows finds them fresh.
  if(input.mode==='daily')warmCrowdStanding(input.slug);
  const resumed=input.mode==='practice'&&input.resumeToken?readRunTicket(input.resumeToken):null;
  const expiredResume=!input.archived&&resumed?.slug===input.slug&&!currentContent(module.contentVersion,resumed);
  const prior = async ():Promise<AnonymousRunRow|null> => {
    if(expiredResume)return null;
    if(knownRun!==undefined)return await knownRun;
    const device = await readDeviceId();
    if(!device)return null;
    if(input.mode==='practice'&&resumed?.slug===input.slug&&resumed.mode==='practice'&&!!resumed.archived===!!input.archived) {
      const {data}=await gameDatabase().from('countrivo_runs').select('*').eq('device_id',device).eq('session_id',resumed.id).abortSignal(AbortSignal.timeout(6000)).maybeSingle<AnonymousRunRow>();
      return data;
    }
    if(input.mode==='daily') {
      const {data}=await gameDatabase().from('countrivo_runs').select('*').eq('device_id',device).eq('game_slug',input.slug)
        .eq('date_key',input.dateKey).eq('edition',input.edition).eq('mode','daily').abortSignal(AbortSignal.timeout(6000)).maybeSingle<AnonymousRunRow>();
      return data;
    }
    return null;
  };
  const [daily,snapshot,saved]=await Promise.all([
    input.mode==='daily'?resolveDailyBoard(module,(state)=>project(state,DEFAULT_LOCALE),input):null,
    input.archived?frozenBoardSnapshot<S>(input.slug,input.dateKey,input.edition):null,
    prior(),
  ]);
  const frozen=snapshot?.solution??null;
  if (input.archived && !frozen) throw new Error("Archived board not found");
  const reset=!input.archived&&(expiredResume||!!saved&&!currentContent(module.contentVersion,rowTicket(saved)));
  const seed=reset?randomInt(0,2147483647):snapshot?.seed??daily?.seed??input.seed;
  const created=frozen??daily?.state??module.create(seed,input.mode,input.dateKey);
  const active=input.archived||input.mode==='daily'?{...module,create:()=>created}:module;
  if(saved&&!reset) {
    const ticket=rowTicket(saved);
    const state=replay(active,ticket.seed,ticket.mode,ticket.dateKey,saved.action_log).state;
    return {success:true,view:view(state),sessionToken:encodeRunTicket(ticket),revision:saved.revision,
      run:saved.status==='complete'?await mapAnonymousRun(saved):undefined,publishedName:saved.display_name};
  }
  const ticket: RunTicket = {id:randomUUID(),slug:input.slug,mode:input.mode,dateKey:input.dateKey,edition:input.edition,seed,
    startedAt:reset?new Date().toISOString():input.startedAt,archived:input.archived,practiceCountry:input.practiceCountry,
    practiceStat:input.practiceStat,practiceRegion:input.practiceRegion,contentVersion:module.contentVersion};
  return { success: true, view: view(created), sessionToken: encodeRunTicket(ticket), revision: 0,...(reset?{reset:true,error:WORDS[locale].practiceUpdated}:{}) };
}

export async function updateDeviceStreak(deviceId: string, dateKey: string): Promise<void> {
  const store = await cookies();
  const previous = readActivity(store.get('cv_activity')?.value, dateKey);
  // A second game on the same day adds no day to the habit and needs no history query.
  if (previous.days.includes(dateKey)) return;
  const { data, error } = await gameDatabase().from("countrivo_runs").select("date_key").eq("device_id", deviceId).eq("mode", "daily").eq("status", "complete")
    .lte("date_key", dateKey).order("date_key", { ascending: false }).limit(4000).abortSignal(AbortSignal.timeout(6000)).returns<{ date_key: string }[]>();
  const fallback = withCompletedDay(previous, dateKey);
  const activity = error ? fallback : activityFromDates([...(data ?? []).map(row => row.date_key), dateKey], dateKey, previous.best);
  activity.current = Math.max(activity.current, fallback.current);
  activity.best = Math.max(activity.best, activity.current);
  activity.played = Math.max(activity.played, fallback.played);
  const options = { path: '/', sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', maxAge: 31536000 };
  store.set('cv_activity', JSON.stringify(activity), options);
  store.set('cv_streak', JSON.stringify({ day: dateKey, count: activity.current }), options);
}

/** Revision compare-and-swap makes every committed reveal irreversible, including concurrent tabs. */
export async function commitGameSession<S, A extends Action, V>(module: GameModule<S, A>, project: SessionView<S, V>,
  input: { sessionToken: string; revision: number; action: A; locale?: Locale }): Promise<SessionResponse<V>> {
  const locale=readLocale(input.locale), words=WORDS[locale];
  const view=(state:S)=>project(state,locale);
  const ticket = readRunTicket(input.sessionToken);
  if (!ticket || ticket.slug !== module.slug) throw new Error("invalid_session");
  if(!currentContent(module.contentVersion,ticket))return freshPractice(module,view,ticket,locale);
  if (ticket.mode === "daily" && (ticket.dateKey !== getTodayDateKey() || ticket.edition !== await getEdition())) {
    const closed=await frozenBoardState<S>(ticket.slug,ticket.dateKey,ticket.edition);
    return { success: false, closed: true, view: view(closed??module.create(ticket.seed,ticket.mode,ticket.dateKey)), sessionToken: input.sessionToken, revision: 0, error: words.closed };
  }
  const db = gameDatabase();
  // One budget for everything this move waits for. A write that runs out of it may still have been stored: the next
  // try finds the higher revision and gets the committed state.
  const patience = AbortSignal.timeout(MOVE_BUDGET_MS);
  const known=await readDeviceId();
  const [dailyInitial,deviceId]=await Promise.all([
    ticket.mode==='daily'?resolveDailyBoard(module,(state)=>project(state,DEFAULT_LOCALE),{slug:ticket.slug,dateKey:ticket.dateKey,edition:ticket.edition,seed:ticket.seed}):null,
    ensureDeviceId(),
  ]);
  const empty=()=>view(dailyInitial?.state??module.create(ticket.seed,ticket.mode,ticket.dateKey));
  const initial = ticket.archived ? await archivedState<S>(ticket.slug,ticket.dateKey,ticket.edition) : dailyInitial?.state ?? null;
  if (ticket.archived && !initial) throw new Error("Archived board not found");
  const activeModule = initial ? { ...module, create: () => initial } : module;
  const response = async (r: AnonymousRunRow,state?:S): Promise<SessionResponse<V>> => ({ success: true,
    view: view(state??replay(activeModule, r.seed, r.mode, r.date_key, r.action_log).state), sessionToken: encodeRunTicket(rowTicket(r)), revision: r.revision,
    run: r.status === "complete" ? await mapAnonymousRun(r) : undefined, publishedName: r.display_name });
  const committedResponse = async (r:AnonymousRunRow,state:S):Promise<SessionResponse<V>> => {
    // A daily move that does not end the game: once this response is sent, a stale entry of the game's crowd
    // numbers is read again. The move that ends the game then meets an entry that was fresh one move ago, and
    // waits for a refresh only when the entry turns ten minutes old between those two moves.
    if(r.mode==='daily'&&r.status!=='complete')warmCrowdStanding(r.game_slug);
    // A move answers with the board and nothing else. Marking a path stale here would make this response
    // render the whole page again (55 KB for a first move instead of 2), and it bought nothing on the server:
    // every page that shows the day is rendered per request. A page the browser still remembers from before
    // the move asks for itself again when it is shown (src/features/play/day-fresh.tsx).
    if(r.status!=='complete'||r.mode!=='daily')return response(r,state);
    r=await publishRememberedName(r);
    // The finished run belongs on the boards at once: this empties their cache on the server and, in the
    // browser, everything the router remembers. The page comes back with this one response.
    invalidateAnonymousLeaderboards();
    const [result]=await Promise.all([response(r,state),updateDeviceStreak(deviceId,r.date_key)]);
    return result;
  };
  const plan = (current: ReturnType<typeof replay<S,A>>, currentTicket:RunTicket, revision:number) => {
    let decoded:A[],encodedAction:string;
    try {encodedAction=module.codec.enc([input.action]);decoded=module.codec.dec(encodedAction);} catch {return null;}
    if(decoded.length!==1||encodedAction.length>128)return null;
    const next=module.reduce(current.state,decoded[0]);
    if(next===current.state)return null;
    const finished=module.done(next);
    const payload=finished?module.payload(next,{mode:currentTicket.mode,dateKey:currentTicket.dateKey,startedAt:currentTicket.startedAt}):null;
    return {next,finished,update:{action_log:module.codec.enc([...current.actions,decoded[0]]),revision:revision+1,status:finished?'complete':'open',
      ...(payload?{score_raw:payload.scoreRaw,score_max:payload.scoreMax,score_sort_value:payload.scoreSortValue,score_display:payload.scoreDisplay,
        result_json:payload.resultJson,completed_at:new Date().toISOString()}: {})}};
  };
  const persist = async (currentTicket:RunTicket,revision:number,move:NonNullable<ReturnType<typeof plan>>) => {
    const {data}=await db.from('countrivo_runs').update(move.update).eq('session_id',currentTicket.id).eq('device_id',deviceId)
      .eq('revision',revision).eq('status','open').select('*').abortSignal(patience).maybeSingle<AnonymousRunRow>();
    return data;
  };
  const cursor=ticket.cursor;
  if(!cursor&&input.revision===0) {
    const move=plan(replay(activeModule,ticket.seed,ticket.mode,ticket.dateKey,''),ticket,0);
    if(move) {
      // Unique session and daily-device constraints make the first committed move atomic as well.
      const {data:inserted}=await db.from('countrivo_runs').insert({session_id:ticket.id,device_id:deviceId,game_slug:ticket.slug,mode:ticket.mode,
        date_key:ticket.dateKey,edition:ticket.edition,seed:ticket.seed,started_at:ticket.startedAt,archived:ticket.archived===true,
        state_json:sessionMetadata(ticket),
        ...move.update}).select('*').abortSignal(patience).maybeSingle<AnonymousRunRow>();
      if(inserted) {
        return committedResponse(inserted,move.next);
      }
    }
  }
  // The ticket names the browser of its first move. Any other gets the first open view and nothing of the board in play;
  // without the word `lost` a player whose cookie went away would read "Try again" for ever.
  if(cursor&&cursor.deviceId!==known)return {success:false,lost:true,view:empty(),sessionToken:input.sessionToken,revision:0,error:words.lost};
  let attempted=false;
  if(cursor?.deviceId===deviceId&&cursor.revision===input.revision) {
    const current=replay(activeModule,ticket.seed,ticket.mode,ticket.dateKey,cursor.actionLog);
    const move=plan(current,ticket,cursor.revision);
    if(move) {
      attempted=true;
      // The encrypted cursor removes the read, never the compare-and-swap. Only its stored result reveals an answer.
      const updated=await persist(ticket,cursor.revision,move);
      if(updated)return committedResponse(updated,move.next);
    }
  }
  const {data:saved}=await db.from('countrivo_runs').select('*').eq('session_id',ticket.id).eq('device_id',deviceId).abortSignal(patience).maybeSingle<AnonymousRunRow>();
  let row=saved;
  if (!row) {
    const inserted = await db.from("countrivo_runs").insert({ session_id: ticket.id, device_id: deviceId, game_slug: ticket.slug, mode: ticket.mode,
      date_key: ticket.dateKey, edition: ticket.edition, seed: ticket.seed, started_at: ticket.startedAt, archived: ticket.archived === true,
      state_json: sessionMetadata(ticket) }).select("*").abortSignal(patience).maybeSingle<AnonymousRunRow>();
    row = inserted.data;
    if (!row && ticket.mode === "daily") {
      const daily = await db.from("countrivo_runs").select("*").eq("device_id", deviceId).eq("game_slug", ticket.slug).eq("mode", "daily")
        .eq("date_key", ticket.dateKey).eq("edition", ticket.edition).abortSignal(patience).maybeSingle<AnonymousRunRow>();
      row = daily.data;
    }
  }
  if (!row) return { success: false, view: empty(), sessionToken: input.sessionToken, revision: 0, error: words.unsaved };
  const currentTicket = rowTicket(row);
  if(!currentContent(module.contentVersion,currentTicket))return freshPractice(module,view,currentTicket,locale);
  const token = encodeRunTicket(currentTicket);
  const current = replay(activeModule, currentTicket.seed, currentTicket.mode, currentTicket.dateKey, row.action_log);
  if (row.revision !== input.revision || row.status === "complete") return response(row);
  if(attempted)return {success:false,view:view(current.state),sessionToken:token,revision:row.revision,error:words.interrupted};
  const move=plan(current,currentTicket,row.revision);
  if(!move)return {success:false,view:view(current.state),sessionToken:token,revision:row.revision,error:words.invalid};
  const updated=await persist(currentTicket,row.revision,move);
  if(updated)return committedResponse(updated,move.next);
  const { data: latest } = await db.from("countrivo_runs").select("*").eq("id", row.id).eq("device_id", deviceId).abortSignal(patience).single<AnonymousRunRow>();
  return latest && (latest.revision!==row.revision||latest.status==='complete') ? response(latest)
    : { success: false, view: view(current.state), sessionToken: token, revision: row.revision, error: words.interrupted };
}
