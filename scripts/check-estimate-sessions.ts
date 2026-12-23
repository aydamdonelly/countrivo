/*
 * The estimation games (Flag Mixer, Size Up) on the real session code: prepareGameSession and
 * commitGameSession of src/server/game-sessions.ts, the modules and projectors of
 * src/server/estimate-sessions.ts and the server actions of src/app/actions/estimate-session.ts,
 * running against an in-memory database. Nothing here opens a network connection: the Supabase
 * client, the Next request APIs and `server-only` are replaced before any server module loads,
 * and the environment points at a closed local port. The secret is this check's own, so the
 * check knows every answer of every board it deals and can search every response for it.
 *
 * Per game (a `GameCase` below; the protocol sections are written once and run for each):
 *   1. prepare, daily: the view passes the allow-list of its phase, the response holds no
 *      truth of any round, the token holds nothing in clear, one immutable board row
 *   2. prepare, practice: the same, and no row is written before the first move
 *   3. a whole board, daily and practice: every reveal is the pure engine's result for the
 *      committed guess, `nextView` is the next open round and nothing beyond it, no response
 *      holds the truth of a round that is still unlocked, the stored run adds up
 *   4. exactly once: repeated, stale, concurrent and future requests
 *   5. points are the server's: extra keys are dropped, junk is refused, nothing is stored
 *   6. snapshots, archive, closed day (through the actions)
 *   7. practice leaves out today's daily board and is rebuilt from its ticket; a changed
 *      content version restarts it
 *   8. non-interference, pure: the open view does not move when only the answer moves
 *   9. rendered boards: what the real board and the form without JavaScript make of a view;
 *      and that form posted, practice and daily: the fields of the play page's own <noscript>
 *      block through the real form action, to the page the browser is sent back to, up to a
 *      result that a reload shows again
 *
 * Size Up adds what only a drawing game has to prove: that the stage is laid out from public
 * values alone, at every slider step, and that an open round is drawn at equal area while the
 * reveal of the same round is drawn at the true one.
 *
 *  10. usage batches without the migration: a database that has not widened its slug checks
 *      yet drops only the events that name Size Up or Flag Mixer; nothing else is lost and no
 *      batch is left for the browser to send again
 *
 * Run: npx tsx scripts/check-estimate-sessions.ts
 */
import assert from "node:assert/strict";
import Module, { createRequire } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { assertMixerView, assertSizeUpView, outlineUnits, type Phase } from "./estimate-allow-lists";

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:9";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "offline-check";
process.env.COUNTRIVO_SUPABASE_SERVICE_KEY = "offline-check";
process.env.COUNTRIVO_GAME_SECRET = "offline-check-secret-0123456789abcdef";

// ── an in-memory stand-in for the three tables the session touches ───────────────────────

type Row = Record<string, unknown>;
const EDITION = "offline-edition";
const tables: Record<string, Row[]> = { countrivo_runs: [], countrivo_boards: [], countrivo_config: [{ key: "daily_edition", value: EDITION }] };
let nextId = 1;
let writes = 0;
/** What a database does to a value: it comes back as JSON, never as the object that went in. */
function stored<T>(value: T): T {
  const copy: T = JSON.parse(JSON.stringify(value));
  return copy;
}

class Query implements PromiseLike<{ data: unknown; error: unknown; count?: number }> {
  private op: "select" | "insert" | "update" | "upsert" = "select";
  private payload: Row | Row[] | null = null;
  private filters: ((r: Row) => boolean)[] = [];
  private mode: "many" | "maybe" | "single" = "many";
  private head = false;
  private ignore = false;
  constructor(private table: string) {}
  select(_cols?: string, opts?: { head?: boolean }) { if (opts?.head) this.head = true; return this; }
  insert(row: Row) { this.op = "insert"; this.payload = row; return this; }
  update(patch: Row) { this.op = "update"; this.payload = patch; return this; }
  upsert(rows: Row | Row[], opts?: { ignoreDuplicates?: boolean }) { this.op = "upsert"; this.payload = rows; this.ignore = !!opts?.ignoreDuplicates; return this; }
  eq(col: string, value: unknown) { this.filters.push((r) => r[col] === value); return this; }
  neq(col: string, value: unknown) { this.filters.push((r) => r[col] !== value); return this; }
  not(col: string, _operator: string, value: unknown) { this.filters.push((r) => (r[col] ?? null) !== value); return this; }
  in(col: string, values: unknown[]) { this.filters.push((r) => values.includes(r[col])); return this; }
  gt(col: string, value: number | string) { this.filters.push((r) => Number(r[col]) > Number(value)); return this; }
  gte(col: string, value: string) { this.filters.push((r) => String(r[col]) >= value); return this; }
  lte(col: string, value: string) { this.filters.push((r) => String(r[col]) <= value); return this; }
  lt(col: string, value: string) { this.filters.push((r) => String(r[col]) < value); return this; }
  order() { return this; }
  limit() { return this; }
  range() { return this; }
  abortSignal() { return this; }
  returns() { return this; }
  maybeSingle() { this.mode = "maybe"; return this; }
  single() { this.mode = "single"; return this; }
  private rows() { return (tables[this.table] ??= []); }
  private result(found: Row[]) {
    if (this.head) return { data: null, error: null, count: found.length };
    if (this.mode === "many") return { data: found.map((r) => stored(r)), error: null, count: found.length };
    if (this.mode === "single" && found.length !== 1) return { data: null, error: { message: "not one row" } };
    return { data: found[0] ? stored(found[0]) : null, error: null };
  }
  private conflict(row: Row): boolean {
    const rows = this.rows();
    if (this.table === "countrivo_runs") {
      return rows.some((r) => r.session_id === row.session_id || (row.mode === "daily" && r.mode === "daily" && r.device_id === row.device_id && r.game_slug === row.game_slug && r.date_key === row.date_key && r.edition === row.edition));
    }
    if (this.table === "countrivo_boards") return rows.some((r) => r.game_slug === row.game_slug && r.date_key === row.date_key && r.edition === row.edition);
    return false;
  }
  private run() {
    const rows = this.rows();
    if (this.op === "select") return this.result(rows.filter((r) => this.filters.every((f) => f(r))));
    if (this.op === "insert") {
      const row: Row = { id: nextId++, status: "open", revision: 0, action_log: "", display_name: null, moderation_hidden: false, place_country_code: null, published_at: null,
        score_raw: null, score_max: null, score_sort_value: null, score_display: null, result_json: null, completed_at: null, ...stored(this.payload ?? {}) };
      if (this.conflict(row)) return { data: null, error: { message: "duplicate key" } };
      rows.push(row);
      writes++;
      return this.result([row]);
    }
    if (this.op === "upsert") {
      const list = Array.isArray(this.payload) ? this.payload : [this.payload ?? {}];
      for (const row of list) if (!this.conflict(row)) { rows.push(stored(row)); writes++; } else if (!this.ignore) return { data: null, error: { message: "duplicate key" } };
      return { data: null, error: null };
    }
    const hit = rows.filter((r) => this.filters.every((f) => f(r)));
    for (const r of hit) Object.assign(r, stored(this.payload ?? {}));
    if (hit.length) writes++;
    return this.result(hit);
  }
  then<A, B>(ok?: ((v: { data: unknown; error: unknown; count?: number }) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve(this.run()).then(ok, bad);
  }
}

class Rpc implements PromiseLike<{ data: null; error: { code: string; message: string } }> {
  abortSignal() { return this; }
  returns() { return this; }
  then<A, B>(ok?: ((v: { data: null; error: { code: string; message: string } }) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve({ data: null, error: { code: "offline", message: "offline check" } }).then(ok, bad);
  }
}

/**
 * Section 10: the usage function as the database answers it. Before the nine-dailies migration the slug
 * checks refuse a row that names Size Up or Flag Mixer, and one refused row refuses its whole batch.
 */
interface UsageRow { id?: string; event?: string; game?: string; targetGame?: string; action?: string }
const usageDb: { migrated: boolean; shareSchema: boolean; down: boolean; offered: UsageRow[][]; stored: UsageRow[] } = { migrated: false, shareSchema: true, down: false, offered: [], stored: [] };
const LATE_SLUGS = ["size-up", "flag-mixer"];
class UsageRpc implements PromiseLike<{ data: null; error: { code: string; message: string } | null }> {
  constructor(private readonly batch: UsageRow[]) {}
  abortSignal() { return this; }
  then<A, B>(ok?: ((v: { data: null; error: { code: string; message: string } | null }) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) {
    usageDb.offered.push(this.batch);
    const late = this.batch.find((row) => LATE_SLUGS.includes(row.game ?? "") || LATE_SLUGS.includes(row.targetGame ?? ""));
    const share = this.batch.find((row) => row.event === "share_arrival" || row.action === "share" || row.action === "streak");
    const error = usageDb.down ? { code: "57014", message: "canceling statement due to statement timeout" }
      : late && !usageDb.migrated ? { code: "23514", message: `new row for relation "countrivo_usage_events" violates check constraint "countrivo_usage_events_${LATE_SLUGS.includes(late.game ?? "") ? "game" : "target_game"}_check"` }
      : share && !usageDb.shareSchema ? { code: "23514", message: 'new row for relation "countrivo_usage_events" violates check constraint "countrivo_usage_events_event_check"' }
      : null;
    if (!error) usageDb.stored.push(...this.batch);
    return Promise.resolve({ data: null, error }).then(ok, bad);
  }
}

const fakeClient = { from: (table: string) => new Query(table), rpc: (name?: string, args?: { p_events?: UsageRow[] }) => name === "countrivo_record_usage" ? new UsageRpc(args?.p_events ?? []) : new Rpc() };
const jar = new Map<string, string>();
/** The options of the last cookie that was set under a name (the form without JavaScript sets one). */
const jarOptions = new Map<string, unknown>();
const fakeCookies = { get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) ?? "" } : undefined), set: (name: string, value: string, options?: unknown) => { jar.set(name, value); jarOptions.set(name, options); } };
/** A form action ends by sending the browser somewhere: Next throws for that, and so does this stand-in. */
class Redirected extends Error {
  constructor(public readonly url: string) { super(`redirect to ${url}`); }
}

interface Loader { _load(request: string, parent: unknown, isMain: boolean): unknown }
const loader = Module as unknown as Loader;
const realLoad = loader._load.bind(Module);
loader._load = (request, parent, isMain) => {
  if (request === "server-only") return {};
  // Section 9 renders the real boards: a style sheet is nothing to a render in Node.
  if (request.endsWith(".css")) return {};
  if (request === "@supabase/supabase-js") return { createClient: () => fakeClient };
  if (request === "next/headers") return { cookies: async () => fakeCookies, headers: async () => new Map() };
  if (request === "next/cache") return { unstable_cache: <F>(fn: F) => fn, revalidatePath() {}, revalidateTag() {}, updateTag() {} };
  // The crowd-standing warm-up schedules itself with after(); outside a request there is nothing to wait for.
  if (request === "next/server") return { after() {} };
  if (request === "next/navigation") return { redirect(url: string): never { throw new Redirected(url); } };
  return realLoad(request, parent, isMain);
};

const load = createRequire(__filename);
const gameSessions: typeof import("../src/server/game-sessions") = load("../src/server/game-sessions.ts");
const estimate: typeof import("../src/server/estimate-sessions") = load("../src/server/estimate-sessions.ts");
const actions: typeof import("../src/app/actions/estimate-session") = load("../src/app/actions/estimate-session.ts");
const identity: typeof import("../src/server/anonymous-identity") = load("../src/server/anonymous-identity.ts");
const { getTodayDateKey }: typeof import("../src/lib/daily-seed") = load("../src/lib/daily-seed.ts");
const { mulberry32 }: typeof import("../src/lib/seeded-random") = load("../src/lib/seeded-random.ts");
const mixerModule: typeof import("../src/games/flag-mixer/module") = load("../src/games/flag-mixer/module.ts");
const mixerCodec: typeof import("../src/games/flag-mixer/codec") = load("../src/games/flag-mixer/codec.ts");
const mixerRules: typeof import("../src/lib/game-logic/flag-mixer/rules") = load("../src/lib/game-logic/flag-mixer/rules.ts");
const mixerEngine: typeof import("../src/lib/game-logic/flag-mixer/engine") = load("../src/lib/game-logic/flag-mixer/engine.ts");
const mixerViews: typeof import("../src/lib/game-logic/flag-mixer/view") = load("../src/lib/game-logic/flag-mixer/view.ts");
const mixerData: typeof import("../src/lib/data/flag-mixer") = load("../src/lib/data/flag-mixer.ts");
const colour: typeof import("../src/lib/game-logic/flag-mixer/colour") = load("../src/lib/game-logic/flag-mixer/colour.ts");
const mixerValidate: typeof import("../src/lib/game-logic/flag-mixer/server-validate") = load("../src/lib/game-logic/flag-mixer/server-validate.ts");
const mixerBoard: typeof import("../src/games/flag-mixer/board") = load("../src/games/flag-mixer/board.tsx");
const mixerNoScript: typeof import("../src/games/flag-mixer/no-script") = load("../src/games/flag-mixer/no-script.tsx");
const sizeModule: typeof import("../src/games/size-up/module") = load("../src/games/size-up/module.ts");
const sizeRules: typeof import("../src/lib/game-logic/size-up/rules") = load("../src/lib/game-logic/size-up/rules.ts");
const sizeEngine: typeof import("../src/lib/game-logic/size-up/engine") = load("../src/lib/game-logic/size-up/engine.ts");
const sizeData: typeof import("../src/lib/data/size-up") = load("../src/lib/data/size-up.ts");
const sizeBoard: typeof import("../src/games/size-up/board") = load("../src/games/size-up/board.tsx");
const sizeNoScript: typeof import("../src/games/size-up/no-script") = load("../src/games/size-up/no-script.tsx");
// The old local path: the action that hands a practice seed to a browser, and the replay of a self-played log.
const localGames: typeof import("../src/app/actions/anonymous-games") = load("../src/app/actions/anonymous-games.ts");
const replays: typeof import("../src/server/replay-submission") = load("../src/server/replay-submission.ts");
// The action behind the form without JavaScript (it brings the actions of the other form games with it; only the estimate branch runs here).
const noScript: typeof import("../src/app/actions/no-script-games") = load("../src/app/actions/no-script-games.ts");
// The block the play page puts into <noscript>: the form around a game's controls, or the result with the game's list.
const noScriptBlock: typeof import("../src/features/play/no-script-game") = load("../src/features/play/no-script-game.tsx");
// Section 10: the action every usage batch of a browser goes through, and the rules it sorts them by.
const usageActions: typeof import("../src/app/actions/usage") = load("../src/app/actions/usage.ts");
const usageRules: typeof import("../src/lib/usage") = load("../src/lib/usage.ts");
loader._load = realLoad;

type Mode = import("../src/ui/types").Mode;
type Action = import("../src/games/types").Action;
type GameModule<S, A extends Action> = import("../src/games/types").GameModule<S, A>;
type EstimateResponse<V> = import("../src/games/estimate-views").EstimateResponse<V>;
type EstimateViewBase = import("../src/games/estimate-views").EstimateViewBase;
type FlagMixerState = import("../src/lib/game-logic/flag-mixer/rules").FlagMixerState;
type MixerView = import("../src/lib/game-logic/flag-mixer/view").MixerView;
type MixerAction = import("../src/games/flag-mixer/codec").MixerAction;
type SizeUpState = import("../src/lib/game-logic/size-up/rules").SizeUpState;
type SizeUpView = import("../src/lib/game-logic/size-up/view").SizeUpView;
type SizeUpAction = import("../src/games/size-up/codec").SizeUpAction;
type NoScriptProps = Parameters<typeof import("../src/features/play/no-script-game").NoScriptGame>[0];

let checks = 0;
function check(ok: unknown, what: string): void { assert.ok(ok, what); checks++; }
function same<T>(actual: T, expected: T, what: string): void { assert.deepStrictEqual(actual, expected, what); checks++; }
async function rejects(run: () => Promise<unknown>, message: string, what: string): Promise<void> {
  await assert.rejects(run, (error: unknown) => error instanceof Error && error.message === message, what);
  checks++;
}

// ── what a game brings to the protocol sections ────────────────────────────────────────────

/** The answer of one round in every form it could take in a response. */
interface Truth {
  /** A number anywhere in a response, outside the paths `publicNumber` names, that equals one of these is the answer. */
  numbers: number[];
  /** No string of a response and no stretch of its JSON text may contain one of these. */
  spellings: string[];
  /**
   * Texts that count only as a whole, searched in every string of a response and in the markup: an area as
   * the game prints it, where "1 million km²" is no part of "17.1 million km²".
   */
  tokens?: string[];
  /** As `tokens`, but searched in the strings of a response only: in markup they could not be told from a coordinate. */
  textTokens?: string[];
}

interface GameCase<S, A extends Action, V extends EstimateViewBase> {
  slug: string;
  rounds: number;
  /** The game module as the registry knows it. */
  base: GameModule<S, A>;
  sessionModule(mode: Mode, dateKey: string, edition: string, archived?: boolean): Promise<GameModule<S, A>>;
  /** False while the game still plays in the browser: then the seed door is still open for it and is not asserted. */
  serverOnly: boolean;
  /** The projector of the session layer: the only shape that leaves the server. */
  project(state: S): V;
  commit(input: { sessionToken: string; revision: number; action: A }): Promise<EstimateResponse<V>>;
  startPractice(): Promise<EstimateResponse<V>>;
  next: A;
  /** A lock for the open round: variant 0 is the best answer the control can hold, 1 the untouched opening, others any position. */
  lock(state: S, variant: number): A;
  /** A lock with keys a client might add to it. */
  padded(lock: A): unknown;
  /** The round on the table. */
  current(state: S): number;
  truth(state: S, round: number): Truth;
  /** iso3 codes and display names of the countries of one round. */
  codes(state: S, round: number): string[];
  names(state: S, round: number): string[];
  /**
   * Paths where a number is public by the view's own rules: a colour that is on screen, the answer
   * of a locked round, or a number of the board's structure (a position, a slider value, points).
   * An answer of another round that happens to equal one of them is a coincidence; section 8 proves
   * that none of these fields moves with the answer before the lock.
   */
  publicNumber(path: string): boolean;
  /** Strings that are checked against the data file instead of being searched (a flag template). */
  opaque(path: string): boolean;
  /** The field-by-field allow-list of one phase. Throws. */
  assertView(view: V, phase: Phase, what: string): void;
  /** The committed guess a reveal shows, for "both replies show the same committed guess". */
  guessOf(view: V): unknown;
  /** The country a view names for its round on screen. */
  shownName(view: V): string;
  points(state: S): (number | null)[];
  weights: readonly number[];
  maxScore: number;
  payloadKeys: string[];
  shapeError(scoreRaw: number, scoreMax: number, resultJson: Record<string, unknown>): string | null;
  /** iso3 of every country on a board, for the practice exclusion. */
  countries(state: S): string[];
  /** The same state with another answer in `round` and nothing else changed. */
  twin(state: S, round: number): S;
  /** Actions that must be refused while a round is open, and while a reveal is up. */
  junkOpen(state: S): { what: string; action: unknown }[];
  junkReveal(state: S): { what: string; action: unknown }[];
  /** The real board and the real form without JavaScript, as the markup a server render makes of a view. */
  render(view: V): { what: string; html: string }[];
  /**
   * A lock made with the form without JavaScript: the control a player sets, the value they set it to
   * (variant as in `lock`: 0 is the best answer the control can hold) and the lock the server has to
   * make of that value.
   */
  formLock(state: S, variant: number): { control: string; value: string; lock: A };
  /**
   * True when the form's control can hold every value the board's can (a colour picker against three sliders).
   * Then the form's best answer is the board's. A select of 21 sizes against a slider of 201 cannot; how close
   * its best answer comes is asserted with the game.
   */
  formHoldsEveryAnswer: boolean;
  /** The prop under which the play page hands this game's view to its <noscript> block. */
  noScriptProps(view: V): Partial<NoScriptProps>;
  /**
   * True when the board and the form both write element ids for some views. Without script both are
   * in one document (the board is only hidden), so their ids must differ; the check then also proves
   * that it met views where both had ids to compare.
   */
  bothWriteIds: boolean;
  /**
   * What a view puts on screen by its own rules, as text: a drawing that is painted as it is (a flag
   * template, an outline path) and the spellings of what the round shows (the other colours of the flag).
   * An answer of a later round that equals one of them is on screen for that reason and not as the answer.
   */
  shown(view: V): string[];
  /**
   * What a game can say of its own about the markup of an open view: that a control and a drawing stand
   * where the view puts them and nowhere else. `pieces` is `render(view)`.
   */
  proveOpen?(view: V, pieces: { what: string; html: string }[], what: string): void;
  /** The line the form's list of a finished board has for one round, where the game can say it whole. */
  finishedLine?(state: S, round: number): string;
}

interface Leaf { path: string; value: unknown }
function leaves(value: unknown, path = "", out: Leaf[] = []): Leaf[] {
  if (Array.isArray(value)) value.forEach((item, i) => leaves(item, `${path}[${i}]`, out));
  else if (value && typeof value === "object") for (const [key, item] of Object.entries(value)) leaves(item, path ? `${path}.${key}` : key, out);
  else out.push({ path, value });
  return out;
}

const range = (from: number, to: number): number[] => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);
let coincidences = 0;
/** A text as a whole: not the end of a longer number and not the start of one. */
/**
 * Is a country named in a text? A no-break space reads as the space it prints, so a name whose article is held to it
 * ("the Republic of the Congo" in a sentence of the board) is found like any other.
 */
const namedIn = (text: string, name: string, whole: boolean): boolean => {
  const plain = text.replace(/\u00a0/g, " ");
  return whole ? plain === name : plain.includes(name);
};
const wholeToken = (text: string, token: string): boolean => new RegExp(`(?<![\\d.,])${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\d|[.,]\\d)`).test(text);

/**
 * Searches one response for everything it may not hold. `unlocked` are the rounds whose answer
 * is still secret, `unnamed` the rounds whose country is not on screen yet. While a board is
 * running no response holds an iso3 code or the seed at all.
 */
function assertNoTruth<S, A extends Action, V extends EstimateViewBase>(c: GameCase<S, A, V>, response: unknown, state: S, seed: number, unlocked: readonly number[], unnamed: readonly number[], what: string): void {
  const all = leaves(response);
  const text = JSON.stringify(response);
  const strings = all.filter((leaf): leaf is { path: string; value: string } => typeof leaf.value === "string" && !/(^|\.)sessionToken$/.test(leaf.path) && !c.opaque(leaf.path));
  const lockedTokens = new Set(range(0, c.rounds).filter((round) => !unlocked.includes(round)).flatMap((round) => c.truth(state, round).tokens ?? []));
  for (const round of unlocked) {
    const truth = c.truth(state, round);
    for (const leaf of all) {
      if (typeof leaf.value !== "number" || !truth.numbers.includes(leaf.value)) continue;
      if (c.publicNumber(leaf.path)) coincidences++;
      else assert.fail(`${what}: the answer of round ${round + 1} is at ${leaf.path}`);
    }
    for (const spelling of truth.spellings) {
      if (text.includes(spelling)) assert.fail(`${what}: the response spells the answer of round ${round + 1} as ${spelling}`);
    }
    for (const token of truth.tokens ?? []) {
      for (const leaf of strings) {
        if (!wholeToken(leaf.value, token)) continue;
        // Two answers can read alike ("1.1 million km²" twice): the text of a round that is locked is on the page for that round.
        if (lockedTokens.has(token)) coincidences++;
        else assert.fail(`${what}: the answer of round ${round + 1} is spelled ${token} at ${leaf.path}`);
      }
    }
    for (const token of truth.textTokens ?? []) {
      for (const leaf of strings) if (wholeToken(leaf.value, token)) assert.fail(`${what}: the answer of round ${round + 1} is spelled ${token} at ${leaf.path}`);
    }
  }
  for (const leaf of all) if (typeof leaf.value === "number" && leaf.value === seed) assert.fail(`${what}: the seed is at ${leaf.path}`);
  if (seed >= 100_000) for (const leaf of strings) if (leaf.value.includes(String(seed))) assert.fail(`${what}: the seed is spelled at ${leaf.path}`);
  for (const round of range(0, c.rounds)) {
    for (const code of c.codes(state, round)) {
      for (const leaf of strings) if (leaf.value.includes(code)) assert.fail(`${what}: the code ${code} of round ${round + 1} is at ${leaf.path}`);
    }
  }
  const onScreen = range(0, c.rounds).filter((round) => !unnamed.includes(round)).flatMap((round) => c.names(state, round));
  for (const round of unnamed) {
    for (const name of c.names(state, round)) {
      // "Niger" inside "Nigeria": a name that is part of one on screen can only be told apart as a whole value.
      const partOfPublic = onScreen.some((shown) => shown.includes(name));
      for (const leaf of strings) {
        if (namedIn(leaf.value, name, partOfPublic)) assert.fail(`${what}: round ${round + 1} is named at ${leaf.path}`);
      }
    }
  }
  checks++;
}

/** The token is the encrypted ticket: nothing of the board is readable in it. */
function assertOpaqueToken<S, A extends Action, V extends EstimateViewBase>(c: GameCase<S, A, V>, token: string, state: S, seed: number, what: string): void {
  const parts = token.split(".");
  check(parts.length === 4 && parts[0] === "v1" && token.length <= 2000, `${what}: the token is a sealed ticket`);
  const clear = [token, ...parts.slice(1).map((part) => Buffer.from(part, "base64url").toString("latin1"))];
  const needles = ['"seed"', '"slug"', c.slug, ...(seed >= 100_000 ? [String(seed)] : []), ...range(0, c.rounds).flatMap((round) => c.names(state, round)).filter((name) => name.length >= 6)];
  check(clear.every((part) => needles.every((needle) => !part.includes(needle))), `${what}: the token holds no seed and no country in clear`);
  const ticket = identity.readRunTicket(token);
  check(ticket && ticket.slug === c.slug && ticket.seed === seed, `${what}: and the server reads its own ticket`);
}

function runRows(slug: string): Row[] { return tables.countrivo_runs.filter((row) => row.game_slug === slug); }
function boardRows(slug: string): Row[] { return tables.countrivo_boards.filter((row) => row.game_slug === slug); }
function newDevice(): void { jar.clear(); }
/** Every action of one whole board from its first open round: a lock and a next per round. */
function wholeBoard<S, A extends Action, V extends EstimateViewBase>(c: GameCase<S, A, V>, start: S): A[] {
  const moves: A[] = [];
  let state = start;
  for (let round = 0; round < c.rounds; round++) {
    const lock = c.lock(state, round % 3);
    state = c.base.reduce(c.base.reduce(state, lock), c.next);
    moves.push(lock, c.next);
  }
  return moves;
}
function seedOf(token: string): number {
  const ticket = identity.readRunTicket(token);
  if (!ticket) throw new Error("the check could not read a ticket it was handed");
  return ticket.seed;
}
function dayBefore(dateKey: string): string {
  return new Date(Date.parse(`${dateKey}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
}
/** Sends anything as an action, the way a request would: the action is typed by the caller, not by the wire. */
function send<S, A extends Action, V extends EstimateViewBase>(c: GameCase<S, A, V>, sessionToken: string, revision: number, action: unknown): Promise<EstimateResponse<V>> {
  return Reflect.apply(c.commit, null, [{ sessionToken, revision, action }]);
}

const STARTED = "2026-12-21T09:00:00.000Z";

// ── the protocol sections, once for every game ───────────────────────────────────────────────

async function protocol<S, A extends Action, V extends EstimateViewBase & { nextView?: V }>(c: GameCase<S, A, V>): Promise<void> {
  const today = getTodayDateKey();
  const dailySeed = identity.dailyBoardSeed(c.slug, today, EDITION);
  const dailyState = (): S => c.base.create(dailySeed, "daily", today);
  const all = range(0, c.rounds);
  const prepareDaily = async () => gameSessions.prepareGameSession(await c.sessionModule("daily", today, EDITION), c.project, { slug: c.slug, mode: "daily", dateKey: today, edition: EDITION, seed: dailySeed, startedAt: STARTED });
  const practiceState = async (token: string): Promise<S> => (await c.sessionModule("practice", today, EDITION)).create(seedOf(token), "practice", today);

  // 1. prepare, daily
  tables.countrivo_runs.length = 0;
  tables.countrivo_boards.length = 0;
  newDevice();
  const first = await prepareDaily();
  check(first.success && first.revision === 0 && first.run === undefined && !first.reset, `${c.slug} daily: a fresh board at revision 0`);
  c.assertView(first.view, "open", `${c.slug} daily, first view`);
  assertNoTruth(c, first, dailyState(), dailySeed, all, all.slice(1), `${c.slug} daily, first response`);
  assertOpaqueToken(c, first.sessionToken, dailyState(), dailySeed, `${c.slug} daily`);
  same(boardRows(c.slug).length, 1, `${c.slug} daily: one board row`);
  same(boardRows(c.slug)[0].public_board, stored(first.view), `${c.slug} daily: the stored public board is the first view`);
  same(boardRows(c.slug)[0].solution, stored(dailyState()), `${c.slug} daily: the stored solution is the state dealt from the day's secret seed`);
  same(boardRows(c.slug)[0].seed, dailySeed, `${c.slug} daily: the board row keeps its seed on the server`);
  const again = await prepareDaily();
  same(again.view, first.view, `${c.slug} daily: a second prepare returns the same board`);
  same(boardRows(c.slug).length, 1, `${c.slug} daily: and adds no board row`);
  same(runRows(c.slug).length, 0, `${c.slug} daily: opening a board stores no run`);

  // 2. prepare, practice
  tables.countrivo_runs.length = 0;
  tables.countrivo_boards.length = 0;
  newDevice();
  const before = writes;
  const practice = await c.startPractice();
  const practiceBoard = await practiceState(practice.sessionToken);
  check(practice.success && practice.revision === 0 && practice.run === undefined && !practice.reset, `${c.slug} practice: a fresh board at revision 0`);
  c.assertView(practice.view, "open", `${c.slug} practice, first view`);
  same(practice.view, c.project(practiceBoard), `${c.slug} practice: the first view is the board of the ticket's seed`);
  assertNoTruth(c, practice, practiceBoard, seedOf(practice.sessionToken), all, all.slice(1), `${c.slug} practice, first response`);
  assertOpaqueToken(c, practice.sessionToken, practiceBoard, seedOf(practice.sessionToken), `${c.slug} practice`);
  check(runRows(c.slug).length === 0 && boardRows(c.slug).length === 0 && writes === before, `${c.slug} practice: nothing is written before the first move`);

  // 3. a whole board, daily and practice
  for (const mode of ["daily", "practice"] as const) {
    tables.countrivo_runs.length = 0;
    tables.countrivo_boards.length = 0;
    newDevice();
    const opened = mode === "daily" ? await prepareDaily() : await c.startPractice();
    const seed = seedOf(opened.sessionToken);
    let state = mode === "daily" ? dailyState() : await practiceState(opened.sessionToken);
    let token = opened.sessionToken;
    let revision = 0;
    let lastView = opened.view;
    for (const round of all) {
      const what = `${c.slug} ${mode}, round ${round + 1}`;
      const action = c.lock(state, round);
      const reveal = await c.commit({ sessionToken: token, revision, action });
      state = c.base.reduce(state, action);
      check(reveal.success && reveal.revision === revision + 1 && reveal.error === undefined, `${what}: the lock is committed once`);
      c.assertView(reveal.view, "reveal", `${what}, reveal`);
      same(reveal.view, c.project(state), `${what}: the reveal is the pure engine's result for the committed guess`);
      check(c.points(state)[round] !== null, `${what}: the round is scored`);
      const last = round + 1 >= c.rounds;
      check(last ? reveal.view.nextView === undefined : reveal.view.nextView !== undefined, `${what}: the next round travels with every reveal but the last`);
      // The reveal names this round and the next; the answers of the next and all later rounds stay out.
      assertNoTruth(c, reveal, state, seed, all.slice(round + 1), all.slice(round + 2), `${what}, reveal response`);
      if (reveal.view.nextView) {
        c.assertView(reveal.view.nextView, "open", `${what}, nextView`);
        assertNoTruth(c, reveal.view.nextView, state, seed, all.slice(round + 1), all.slice(round + 2), `${what}, nextView`);
      }
      if (mode === "daily" && round === 1) {
        // A reload in the reveal: the page prepares the session again and gets the committed reveal.
        const reloaded = await prepareDaily();
        check(reloaded.success && reloaded.revision === reveal.revision, `${what}: a reload resumes at the committed revision`);
        same(reloaded.view, reveal.view, `${what}: and shows the same reveal`);
        assertNoTruth(c, reloaded, state, seed, all.slice(round + 1), all.slice(round + 2), `${what}, reloaded reveal`);
      }
      token = reveal.sessionToken;
      revision = reveal.revision;
      const moved = await c.commit({ sessionToken: token, revision, action: c.next });
      state = c.base.reduce(state, c.next);
      check(moved.success && moved.revision === revision + 1, `${what}: next is committed once`);
      same(moved.view, c.project(state), `${what}: next shows the engine's state`);
      if (last) {
        c.assertView(moved.view, "results", `${what}, result`);
        const row = runRows(c.slug)[0];
        const total = c.points(state).reduce<number>((sum, p, i) => sum + (p ?? 0) * (c.weights[i] ?? 1), 0);
        check(moved.run && moved.run.gameSlug === c.slug && moved.run.mode === mode && moved.run.scoreRaw === total && moved.run.scoreMax === c.maxScore, `${what}: the reply carries the saved run`);
        check(runRows(c.slug).length === 1 && row.status === "complete" && row.score_raw === total && row.score_max === c.maxScore && row.score_sort_value === total && row.revision === c.rounds * 2, `${what}: the row is complete and its score is the weighted sum`);
        same(row.score_display, `${total} of ${c.maxScore}`, `${what}: the score reads N of the maximum`);
        const json = row.result_json;
        if (!json || typeof json !== "object" || Array.isArray(json)) throw new Error(`${what}: no result was stored`);
        same(Object.keys(json), c.payloadKeys, `${what}: the stored result has the expected keys`);
        same(c.shapeError(total, c.maxScore, { ...json }), null, `${what}: the stored result passes the shape validator`);
        check(mode === "practice" || boardRows(c.slug).length === 1, `${what}: still one board row`);
        if (mode === "daily") {
          // A second visit the same day: the finished board with the saved run.
          const lockout = await prepareDaily();
          check(lockout.success && lockout.run?.scoreRaw === total && lockout.revision === c.rounds * 2, `${what}: a later visit shows the saved run`);
          same(lockout.view, moved.view, `${what}: and the finished board`);
          // A move after the end changes nothing.
          const late = await c.commit({ sessionToken: lockout.sessionToken, revision: lockout.revision, action: c.lock(dailyState(), 0) });
          check(late.success && late.revision === c.rounds * 2 && runRows(c.slug)[0].revision === c.rounds * 2, `${what}: a move on a finished board returns the finished board`);
          same(late.view, moved.view, `${what}: unchanged`);
        }
      } else {
        c.assertView(moved.view, "open", `${what}, next open round`);
        same(moved.view, reveal.view.nextView, `${what}: the open round is the nextView that came before`);
        assertNoTruth(c, moved, state, seed, all.slice(round + 1), all.slice(round + 2), `${what}, next response`);
        if (mode === "daily" && round === 0) {
          const reloaded = await prepareDaily();
          same(reloaded.view, moved.view, `${what}: a reload in the open round shows that round, unlocked`);
          check(reloaded.revision === moved.revision, `${what}: at the committed revision`);
        }
      }
      token = moved.sessionToken;
      revision = moved.revision;
      lastView = moved.view;
    }
    check(lastView.phase === "results" && lastView.history.length === c.rounds, `${c.slug} ${mode}: the board ends in its results with every round in the history`);
  }

  // 4. exactly once
  for (const mode of ["daily", "practice"] as const) {
    tables.countrivo_runs.length = 0;
    tables.countrivo_boards.length = 0;
    newDevice();
    // A browser that already carries its device cookie, as every browser does after its first action. (Two first
    // actions of a brand-new browser at once would each mint a device; that is the cookie's rule, not the session's.)
    await identity.ensureDeviceId();
    const opened = mode === "daily" ? await prepareDaily() : await c.startPractice();
    const fresh = mode === "daily" ? dailyState() : await practiceState(opened.sessionToken);
    const what = `${c.slug} ${mode}, exactly once`;
    // Two different locks at once on a board without a row: one insert wins.
    const [a, b] = await Promise.all([
      c.commit({ sessionToken: opened.sessionToken, revision: 0, action: c.lock(fresh, 0) }),
      c.commit({ sessionToken: opened.sessionToken, revision: 0, action: c.lock(fresh, 2) }),
    ]);
    check(a.success && b.success && a.revision === 1 && b.revision === 1, `${what}: two first moves at once both answer the committed revision`);
    same(c.guessOf(a.view), c.guessOf(b.view), `${what}: and show the same committed guess`);
    same(a.view, b.view, `${what}: the same reveal`);
    same(runRows(c.slug).length, 1, `${what}: one row`);
    same(c.base.codec.dec(String(runRows(c.slug)[0].action_log)).length, 1, `${what}: one action`);
    const committed = c.base.codec.dec(String(runRows(c.slug)[0].action_log))[0];
    const state = c.base.reduce(fresh, committed);
    same(a.view, c.project(state), `${what}: the reveal of the move that was stored`);
    // The same lock again at the old revision, and a different one: the committed reveal, nothing written.
    const log = runRows(c.slug)[0].action_log;
    const writesBefore = writes;
    for (const variant of [0, 1, 2, 3]) {
      const repeat = await c.commit({ sessionToken: opened.sessionToken, revision: 0, action: c.lock(fresh, variant) });
      check(repeat.success && repeat.revision === 1, `${what}: a lock at the old revision is answered as stale`);
      same(repeat.view, a.view, `${what}: with the first lock's reveal`);
    }
    // A revision from the future, with the old and with the current ticket.
    for (const ticket of [opened.sessionToken, a.sessionToken]) {
      const future = await c.commit({ sessionToken: ticket, revision: 7, action: c.next });
      check(future.success && future.revision === 1, `${what}: a revision from the future gets the committed state`);
      same(future.view, a.view, `${what}: unchanged`);
    }
    check(writes === writesBefore && runRows(c.slug)[0].action_log === log && runRows(c.slug)[0].revision === 1, `${what}: none of them wrote anything`);
    // Two nexts at once through the ticket's cursor: one update wins, both show the next round.
    const [n1, n2] = await Promise.all([
      c.commit({ sessionToken: a.sessionToken, revision: 1, action: c.next }),
      c.commit({ sessionToken: a.sessionToken, revision: 1, action: c.next }),
    ]);
    check(n1.success && n2.success && n1.revision === 2 && n2.revision === 2, `${what}: two nexts at once both answer the next revision`);
    same(n1.view, n2.view, `${what}: with the same open round`);
    same(n1.view, a.view.nextView, `${what}: the round the reveal announced`);
    same(c.base.codec.dec(String(runRows(c.slug)[0].action_log)).length, 2, `${what}: the log holds one lock and one next`);
    // The retry of a lock whose reply was lost: stale by one, the committed reveal, never a second score.
    const open = c.base.reduce(state, c.next);
    const lock = c.lock(open, 0);
    const locked = await c.commit({ sessionToken: n1.sessionToken, revision: 2, action: lock });
    const retried = await c.commit({ sessionToken: n1.sessionToken, revision: 2, action: lock });
    check(locked.success && retried.success && locked.revision === 3 && retried.revision === 3, `${what}: a retried lock is answered at the committed revision`);
    same(retried.view, locked.view, `${what}: with the committed reveal`);
    same(c.base.codec.dec(String(runRows(c.slug)[0].action_log)).length, 3, `${what}: and is in the log once`);
    // A stale next (the reveal is still up for a tab that missed the lock): the committed reveal.
    const staleNext = await c.commit({ sessionToken: a.sessionToken, revision: 1, action: c.next });
    same(staleNext.view, locked.view, `${what}: a next at an old revision gets the committed reveal`);
    check(runRows(c.slug).length === 1 && runRows(c.slug)[0].revision === 3, `${what}: still one row at revision 3`);
    // Another browser with this ticket has no part in the run: the first open view, nothing of the board in play.
    const owner = new Map(jar);
    newDevice();
    const foreign = await c.commit({ sessionToken: a.sessionToken, revision: 1, action: c.next });
    check(!foreign.success && foreign.revision === 0 && foreign.error === "Couldn't save this move. Try again." && !("closed" in foreign), `${what}: a ticket on another device is not a session`);
    c.assertView(foreign.view, "open", `${what}, the reply to another device`);
    same(foreign.view, c.project(fresh), `${what}: that reply carries the first open view, not the committed board`);
    assertNoTruth(c, foreign, fresh, seedOf(opened.sessionToken), all, all.slice(1), `${what}, the reply to another device`);
    jar.clear();
    for (const [name, value] of owner) jar.set(name, value);
    check(runRows(c.slug).length === 1 && runRows(c.slug)[0].revision === 3, `${what}: and the run is untouched`);
  }

  // 5. points are the server's
  for (const mode of ["daily", "practice"] as const) {
    tables.countrivo_runs.length = 0;
    tables.countrivo_boards.length = 0;
    newDevice();
    const opened = mode === "daily" ? await prepareDaily() : await c.startPractice();
    const fresh = mode === "daily" ? dailyState() : await practiceState(opened.sessionToken);
    const what = `${c.slug} ${mode}, junk`;
    let token = opened.sessionToken;
    for (const junk of c.junkOpen(fresh)) {
      const reply = await send(c, token, 0, junk.action);
      check(!reply.success && reply.error === "Choose a valid move." && reply.revision === 0 && !("closed" in reply), `${what}: ${junk.what} is refused while a round is open`);
      same(reply.view, opened.view, `${what}: ${junk.what} leaves the view as it was`);
      token = reply.sessionToken;
    }
    // An invalid first move leaves an empty run row behind, as for every server-owned game; it holds no move.
    check(runRows(c.slug).length === 1 && runRows(c.slug)[0].action_log === "" && runRows(c.slug)[0].revision === 0 && runRows(c.slug)[0].status === "open", `${what}: nothing was stored but the empty run`);
    const lock = c.lock(fresh, 2);
    const reveal = await send(c, token, 0, c.padded(lock));
    const state = c.base.reduce(fresh, lock);
    check(reveal.success && reveal.revision === 1, `${what}: a lock with extra keys is a lock`);
    same(reveal.view, c.project(state), `${what}: scored by the engine, whatever the request claimed`);
    same(runRows(c.slug)[0].action_log, c.base.codec.enc([lock]), `${what}: and stored as the plain action`);
    for (const junk of c.junkReveal(state)) {
      const reply = await send(c, reveal.sessionToken, 1, junk.action);
      check(!reply.success && reply.error === "Choose a valid move." && reply.revision === 1 && !("closed" in reply), `${what}: ${junk.what} is refused during a reveal`);
      same(reply.view, reveal.view, `${what}: ${junk.what} leaves the reveal as it was`);
    }
    check(runRows(c.slug).length === 1 && runRows(c.slug)[0].action_log === c.base.codec.enc([lock]) && runRows(c.slug)[0].revision === 1, `${what}: the stored log is unchanged`);
  }
  // A token of another game, a forged one and one that is too long are no session at all.
  const stranger = identity.createRunTicket({ slug: "pinpoint", mode: "practice", dateKey: today, edition: EDITION, seed: 1, startedAt: STARTED });
  for (const token of [stranger, "v1.AAAA.BBBB.CCCC", "", "x".repeat(2100)]) {
    await rejects(() => send(c, token, 0, c.next), "Invalid session", `${c.slug}: a foreign or forged token is refused`);
  }
  for (const input of [null, undefined, {}, { sessionToken: 7, revision: 0 }, { sessionToken: stranger, revision: "0" }, { sessionToken: stranger, revision: -1 }, { sessionToken: stranger, revision: 0.5 }]) {
    await rejects(() => Reflect.apply(c.commit, null, [input]), "Invalid session", `${c.slug}: a malformed request is refused`);
  }
  // The seed door. The action that deals a practice seed to the browser answers for the games that play there and
  // for no other: a script that asks for this game's seed gets none, and a self-played log of it is no result.
  if (c.serverOnly) {
    newDevice();
    const before = writes;
    await rejects(() => localGames.beginPracticeRun(c.slug), "Unknown practice game", `${c.slug}: no practice seed is handed out for a board the server owns`);
    const forged = identity.readRunTicket(identity.createRunTicket({ slug: c.slug, mode: "practice", dateKey: today, edition: EDITION, seed: 7, startedAt: STARTED }));
    check(forged !== null, `${c.slug}: a ticket of its own secret reads back (the control of the next line)`);
    if (forged) {
      const log = c.base.codec.enc(wholeBoard(c, c.base.create(7, "practice", today)));
      assert.throws(() => replays.replaySubmission(forged, log), `${c.slug}: a self-played log is not replayed into a result`);
      checks++;
      const submitted = await localGames.submitAnonymousRun({ ticket: identity.createRunTicket({ slug: c.slug, mode: "practice", dateKey: today, edition: EDITION, seed: 7, startedAt: STARTED }), log });
      same(submitted, { success: false, error: "server_session_required" }, `${c.slug}: and the action that saved such logs sends it to the session layer`);
    }
    check(writes === before, `${c.slug}: none of this wrote a row`);
    // The games that do play in the browser still get their seed.
    const local = await localGames.beginPracticeRun("speed-flags");
    check(Number.isInteger(local.seed) && local.seed >= 0 && typeof local.ticket === "string" && identity.readRunTicket(local.ticket)?.slug === "speed-flags", `${c.slug}: the seed door still answers for Speed Flags`);
    await rejects(() => localGames.beginPracticeRun("pinpoint"), "Unknown practice game", `${c.slug}: and for no other server-run game`);
    await rejects(() => localGames.beginPracticeRun("no-such-game"), "Unknown practice game", `${c.slug}: nor for an unknown slug`);
  }

  // 6. snapshots, archive, closed day
  tables.countrivo_runs.length = 0;
  tables.countrivo_boards.length = 0;
  newDevice();
  for (let i = 0; i < 4; i += 1) await prepareDaily();
  same(boardRows(c.slug).length, 1, `${c.slug}: one board row however often the day is prepared`);
  const yesterday = dayBefore(today);
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  for (const dateKey of [today, tomorrow]) {
    await rejects(async () => gameSessions.prepareGameSession(await c.sessionModule("practice", dateKey, EDITION, true), c.project, { slug: c.slug, mode: "practice", dateKey, edition: EDITION, seed: 1, startedAt: STARTED, archived: true }),
      "Archived board not found", `${c.slug}: an archive of ${dateKey === today ? "today" : "tomorrow"} is refused`);
  }
  await rejects(async () => gameSessions.prepareGameSession(await c.sessionModule("practice", yesterday, EDITION, true), c.project, { slug: c.slug, mode: "practice", dateKey: yesterday, edition: EDITION, seed: 1, startedAt: STARTED, archived: true }),
    "Archived board not found", `${c.slug}: an archive without a stored board is refused`);
  {
    // (a) two rounds of today's daily, then an admin reroll: the third lock meets a closed board.
    const what = `${c.slug}, closed by a reroll`;
    const opened = await prepareDaily();
    let state = dailyState();
    let token = opened.sessionToken;
    let revision = 0;
    for (const round of [0, 1]) {
      const reveal = await c.commit({ sessionToken: token, revision, action: c.lock(state, round) });
      state = c.base.reduce(state, c.lock(state, round));
      const moved = await c.commit({ sessionToken: reveal.sessionToken, revision: reveal.revision, action: c.next });
      state = c.base.reduce(state, c.next);
      token = moved.sessionToken;
      revision = moved.revision;
    }
    same(revision, 4, `${what}: two rounds are four moves`);
    const config = tables.countrivo_config.find((row) => row.key === "daily_edition");
    if (!config) throw new Error("no edition in the check's config");
    config.value = "offline-edition-rerolled";
    const writesBefore = writes;
    const closed = await c.commit({ sessionToken: token, revision, action: c.lock(state, 0) });
    check(!closed.success && closed.closed === true && closed.error === "This daily board has closed. Play today's board." && closed.revision === 0 && closed.sessionToken === token && closed.run === undefined, `${what}: the reply says closed, in a field`);
    c.assertView(closed.view, "open", `${what}, the closed reply`);
    same(closed.view, c.project(dailyState()), `${what}: its view is the open first round of the old board, not the committed one`);
    assertNoTruth(c, closed, dailyState(), dailySeed, all, all.slice(1), `${what}, the closed reply`);
    check(writes === writesBefore && runRows(c.slug).length === 1 && runRows(c.slug)[0].revision === 4 && runRows(c.slug)[0].status === "open", `${what}: nothing was written, the old run stands at revision 4`);
    const closedNext = await c.commit({ sessionToken: token, revision, action: c.next });
    check(!closedNext.success && closedNext.closed === true && closedNext.revision === 0, `${what}: every later move of the old board gets the same answer`);
    config.value = EDITION;
    // (c) a failed reply on an open day carries no `closed`.
    const junk = await send(c, token, revision, c.junkOpen(state)[0].action);
    check(!junk.success && junk.error === "Choose a valid move." && !("closed" in junk) && junk.revision === 4, `${what}: a refused move on an open day is not a closed day`);
  }
  {
    // (b) a daily of yesterday: its first lock meets a closed board. The prepare stores yesterday's snapshot.
    const what = `${c.slug}, closed by midnight`;
    tables.countrivo_runs.length = 0;
    newDevice();
    const seed = identity.dailyBoardSeed(c.slug, yesterday, EDITION);
    const old = c.base.create(seed, "daily", yesterday);
    const opened = await gameSessions.prepareGameSession(await c.sessionModule("daily", yesterday, EDITION), c.project, { slug: c.slug, mode: "daily", dateKey: yesterday, edition: EDITION, seed, startedAt: STARTED });
    const writesBefore = writes;
    const closed = await c.commit({ sessionToken: opened.sessionToken, revision: 0, action: c.lock(old, 0) });
    check(!closed.success && closed.closed === true && closed.error === "This daily board has closed. Play today's board." && closed.revision === 0, `${what}: the first lock of yesterday's board is refused as closed`);
    same(closed.view, c.project(old), `${what}: with the open first round of that board`);
    assertNoTruth(c, closed, old, seed, all, all.slice(1), `${what}, the closed reply`);
    check(writes === writesBefore && runRows(c.slug).length === 0, `${what}: no run was stored`);

    // The archive: yesterday's stored board as practice, scored against the frozen state and never dealt again.
    const sealed: GameModule<S, A> = { ...c.base, create() { throw new Error("an archived board was dealt again"); } };
    const archived = await gameSessions.prepareGameSession(sealed, c.project, { slug: c.slug, mode: "practice", dateKey: yesterday, edition: EDITION, seed: 4242, startedAt: STARTED, archived: true });
    const ticket = identity.readRunTicket(archived.sessionToken);
    check(archived.success && archived.revision === 0 && ticket?.mode === "practice" && ticket.archived === true && ticket.dateKey === yesterday, `${c.slug} archive: yesterday's board opens as practice`);
    same(archived.view, c.project(old), `${c.slug} archive: it is the stored board`);
    c.assertView(archived.view, "open", `${c.slug} archive, first view`);
    const lock = c.lock(old, 0);
    const reveal = await gameSessions.commitGameSession(sealed, c.project, { sessionToken: archived.sessionToken, revision: 0, action: lock });
    check(reveal.success && reveal.revision === 1, `${c.slug} archive: a lock is committed`);
    same(reveal.view, c.project(c.base.reduce(old, lock)), `${c.slug} archive: and scored against the frozen state`);
    const moved = await c.commit({ sessionToken: reveal.sessionToken, revision: 1, action: c.next });
    check(moved.success && moved.revision === 2, `${c.slug} archive: the action plays an archived ticket`);
    same(moved.view, c.project(c.base.reduce(c.base.reduce(old, lock), c.next)), `${c.slug} archive: on the same frozen board`);
    check(runRows(c.slug).length === 1 && runRows(c.slug)[0].archived === true && runRows(c.slug)[0].mode === "practice", `${c.slug} archive: the run is a practice run of an archived board`);
  }

  // 7. practice exclusion and determinism
  tables.countrivo_runs.length = 0;
  tables.countrivo_boards.length = 0;
  newDevice();
  const taken = new Set(c.countries(dailyState()));
  check(taken.size >= c.rounds, `${c.slug}: the daily board names ${taken.size} countries`);
  for (let i = 0; i < 300; i += 1) {
    // Half before anyone opened the daily (the set is dealt from the day's seed), half after (it is read from the frozen board).
    if (i === 150) { await prepareDaily(); check(boardRows(c.slug).length === 1, `${c.slug}: the daily board is frozen for the second half`); }
    const board = await c.startPractice();
    const state = await practiceState(board.sessionToken);
    const clash = c.countries(state).filter((code) => taken.has(code));
    if (clash.length) assert.fail(`${c.slug}: practice board ${i} holds ${clash.join(", ")} of today's daily board`);
    if (i % 50 === 0) {
      same(board.view, c.project(state), `${c.slug}: practice board ${i} is the board of its ticket`);
      const reveal = await c.commit({ sessionToken: board.sessionToken, revision: 0, action: c.lock(state, i) });
      check(reveal.success && c.shownName(reveal.view) === c.shownName(board.view), `${c.slug}: the commit rebuilt the same practice board`);
      same(reveal.view, c.project(c.base.reduce(state, c.lock(state, i))), `${c.slug}: and scored it`);
    }
  }
  checks++;
  check(boardRows(c.slug).length === 1, `${c.slug}: practice never stores a board`);
  {
    const what = `${c.slug}, changed content`;
    tables.countrivo_runs.length = 0;
    newDevice();
    const board = await c.startPractice();
    const state = await practiceState(board.sessionToken);
    const practiceModule = await c.sessionModule("practice", today, EDITION);
    check(typeof practiceModule.contentVersion === "number" && Number.isSafeInteger(practiceModule.contentVersion) && practiceModule.contentVersion >= 1, `${what}: the module carries a content version a ticket accepts`);
    same(identity.readRunTicket(board.sessionToken)?.contentVersion, practiceModule.contentVersion, `${what}: and a practice ticket carries it`);
    const changed: GameModule<S, A> = { ...practiceModule, contentVersion: (practiceModule.contentVersion ?? 0) + 1 };
    const writesBefore = writes;
    const reset = await gameSessions.commitGameSession(changed, c.project, { sessionToken: board.sessionToken, revision: 0, action: c.lock(state, 0) });
    check(!reset.success && reset.reset === true && reset.revision === 0 && reset.sessionToken !== board.sessionToken && reset.run === undefined, `${what}: a move on outdated practice content answers with a fresh board`);
    c.assertView(reset.view, "open", `${what}, the fresh board`);
    const freshState = practiceModule.create(seedOf(reset.sessionToken), "practice", today);
    same(reset.view, c.project(freshState), `${what}: dealt from the new ticket's seed with the same exclusions`);
    check(c.countries(freshState).every((code) => !taken.has(code)), `${what}: and without today's daily countries`);
    assertNoTruth(c, reset, freshState, seedOf(reset.sessionToken), all, all.slice(1), `${what}, the reset reply`);
    check(writes === writesBefore, `${what}: nothing was written`);
    // A daily ticket ignores the version: its state is the frozen board.
    const daily = await prepareDaily();
    const dailyModule = await c.sessionModule("daily", today, EDITION);
    const kept = await gameSessions.commitGameSession({ ...dailyModule, contentVersion: (dailyModule.contentVersion ?? 0) + 1 }, c.project, { sessionToken: daily.sessionToken, revision: 0, action: c.lock(dailyState(), 0) });
    check(kept.success && kept.revision === 1 && !kept.reset, `${what}: a daily board is not restarted by a content change`);
  }
}

// ── Flag Mixer ───────────────────────────────────────────────────────────────────────────

const { mixFlags } = mixerData;
const flagByName = new Map(mixFlags.map((flag) => [flag.name, flag]));

const targetAt = (state: FlagMixerState, round: number) => mixerRules.targetOf(state.rounds[round]);
/** A colour in every form a response or a page could print it. */
function spellingsOf([r, g, b]: readonly [number, number, number]): string[] {
  const hex = colour.cssHex([r, g, b]);
  return [`rgb(${r}, ${g}, ${b})`, `rgb(${r},${g},${b})`, hex, hex.toUpperCase(), `[${r},${g},${b}]`];
}

const mixer: GameCase<FlagMixerState, MixerAction, MixerView> = {
  slug: "flag-mixer",
  serverOnly: true,
  rounds: mixerRules.ROUNDS,
  base: mixerModule.gameModule,
  sessionModule: estimate.flagMixerSessionModule,
  project: estimate.flagMixerSessionView,
  commit: actions.commitFlagMixerSession,
  startPractice: actions.startFlagMixerPractice,
  next: { t: "next" },
  lock(state, variant) {
    const round = state.rounds[state.current];
    const mix = variant === 0 ? colour.rgbToHsl(mixerRules.targetOf(round)) : variant === 1 ? round.start
      : { h: (round.start.h + 37 * variant) % 360, s: (round.start.s + 13 * variant) % 101, l: (round.start.l + 7 * variant) % 101 };
    return { t: "lock", h: mix.h, s: mix.s, l: mix.l };
  },
  padded: (lock) => ({ ...lock, points: 100, target: 0xffffff, area: 1, total: 600 }),
  current: (state) => state.current,
  truth(state, round) {
    const target = targetAt(state, round);
    return { numbers: [colour.packRgb(target)], spellings: spellingsOf(target) };
  },
  codes: (state, round) => [state.rounds[round].iso3],
  names: (state, round) => [state.rounds[round].name],
  // The other colours of a flag that is on screen and the targets of locked rounds; and the board's own small
  // numbers, which a dark blue can equal (the packed value of rgb(0, 0, 139) is 139, a hue or a total).
  publicNumber: (path) => /(^|\.)round\.palette\[\d+\]$/.test(path) || /(^|\.)history\[\d+\]\.target$/.test(path) || /(^|\.)round\.target$/.test(path)
    || /(^|\.)(index|total|mixSlot|points|weight|revision)$/.test(path) || /\.(start|guess)\.[hsl]$/.test(path),
  opaque: (path) => /(^|\.)round\.art$/.test(path),
  assertView: (view, phase, what) => assertMixerView(view, phase, what),
  guessOf: (view) => view.round?.guess ?? null,
  shownName: (view) => view.round?.name ?? "",
  points: (state) => state.points,
  weights: mixerRules.ROUND_WEIGHTS,
  maxScore: mixerRules.MAX_SCORE,
  payloadKeys: ["v", "total", "points", "flags", "slots", "families", "guesses", "targets"],
  shapeError: mixerValidate.checkFlagMixerShape,
  countries: (state) => state.rounds.map((round) => round.iso3),
  twin(state, round) {
    const own = state.rounds[round];
    // Another colour of the same family: the shade another flag asks for under the same name.
    const other = mixerEngine.CANDIDATES.map((candidate) => ({ candidate, shade: mixerData.mixFlag(candidate.iso3)?.palette[candidate.slot] }))
      .find(({ candidate, shade }) => candidate.family === own.family && shade !== undefined && !own.palette.includes(shade))?.shade;
    if (other === undefined) throw new Error(`no second ${own.family} for ${own.iso3}`);
    return { ...state, rounds: state.rounds.map((item, i) => (i === round ? { ...item, palette: item.palette.map((entry, slot) => (slot === item.slot ? other : entry)) } : item)) };
  },
  junkOpen: () => [
    { what: "null", action: null },
    { what: "nothing", action: undefined },
    { what: "a string", action: "lock" },
    { what: "a number", action: 42 },
    { what: "a list", action: [{ t: "lock", h: 10, s: 50, l: 50 }] },
    { what: "an empty lock", action: { t: "lock" } },
    { what: "a lock with a fraction", action: { t: "lock", h: 10.5, s: 50, l: 50 } },
    { what: "a lock of numeric strings", action: { t: "lock", h: "10", s: "50", l: "50" } },
    { what: "a lock with NaN", action: { t: "lock", h: Number.NaN, s: 50, l: 50 } },
    { what: "a hue of 360", action: { t: "lock", h: 360, s: 50, l: 50 } },
    { what: "a lightness of 101", action: { t: "lock", h: 10, s: 50, l: 101 } },
    { what: "a negative vividness", action: { t: "lock", h: 10, s: -1, l: 50 } },
    { what: "an unknown action", action: { t: "skip" } },
    { what: "a next while mixing", action: { t: "next" } },
    { what: "500 characters", action: "x".repeat(500) },
    { what: "a tag of 500 characters", action: { t: "x".repeat(500) } },
    { what: "a hue of 500 characters", action: { t: "lock", h: "1".repeat(500), s: 1, l: 1 } },
  ],
  junkReveal: () => [
    { what: "an unknown action (it used to be written as a next)", action: { t: "skip" } },
    { what: "a second lock", action: { t: "lock", h: 10, s: 50, l: 50 } },
    { what: "a lock of numeric strings (it used to be written as numbers)", action: { t: "lock", h: "10", s: "50", l: "50" } },
    { what: "null", action: null },
  ],
  render: (view) => [
    { what: "the board", html: renderToStaticMarkup(createElement(mixerBoard.Board, { view, busy: false, commitBusy: false, act: () => undefined })) },
    { what: "the form without JavaScript", html: renderToStaticMarkup(createElement(mixerNoScript.MixerNoScript, { view })) },
  ],
  formLock(state, variant) {
    const round = state.rounds[state.current];
    // The browser's colour picker answers #rrggbb: the colour of the answer, or any other one.
    const picked = variant === 0 ? mixerRules.targetOf(round)
      : colour.hslToRgb({ h: (round.start.h + 37 * variant) % 360, s: (round.start.s + 13 * variant) % 101, l: (round.start.l + 7 * variant) % 101 });
    const mix = colour.rgbToHsl(picked);
    return { control: "mix", value: colour.cssHex(picked), lock: { t: "lock", h: mix.h, s: mix.s, l: mix.l } };
  },
  formHoldsEveryAnswer: true,
  noScriptProps: (view) => ({ mixer: view }),
  // A template with clip paths or gradients names them by id, once per flag on the page.
  bothWriteIds: true,
  shown: (view) => (view.round ? [view.round.art, ...view.round.palette.filter((entry) => entry >= 0).flatMap((entry) => spellingsOf(colour.unpackRgb(entry)))] : []),
};

// The preconditions of the search: an answer cannot be mistaken for something public.
for (const flag of mixFlags) {
  check(new Set(flag.palette).size === flag.palette.length, `${flag.iso3}: the colour to mix differs from every other colour of its flag`);
  check(mixFlags.every((other) => !flag.name.includes(other.iso3)) && flagByName.get(flag.name) === flag, `${flag.iso3}: no flag name holds a country code, and names are unique`);
}

// ── Size Up ──────────────────────────────────────────────────────────────────────────────

const sizePool = sizeEngine.sizeUpPool();
const sizeEntryOf = new Map(sizeData.sizeUpEntries.map((entry) => [entry.iso3, entry]));
/** An area with thousands separators, the way a sentence prints one under a million. */
const grouped = (area: number): string => String(area).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
/** The digits the stage writes for a scale factor (src/games/size-up/stage.tsx, `fixed`). */
const scaleText = (k: number): string => `scale(${Number(k.toFixed(5))})`;
/** The sizes the form without JavaScript offers: every tenth step. */
const nearestTen = (step: number): number => Math.max(-sizeRules.SLIDER_STEPS, Math.min(sizeRules.SLIDER_STEPS, Math.round(step / 10) * 10));
const exactStep = (state: SizeUpState, round: number): number => sizeRules.truthStep(state.rounds[round].reference.area, state.rounds[round].target.area);
/** The layout of a round's stage for a slider position: from the first country's area and the two boxes, nothing else. */
function layoutAt(state: SizeUpState, round: number, fitStep: number) {
  const { reference, target } = state.rounds[round];
  return sizeRules.stageLayout(reference.area, reference.outline, target.outline, fitStep);
}
/**
 * The second country drawn at its true size, as the stage would write it: in the layout every round opens
 * with, and in the one a reveal pulls back to when the truth is beyond the envelope.
 */
function trueScales(state: SizeUpState, round: number): string[] {
  const k = sizeRules.unitKm(state.rounds[round].target.area);
  return [...new Set([sizeRules.START_STEP, exactStep(state, round)].map((fit) => scaleText(layoutAt(state, round, fit).scale * k)))];
}
/** The factor both outlines of an open round are drawn at: the first country's, which is equal area. */
const openScale = (round: { reference: { area: number; outline: { w: number; h: number } }; target: { outline: { w: number; h: number } } }): string =>
  scaleText(sizeRules.stageLayout(round.reference.area, round.reference.outline, round.target.outline, sizeRules.START_STEP).scale * sizeRules.unitKm(round.reference.area));

const sizeUp: GameCase<SizeUpState, SizeUpAction, SizeUpView> = {
  slug: "size-up",
  serverOnly: true,
  rounds: sizeRules.ROUNDS,
  base: sizeModule.gameModule,
  sessionModule: estimate.sizeUpSessionModule,
  project: estimate.sizeUpSessionView,
  commit: actions.commitSizeUpSession,
  startPractice: actions.startSizeUpPractice,
  next: { t: "next" },
  lock(state, variant) {
    const best = sizeRules.clampStep(exactStep(state, state.current));
    return { t: "lock", s: variant === 0 ? best : variant === 1 ? sizeRules.START_STEP : ((variant * 37) % (2 * sizeRules.SLIDER_STEPS + 1)) - sizeRules.SLIDER_STEPS };
  },
  padded: (lock) => ({ ...lock, points: 100, area: 1, total: 600, truth: { area: 1, slug: "x", fact: "x" }, guess: 0 }),
  current: (state) => state.current,
  truth(state, round) {
    const { reference, target } = state.rounds[round];
    const ratio = target.area / reference.area;
    const step = exactStep(state, round);
    const box = (iso3: string): number[] => { const entry = sizeEntryOf.get(iso3); return entry ? [entry.w, entry.h] : []; };
    const unit = (iso3: string): number[] => { const shape = sizeData.sizeUpShape(iso3); return shape ? [shape.u] : []; };
    return {
      // The area; how the two areas relate and where that is on the slider; and what would turn either outline back into km.
      numbers: [target.area, ratio, 1 / ratio, Number(ratio.toPrecision(4)), Number((1 / ratio).toPrecision(4)), step, Math.round(step), Number(step.toFixed(1)),
        ...unit(target.iso3), ...unit(reference.iso3), ...box(target.iso3), ...box(reference.iso3)],
      spellings: [grouped(target.area), ...trueScales(state, round)],
      // as the game prints it, with no-break spaces, and as a hand would type it
      tokens: [sizeRules.formatArea(target.area), sizeRules.formatArea(target.area).replace(/\u00a0/g, " ")],
      textTokens: [ratio.toPrecision(4), (1 / ratio).toPrecision(4), step.toFixed(1), Math.abs(step).toFixed(1)],
    };
  },
  codes: (state, round) => [state.rounds[round].reference.iso3, state.rounds[round].target.iso3],
  names: (state, round) => [state.rounds[round].reference.name, state.rounds[round].target.name],
  // The board's own small numbers and the boxes of the normalised outlines, which a km box, a step or a unit can equal.
  // No area is on this list: no country is on a board twice and no two areas are equal (the preconditions below),
  // so an area of an unlocked round anywhere in a response is that round's answer.
  publicNumber: (path) => /(^|\.)(index|total|points|weight|guess|revision)$/.test(path) || /\.outline\.[wh]$/.test(path),
  opaque: (path) => /\.outline\.d$/.test(path),
  assertView: (view, phase, what) => assertSizeUpView(view, phase, what),
  guessOf: (view) => view.round?.guess ?? null,
  shownName: (view) => view.round?.target.name ?? "",
  points: (state) => state.rounds.map((round) => round.points),
  weights: sizeRules.ROUND_WEIGHTS,
  maxScore: sizeRules.MAX_SCORE,
  payloadKeys: ["v", "total", "points", "weights", "guesses", "references", "targets", "areas", "referenceAreas"],
  shapeError: sizeRules.sizeUpShapeError,
  countries: (state) => state.rounds.flatMap((round) => [round.reference.iso3, round.target.iso3]),
  // Another size for the same country: 1.7 times the area, and nothing else changed.
  twin: (state, round) => ({ ...state, rounds: state.rounds.map((item, i) => (i === round ? { ...item, target: { ...item.target, area: Math.round(item.target.area * 1.7) } } : item)) }),
  junkOpen: () => [
    { what: "null", action: null },
    { what: "nothing", action: undefined },
    { what: "a string", action: "lock" },
    { what: "a number", action: 42 },
    { what: "a list", action: [{ t: "lock", s: 10 }] },
    { what: "an empty lock", action: { t: "lock" } },
    { what: "a lock with a fraction", action: { t: "lock", s: 10.5 } },
    { what: "a lock of a numeric string", action: { t: "lock", s: "10" } },
    { what: "a lock of true (it used to be written as step 1)", action: { t: "lock", s: true } },
    { what: "a lock of null", action: { t: "lock", s: null } },
    { what: "a lock with NaN", action: { t: "lock", s: Number.NaN } },
    { what: "a lock without end", action: { t: "lock", s: Number.POSITIVE_INFINITY } },
    { what: "a step of 101", action: { t: "lock", s: 101 } },
    { what: "a step of -101", action: { t: "lock", s: -101 } },
    { what: "an unknown action", action: { t: "skip" } },
    { what: "a next while sizing", action: { t: "next" } },
    { what: "500 characters", action: "x".repeat(500) },
    { what: "a tag of 500 characters", action: { t: "x".repeat(500) } },
    { what: "a step of 500 characters", action: { t: "lock", s: "1".repeat(500) } },
  ],
  junkReveal: () => [
    { what: "an unknown action", action: { t: "skip" } },
    { what: "a second lock", action: { t: "lock", s: 10 } },
    { what: "a lock of true", action: { t: "lock", s: true } },
    { what: "null", action: null },
  ],
  render: (view) => [
    { what: "the board", html: renderToStaticMarkup(createElement(sizeBoard.Board, { view, busy: false, commitBusy: false, act: () => undefined })) },
    { what: "the form without JavaScript", html: renderToStaticMarkup(createElement(sizeNoScript.SizeNoScript, { view })) },
  ],
  formLock(state, variant) {
    // The select offers every tenth step: the one nearest to the truth, the opening, or any other.
    const step = variant === 0 ? nearestTen(exactStep(state, state.current)) : variant === 1 ? sizeRules.START_STEP : nearestTen(((variant * 37) % (2 * sizeRules.SLIDER_STEPS + 1)) - sizeRules.SLIDER_STEPS);
    return { control: "step", value: String(step), lock: { t: "lock", s: step } };
  },
  formHoldsEveryAnswer: false,
  noScriptProps: (view) => ({ size: view }),
  // Neither the stage nor the form writes an id.
  bothWriteIds: false,
  // The two outlines are painted as they are; the first country's area is printed, and the opening is drawn at it.
  shown: (view) => (view.round ? [view.round.reference.outline.d, view.round.target.outline.d, sizeRules.formatArea(view.round.reference.area), openScale(view.round)] : []),
  proveOpen(view, pieces, what) {
    const round = view.round;
    if (!round) throw new Error(`${what}: no round to prove`);
    const equal = openScale(round);
    for (const piece of pieces) {
      const scales = [...piece.html.matchAll(/scale\([^)]*\)/g)].map((match) => match[0]);
      check(scales.length === 2 && scales.every((scale) => scale === equal), `${what}, ${piece.what}: two outlines, both at the factor of the first country (${scales.join(" ")} against ${equal})`);
      check(!/su-ghost|su-truth|su-out\b|data-guess/.test(piece.html), `${what}, ${piece.what}: nothing of a reveal is drawn`);
    }
    const [board, form] = pieces.map((piece) => unescapeHtml(piece.html));
    const slider = /<input\b[^>]*\btype="range"[^>]*>/.exec(board)?.[0] ?? "";
    check(new RegExp(`\\svalue="${sizeRules.START_STEP}"`).test(slider) && /\smin="-100"/.test(slider) && /\smax="100"/.test(slider), `${what}: the slider stands at the opening every round has`);
    // The stated size is two blocks, the relation and the country; its text is the line the rules print for the opening.
    const live = (/<p class="su-live"[^>]*>(.*?)<\/p>/.exec(board)?.[1] ?? "").replace(/<[^>]+>/g, "");
    check(board.includes(`>about ${sizeRules.formatArea(round.reference.area)}<`) && live === `about the size of ${round.reference.called}` && live === sizeRules.guessLine(round.reference.called, sizeRules.START_STEP) && board.includes(`<span>${round.reference.called}</span>`),
      `${what}: the size the board states for the second country is the first country's ("${live}")`);
    // The question names both countries, "next to" and each article with the word after it held together: no line of it ends with "next" or "the".
    check(board.replace(/<!-- -->/g, "").includes(`How big is <b>${sizeRules.heldName(round.target.called)}</b> next\u00a0to <b>${sizeRules.heldName(round.reference.called)}</b>?`), `${what}: the board asks about this pair, "next to" and the articles held together`);
    const options = [...form.matchAll(/<option\b[^>]*>/g)].map((match) => match[0]);
    const chosen = options.filter((option) => /\sselected(=""|[\s>])/.test(option));
    check(options.length === 21 && chosen.length === 1 && chosen[0].includes(`value="${sizeRules.START_STEP}"`), `${what}: the form offers 21 sizes and stands at the opening`);
    // Every tenth step from one end of the slider to the other, each in the words the board uses for that step.
    const offered = [...form.matchAll(/<option\b[^>]*\svalue="(-?\d+)"[^>]*>([^<]*)<\/option>/g)].map((match) => `${match[1]}: ${match[2]}`);
    same(offered, range(0, 21).map((i) => `${(i - 10) * 10}: ${sizeRules.guessLine(round.reference.called, (i - 10) * 10)}`), `${what}: the sizes are every tenth step, in the board's words`);
  },
  finishedLine(state, round) {
    const { reference, target, points } = state.rounds[round];
    const weight = sizeRules.ROUND_WEIGHTS[round] ?? 1;
    return `${target.name} next to ${reference.called}: ${(points ?? 0) * weight} of ${100 * weight}. ${sizeRules.factLine(reference, target)}`;
  },
};

// The preconditions of the search: an answer cannot be mistaken for something public.
{
  const areas = sizePool.map((country) => country.area);
  check(new Set(areas).size === areas.length, "size-up: no two countries of the pool have the same area");
  const boxes = sizeData.sizeUpEntries.flatMap((entry) => [entry.w, entry.h]);
  check(Math.max(...boxes) < Math.min(...areas), `size-up: every km box (up to ${Math.max(...boxes)}) is smaller than every area (from ${Math.min(...areas)}), so a box is never mistaken for an area`);
  for (const country of sizePool) {
    const shape = sizeData.sizeUpShape(country.iso3);
    check(shape && sizeEntryOf.has(country.iso3), `${country.iso3}: the pool country has an outline and an index entry`);
    check(sizePool.every((other) => other === country || (!grouped(other.area).includes(grouped(country.area)) && !sizeRules.formatArea(other.area).includes(grouped(country.area)))),
      `${country.iso3}: its area in digits is no part of another country's`);
    check(sizePool.every((other) => !country.name.includes(other.iso3) && !country.called.includes(other.iso3) && !country.slug.includes(other.iso3)) && sizePool.filter((other) => other.name === country.name).length === 1,
      `${country.iso3}: no name holds a country code, and names are unique`);
    // The board prints a sentence with every article held to its noun by a no-break space; the search for names has to find a country in it all the same.
    const sentence = `${sizeRules.sentenceStart(sizeRules.heldName(country.called))} is here.`;
    check(namedIn(sentence, country.name, false) && (sentence.includes(country.name) || /\u00a0/.test(sentence)), `${country.iso3}: the search for names finds it in a sentence that holds its article ("${sentence}")`);
    // The guarantee the view rests on, on the data itself: a path of the pool covers the same square units whatever the country.
    const units = outlineUnits(country.outline.d);
    check(Math.abs(units / sizeRules.OUTLINE_UNITS ** 2 - 1) <= 0.01, `${country.iso3}: the outline covers ${sizeRules.OUTLINE_UNITS} squared units (${units})`);
    check(shape && Math.abs(shape.u - sizeRules.unitKm(country.area)) <= 0.00005 + 1e-9, `${country.iso3}: the unit the data file keeps is the one the area gives, so the view needs none`);
  }
}

/**
 * What only the drawing game has to prove, pure, over dealt boards:
 *   - the stage is laid out from the first country's area and the two boxes alone, at every slider step, so
 *     no position of the slider shows where the truth is;
 *   - an open round is drawn at equal area, and never at the factor the truth would give;
 *   - the reveal of the same round is drawn at exactly that factor (the search above looks for it in the
 *     markup of every open round, and this is the proof that it would find it);
 *   - the form's best answer is close to the board's on every board.
 */
function sizeUpDrawing(boards: number): void {
  let drawnTrue = 0, pulledBack = 0, worstForm = 100;
  const sides = [0, 0];
  for (let seed = 1; seed <= boards; seed += 1) {
    let state = sizeUp.base.create(seed, "practice", "2026-12-21");
    for (let round = 0; round < sizeUp.rounds; round += 1) {
      const where = `size-up seed ${seed} round ${round + 1}`;
      const twin = sizeUp.twin(state, round);
      const open = sizeUp.project(state).round;
      const twinOpen = sizeUp.project(twin).round;
      if (!open || !twinOpen) throw new Error(`${where}: no open round`);
      for (let step = -sizeRules.SLIDER_STEPS; step <= sizeRules.SLIDER_STEPS; step += 1) {
        const own = sizeRules.stageLayout(open.reference.area, open.reference.outline, open.target.outline, step);
        const other = sizeRules.stageLayout(twinOpen.reference.area, twinOpen.reference.outline, twinOpen.target.outline, step);
        if (own.scale !== other.scale || own.ground !== other.ground || own.refX !== other.refX || own.targetX !== other.targetX || own.refShare !== other.refShare) assert.fail(`${where}: the stage at step ${step} moves with the answer`);
        // Up to the envelope the stage does not move at all, so the slider cannot be read off the first country either.
        if (step <= sizeRules.STAGE_ENVELOPE_STEP && own.scale !== layoutAt(state, round, sizeRules.START_STEP).scale) assert.fail(`${where}: the stage changes its scale at step ${step}, inside the envelope`);
      }
      const { reference, target } = state.rounds[round];
      const truth = exactStep(state, round);
      const scales = trueScales(state, round);
      if (scales.includes(openScale(open))) assert.fail(`${where}: the true size would be drawn like the opening`);
      if (Math.abs(truth) < sizeRules.STEPS_PER_DOUBLING * Math.log2(sizeRules.MIN_RATIO) - 1e-9 || Math.abs(truth) > sizeRules.STEPS_PER_DOUBLING * Math.log2(sizeRules.MAX_RATIO) + 1e-9) assert.fail(`${where}: the truth is at step ${truth}, outside what a pair may be`);
      // The reveal: the solid shape at the true factor, the two traces of the guess at the guess's.
      const lock = sizeUp.lock(state, seed + round);
      const locked = sizeUp.base.reduce(state, lock);
      const guess = lock.t === "lock" ? lock.s : 0;
      const fit = Math.max(guess, truth);
      const layout = layoutAt(state, round, fit);
      const solid = scaleText(layout.scale * sizeRules.unitKm(target.area));
      const ghost = scaleText(layout.scale * sizeRules.unitKm(sizeRules.areaForStep(reference.area, guess)));
      for (const piece of sizeUp.render(sizeUp.project(locked))) {
        const groups = [...piece.html.matchAll(/<g class="([^"]*)"[^>]*style="transform:translate\([^)]*\) (scale\([^)]*\))"/g)].map((match) => `${match[1]} ${match[2]}`);
        assert.deepStrictEqual(groups, [`su-ref ${scaleText(layout.scale * sizeRules.unitKm(reference.area))}`, `su-ghost su-ghost-wash ${ghost}`, `su-guess ${solid}`, `su-ghost su-ghost-trace ${ghost}`],
          `${where}, ${piece.what}: the reveal draws the first country, the guess twice and the true size, in the layout that holds the larger of the two`);
        // The stage says on which side the guess was: the pale copy is painted for a guess over the true size only.
        const side = /<svg class="su-stage"[^>]*\sdata-guess="([^"]*)"/.exec(piece.html)?.[1];
        if (side !== (guess < truth ? "under" : "over")) assert.fail(`${where}, ${piece.what}: a guess at step ${guess} against a truth at ${truth} is marked "${side}"`);
        sides[guess < truth ? 0 : 1] += 1;
      }
      if (fit <= sizeRules.STAGE_ENVELOPE_STEP || truth >= guess) {
        if (!scales.includes(solid)) assert.fail(`${where}: the reveal's true size is not a spelling the search looks for`);
        drawnTrue += 1;
        if (truth > sizeRules.STAGE_ENVELOPE_STEP) pulledBack += 1;
      }
      const form = sizeUp.formLock(state, 0).lock;
      worstForm = Math.min(worstForm, sizeRules.pointsFor(sizeRules.areaForStep(reference.area, form.t === "lock" ? form.s : 0), target.area));
      state = sizeUp.base.reduce(locked, sizeUp.next);
    }
    checks += sizeUp.rounds;
  }
  check(drawnTrue >= boards && pulledBack >= boards / 20, `size-up: the reveals were drawn at a true factor the search looks for (${drawnTrue} of ${boards * sizeUp.rounds}, ${pulledBack} of them pulled back)`);
  check(worstForm >= 96, `size-up: the form's 21 sizes come within five steps of every truth (its best answer scored at least ${worstForm})`);
  check(sides[0] >= boards && sides[1] >= boards, `size-up: reveals were marked on both sides of the true size (${sides[0]} under, ${sides[1]} over)`);
}

// 8. non-interference, pure: over dealt boards and every round, the answer does not show in what is sent before the lock.
function nonInterference<S, A extends Action, V extends EstimateViewBase & { nextView?: V }>(c: GameCase<S, A, V>, boards: number): void {
  for (let seed = 1; seed <= boards; seed += 1) {
    let state = c.base.create(seed, "practice", "2026-12-21");
    for (let round = 0; round < c.rounds; round += 1) {
      const twin = c.twin(state, round);
      const open = c.project(state);
      assert.notDeepStrictEqual(c.truth(twin, round), c.truth(state, round), `${c.slug} seed ${seed} round ${round + 1}: the twin has another answer`);
      assert.deepStrictEqual(c.project(twin), open, `${c.slug} seed ${seed} round ${round + 1}: the open view moves with the answer`);
      const lock = c.lock(state, seed + round);
      const locked = c.base.reduce(state, lock);
      if (round + 1 < c.rounds) {
        // The reveal of this round with a twin made in the next: the whole response is the same, nextView included.
        const ahead = c.twin(locked, round + 1);
        const reveal = c.project(locked);
        if (!reveal.nextView) assert.fail(`${c.slug} seed ${seed} round ${round + 1}: a reveal without its next round`);
        assert.deepStrictEqual(c.project(ahead), reveal, `${c.slug} seed ${seed} round ${round + 1}: the reveal moves with the next round's answer`);
        assert.deepStrictEqual(c.project(ahead).nextView, c.project(c.base.reduce(ahead, c.next)), `${c.slug} seed ${seed} round ${round + 1}: nextView is the next open view`);
      }
      // And the twin is scored differently once it is locked, so the test would see a view that did depend on it.
      assert.notDeepStrictEqual(c.project(c.base.reduce(twin, lock)), c.project(locked), `${c.slug} seed ${seed} round ${round + 1}: the twin's reveal differs`);
      state = c.base.reduce(locked, c.next);
    }
    checks += c.rounds;
  }
}

// 9. rendered boards: the first HTML of a play page is this markup plus the view as serialised props.
// Sections 1 and 2 cover the props; this covers what the components make of them.
const unescapeHtml = (html: string): string => html.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const wholeNumber = (text: string, value: number): boolean => new RegExp(`(?<![\\d.])${String(value).replace(".", "\\.")}(?![\\d.])`).test(text);
const wholeWord = (text: string, word: string): boolean => new RegExp(`(?<![A-Za-z])${word}(?![A-Za-z])`).test(text);
let shownCoincidences = 0;

function assertNoTruthInMarkup<S, A extends Action, V extends EstimateViewBase>(c: GameCase<S, A, V>, view: V, state: S, seed: number, round: number, what: string): void {
  const shown = c.shown(view);
  for (const piece of c.render(view)) {
    const html = unescapeHtml(piece.html);
    const where = `${what}, ${piece.what}`;
    check(html.length > 200, `${where}: something was rendered`);
    for (const later of range(round, c.rounds)) {
      const truth = c.truth(state, later);
      for (const spelling of truth.spellings) {
        if (!html.includes(spelling)) continue;
        // The round on screen never shows its own answer (the precondition below); a later round's answer can be a colour this flag wears.
        if (later > round && shown.some((text) => text.includes(spelling))) shownCoincidences++;
        else assert.fail(`${where}: the markup spells the answer of round ${later + 1} as ${spelling}`);
      }
      for (const token of truth.tokens ?? []) {
        if (!wholeToken(html, token)) continue;
        if (later > round && shown.some((text) => text.includes(token))) shownCoincidences++;
        else assert.fail(`${where}: the markup spells the answer of round ${later + 1} as ${token}`);
      }
      for (const value of truth.numbers) {
        // In markup a number under 100,000 cannot be told from a coordinate, a colour channel or a slider value
        // (a pure blue packs to 255). Such an answer is searched in its spellings above; and the markup is a
        // function of the view, which section 8 proves independent of the answer.
        if (value < 100_000 || !wholeNumber(html, value)) continue;
        // The same digits in the drawing the view carries are a coordinate of a public shape.
        if (shown.some((text) => wholeNumber(text, value))) shownCoincidences++;
        else assert.fail(`${where}: the markup holds the answer of round ${later + 1} as the number ${value}`);
      }
    }
    for (const any of range(0, c.rounds)) for (const code of c.codes(state, any)) if (wholeWord(html, code)) assert.fail(`${where}: the code ${code} of round ${any + 1} is in the markup`);
    const onScreen = range(0, round + 1).flatMap((shown) => c.names(state, shown));
    for (const later of range(round + 1, c.rounds)) {
      for (const name of c.names(state, later)) {
        if (onScreen.some((shown) => shown.includes(name))) continue;
        if (html.includes(name)) assert.fail(`${where}: round ${later + 1} is named in the markup`);
      }
    }
    if (seed >= 100_000 && wholeNumber(html, seed)) assert.fail(`${where}: the seed is in the markup`);
    // No picture of the flag or the country by its code: the open round is drawn from the view alone.
    if (/\/flags\//.test(html)) assert.fail(`${where}: the markup points at a flag file`);
    checks++;
  }
  c.proveOpen?.(view, c.render(view), what);
}

const idsOf = (html: string): string[] => [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
let idPairs = 0;

/** The board and the form of one view are in one document when scripts are off: no element id may occur in both, or twice in one. */
function assertSeparateIds<S, A extends Action, V extends EstimateViewBase>(c: GameCase<S, A, V>, view: V, what: string): void {
  const pieces = c.render(view).map((piece) => ({ what: piece.what, ids: idsOf(piece.html) }));
  const seen = new Map<string, string>();
  for (const piece of pieces) {
    for (const id of piece.ids) {
      const other = seen.get(id);
      if (other !== undefined) assert.fail(`${what}: the id ${id} is written by ${other} and by ${piece.what}`);
      seen.set(id, piece.what);
    }
  }
  if (pieces.length > 1 && pieces.every((piece) => piece.ids.length > 0)) idPairs++;
  checks++;
}

function renderedBoards<S, A extends Action, V extends EstimateViewBase & { nextView?: V }>(c: GameCase<S, A, V>, boards: number): void {
  let found = 0;
  const pairsBefore = idPairs;
  for (let seed = 100_001; seed < 100_001 + boards; seed += 1) {
    let state = c.base.create(seed, "practice", "2026-12-21");
    assertNoTruthInMarkup(c, c.project(state), state, seed, 0, `${c.slug} seed ${seed}, the first view`);
    assertSeparateIds(c, c.project(state), `${c.slug} seed ${seed}, the first view`);
    for (let round = 0; round < c.rounds; round += 1) {
      const locked = c.base.reduce(state, c.lock(state, seed + round));
      const reveal = c.project(locked);
      // The search has teeth: the same components do show the answer once the round is locked.
      const truth = c.truth(state, round);
      const shown = c.render(reveal).map((piece) => unescapeHtml(piece.html));
      if (shown.every((html) => truth.spellings.some((spelling) => html.includes(spelling)) || (truth.tokens ?? []).some((token) => wholeToken(html, token)) || truth.numbers.some((value) => value >= 100_000 && wholeNumber(html, value)))) found++;
      else assert.fail(`${c.slug} seed ${seed} round ${round + 1}: the reveal does not show the answer in a spelling this check searches for`);
      assertSeparateIds(c, reveal, `${c.slug} seed ${seed}, the reveal of round ${round + 1}`);
      if (reveal.nextView) assertNoTruthInMarkup(c, reveal.nextView, locked, seed, round + 1, `${c.slug} seed ${seed}, the nextView of round ${round + 1}`);
      if (reveal.nextView) assertSeparateIds(c, reveal.nextView, `${c.slug} seed ${seed}, the nextView of round ${round + 1}`);
      state = c.base.reduce(locked, c.next);
    }
  }
  check(found === boards * c.rounds, `${c.slug}: every reveal showed its answer to the search`);
  if (c.bothWriteIds) check(idPairs - pairsBefore >= boards / 10, `${c.slug}: the id comparison met views where the board and the form both write ids (${idPairs - pairsBefore})`);
}

// 9, second half. The form posted. Without JavaScript a move is a form post to noScriptMove, bound to the page's token
// and revision; the action commits what the fields say, remembers a practice run in a cookie and sends the browser back
// to its page, which reads the run again. For a practice board that is the one way a run comes back after a reload.
// What runs here is the play page's own <noscript> block, the real action and the real session layer. What does not:
// the request. That Next turns a form post without script into this call is the framework's part, as for every game
// with such a form; the HTML check reads the bound form from the real page.

interface Controls { inputs: Record<string, string>; buttons: [string, string][] }

/** What a piece of markup would post: every named input with its value, every select with its selected option, and its submit buttons by name and value. */
function formControls(html: string): Controls {
  const attribute = (tag: string, name: string): string | null => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? null;
  const inputs: Record<string, string> = {};
  for (const [tag] of html.matchAll(/<input\b[^>]*>/g)) {
    const name = attribute(tag, "name");
    if (name !== null) inputs[name] = unescapeHtml(attribute(tag, "value") ?? "");
  }
  for (const [, tag, body] of html.matchAll(/(<select\b[^>]*>)([\s\S]*?)<\/select>/g)) {
    const name = attribute(tag, "name");
    const options = [...body.matchAll(/<option\b[^>]*>/g)].map(([option]) => option);
    // A browser posts the selected option, or the first one when none is marked.
    const chosen = options.find((option) => /\sselected(=""|[\s>])/.test(option)) ?? options[0];
    if (name !== null && chosen !== undefined) inputs[name] = unescapeHtml(attribute(chosen, "value") ?? "");
  }
  const buttons: [string, string][] = [];
  for (const [tag] of html.matchAll(/<button\b[^>]*>/g)) {
    const name = attribute(tag, "name");
    if (name !== null) buttons.push([name, unescapeHtml(attribute(tag, "value") ?? "")]);
  }
  return { inputs, buttons };
}
const formsOf = (html: string): Controls[] => [...html.matchAll(/<form\b[^>]*>([\s\S]*?)<\/form>/g)].map((match) => formControls(match[1]));

/** Posts fields to the form action, bound as the page binds it, and answers where the browser was sent. */
async function post(token: string, revision: number, fields: Record<string, string>): Promise<string> {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  try {
    await noScript.noScriptMove(token, revision, form);
  } catch (error) {
    if (error instanceof Redirected) return error.url;
    throw error;
  }
  throw new Error("the form action sent the browser nowhere");
}

async function postedForms<S, A extends Action, V extends EstimateViewBase & { nextView?: V }>(c: GameCase<S, A, V>): Promise<void> {
  type Reply = Awaited<ReturnType<typeof gameSessions.prepareGameSession<S, A, V>>>;
  const today = getTodayDateKey();
  const cookie = `cv_nojs_${c.slug}`;
  const dailySeed = identity.dailyBoardSeed(c.slug, today, EDITION);
  /** The <noscript> block of the play page for one reply of the session layer, without its style sheet. */
  const blockOf = (reply: Reply): string => renderToStaticMarkup(createElement(noScriptBlock.NoScriptGame,
    { ...c.noScriptProps(reply.view), slug: c.slug, token: reply.sessionToken, revision: reply.revision, run: reply.run })).replace(/<style>[\s\S]*?<\/style>/, "");
  /** The one form of a board in play, and what it would post. */
  const formOf = (reply: Reply, what: string): Controls => {
    const html = blockOf(reply);
    const forms = formsOf(html);
    const all = formControls(html);
    check(forms.length === 1 && Object.keys(all.inputs).length === Object.keys(forms[0].inputs).length && all.buttons.length === forms[0].buttons.length && !html.includes("needs JavaScript"),
      `${what}: the block is one form around every control, and it does not send the player to another game`);
    return forms[0];
  };
  /**
   * The practice page as a browser loads it. With `resume=1` it reads the ticket the cookie holds and takes that
   * ticket's day, edition and seed (the play page does, so the same board comes back even before its first move).
   */
  const practicePage = async (resume: boolean, seed = 424_242): Promise<Reply> => {
    const token = resume ? jar.get(cookie) : undefined;
    const ticket = token === undefined ? null : identity.readRunTicket(token);
    const kept = ticket && ticket.slug === c.slug && ticket.mode === "practice" ? ticket : null;
    const dateKey = kept?.dateKey ?? today;
    const edition = kept?.edition ?? EDITION;
    return gameSessions.prepareGameSession(await c.sessionModule("practice", dateKey, edition), c.project,
      { slug: c.slug, mode: "practice", dateKey, edition, seed: kept?.seed ?? seed, startedAt: STARTED, resumeToken: token });
  };
  /** The daily page: it finds the run by the device alone. */
  const dailyPage = async (): Promise<Reply> => gameSessions.prepareGameSession(await c.sessionModule("daily", today, EDITION), c.project,
    { slug: c.slug, mode: "daily", dateKey: today, edition: EDITION, seed: dailySeed, startedAt: STARTED });
  const practiceBoard = async (token: string): Promise<S> => (await c.sessionModule("practice", today, EDITION)).create(seedOf(token), "practice", today);

  // A whole board, practice and daily, played with the fields the block's own form holds.
  for (const mode of ["practice", "daily"] as const) {
    const label = `${c.slug} without JavaScript, ${mode}`;
    const back = mode === "practice" ? `/games/${c.slug}/play?mode=practice&resume=1` : `/games/${c.slug}/play?mode=daily`;
    const page = (): Promise<Reply> => (mode === "practice" ? practicePage(true) : dailyPage());
    tables.countrivo_runs.length = 0;
    tables.countrivo_boards.length = 0;
    newDevice();
    let shown = mode === "practice" ? await practicePage(false) : await dailyPage();
    let state: S = mode === "practice" ? await practiceBoard(shown.sessionToken) : c.base.create(dailySeed, "daily", today);
    check(shown.success && shown.revision === 0 && shown.run === undefined && !jar.has(cookie) && runRows(c.slug).length === 0, `${label}: the first page is a fresh board, with no cookie and no run`);
    same(shown.view, c.project(state), `${label}: the first view is the board of the page's seed`);
    // The first page as it stays in the browser's history: its token, its revision 0 and its fields.
    const firstPage = { token: shown.sessionToken, fields: formOf(shown, `${label}, the first page`).inputs };
    for (let round = 0; round < c.rounds; round += 1) {
      const what = `${label}, round ${round + 1}`;
      const open = formOf(shown, `${what}, open`);
      // The last round, which counts double, gets the best answer the form can hold: its line in the result list is then no zero.
      const variant = c.rounds - 1 - round;
      const pick = c.formLock(state, variant);
      check(pick.control in open.inputs && open.buttons.length === 1 && open.buttons[0][0] === "move" && open.buttons[0][1] === "lock", `${what}: the form of the open round holds the control "${pick.control}" and one button, which posts move=lock`);
      if (variant === 0 && c.formHoldsEveryAnswer) same(pick.lock, c.lock(state, 0), `${what}: the form can hold the best answer exactly as the board can`);
      const sent = shown.sessionToken;
      same(await post(sent, shown.revision, { ...open.inputs, [pick.control]: pick.value, move: "lock" }), back, `${what}: a lock sends the browser back to its page`);
      check(mode === "practice" ? jar.get(cookie) === sent : !jar.has(cookie), `${what}: ${mode === "practice" ? "and the cookie remembers the run" : "and no practice cookie is set"}`);
      state = c.base.reduce(state, pick.lock);
      check(c.points(state)[round] !== null, `${what}: the value the form posted is a lock the rules accept`);
      shown = await page();
      check(shown.success && shown.revision === round * 2 + 1 && !shown.reset && shown.error === undefined && shown.run === undefined, `${what}: that page finds the run at its committed revision`);
      same(shown.view, c.project(state), `${what}: and shows the reveal of the value the form posted`);
      c.assertView(shown.view, "reveal", `${what}, the page after the lock`);
      same((await page()).view, shown.view, `${what}: a reload shows the same reveal`);
      const reveal = formOf(shown, `${what}, the reveal`);
      check(Object.keys(reveal.inputs).length === 0 && reveal.buttons.length === 1 && reveal.buttons[0][0] === "move" && reveal.buttons[0][1] === "next", `${what}: the form of the reveal is one button, which posts move=next`);
      same(await post(shown.sessionToken, shown.revision, { move: "next" }), back, `${what}: next sends the browser back as well`);
      state = c.base.reduce(state, c.next);
      shown = await page();
      check(shown.success && shown.revision === round * 2 + 2, `${what}: the page is at the next revision`);
      same(shown.view, c.project(state), `${what}: and shows ${round + 1 < c.rounds ? "the next open round" : "the finished board"}`);
    }
    const total = c.points(state).reduce<number>((sum, p, i) => sum + (p ?? 0) * (c.weights[i] ?? 1), 0);
    const row = runRows(c.slug)[0];
    check(runRows(c.slug).length === 1 && row.mode === mode && row.status === "complete" && row.revision === c.rounds * 2 && row.score_raw === total && row.score_max === c.maxScore, `${label}: one ${mode} row, complete, with the weighted sum`);
    c.assertView(shown.view, "results", `${label}, the page after the last post`);
    const run = shown.run;
    if (!run) throw new Error(`${label}: the page after the last post carries no saved run`);
    check(run.gameSlug === c.slug && run.mode === mode && run.scoreRaw === total && run.scoreMax === c.maxScore, `${label}: the page after the last post carries the saved run`);

    // What the block shows of a finished board: the result, the game's list of every round, and no control of the board.
    const done = blockOf(shown);
    const text = unescapeHtml(done).replace(/<!-- -->/g, "");
    const left = formsOf(done);
    check(text.includes(`Your result: ${run.scoreDisplay}`) && !text.includes("needs JavaScript"), `${label}: the finished block says the result`);
    if (mode === "practice") {
      check(left.length === 0 && Object.keys(formControls(done).inputs).length === 0 && formControls(done).buttons.length === 0 && text.includes("Practice result. It never goes on the daily leaderboard."),
        `${label}: a finished practice board has no form, and says that it is not ranked`);
    } else {
      check(left.length === 1 && Object.keys(left[0].inputs).join() === "name" && left[0].buttons.length === 0, `${label}: a finished daily board has one form, the one for a name, and no control of the board`);
    }
    const perRound = c.maxScore / c.weights.reduce((sum, weight) => sum + weight, 0);
    check((c.points(state)[c.rounds - 1] ?? 0) > 0 && (c.weights[c.rounds - 1] ?? 1) > 1, `${label}: the round that counts double scored, so its line tells a weighted number from a plain one`);
    for (const round of range(0, c.rounds)) {
      const weight = c.weights[round] ?? 1;
      const line = new RegExp(`(^|\\D)${(c.points(state)[round] ?? 0) * weight} of ${perRound * weight}(\\D|$)`);
      check(c.names(state, round).every((name) => text.includes(name)) && line.test(text), `${label}: the list of the finished board names round ${round + 1} with its points`);
      const whole = c.finishedLine?.(state, round);
      if (whole !== undefined) check(text.includes(whole), `${label}: the list of the finished board has the line of round ${round + 1} ("${whole}")`);
    }
    const reloaded = await page();
    same(reloaded.view, shown.view, `${label}: a reload shows the same finished board`);
    check(reloaded.run?.id === run.id && reloaded.run.scoreRaw === total && reloaded.revision === shown.revision, `${label}: and the same saved result`);
    if (mode === "practice") {
      const options = jarOptions.get(cookie);
      check(typeof options === "object" && options !== null && "httpOnly" in options && options.httpOnly === true && "path" in options && options.path === "/" && "sameSite" in options && options.sameSite === "lax",
        `${label}: the cookie is HttpOnly, for the whole site, same-site lax`);
    }
    // The back button and a second submit of the first page's form: stale, so the finished run answers and nothing moves.
    const settled = writes;
    same(await post(firstPage.token, 0, { ...firstPage.fields, move: "lock" }), back, `${label}: the first page's form posted again sends the browser back`);
    check(writes === settled && runRows(c.slug).length === 1 && runRows(c.slug)[0].revision === c.rounds * 2 && runRows(c.slug)[0].status === "complete", `${label}: and changes nothing`);
    const afterOld = await page();
    same(afterOld.view, shown.view, `${label}: the page still shows the finished board`);
    check(afterOld.run?.id === run.id && afterOld.run.scoreRaw === total, `${label}: with the same saved result`);
    if (mode === "practice") {
      // Without resume=1 the practice page deals a new board; the finished run stays what it is.
      const fresh = await practicePage(false, 424_243);
      check(fresh.success && fresh.revision === 0 && fresh.run === undefined && seedOf(fresh.sessionToken) === 424_243 && writes === settled, `${label}: the practice page without resume=1 is a new board and writes nothing`);
    }
  }

  // Fields the server can make no move of. The board is still there afterwards, and no move is stored.
  const label = `${c.slug} without JavaScript`;
  const back = `/games/${c.slug}/play?mode=practice&resume=1`;
  tables.countrivo_runs.length = 0;
  newDevice();
  const start = await practicePage(false, 424_244);
  const untouched = writes;
  const startForm = formOf(start, `${label}, a board nobody moved on`);
  const startLock = c.formLock(await practiceBoard(start.sessionToken), 1);
  same(await post(start.sessionToken, 0, { ...startForm.inputs, [startLock.control]: "not a value", move: "lock" }), back, `${label}: a value the control cannot hold sends the browser back`);
  same(await post(start.sessionToken, 0, {}), back, `${label}: an empty post as well`);
  check(runRows(c.slug).length === 0 && writes === untouched, `${label}: and neither stores anything`);
  const unmoved = await practicePage(true);
  check(unmoved.revision === 0 && seedOf(unmoved.sessionToken) === 424_244 && writes === untouched, `${label}: the page after them is the same board, read from the cookie's ticket alone`);
  same(unmoved.view, start.view, `${label}: with the same first view`);
  same(await post(start.sessionToken, 0, { move: "next" }), back, `${label}: a next on an open round sends the browser back too`);
  // As for an invalid first move sent by a script (section 5): the empty run of the session layer, which holds no move.
  check(runRows(c.slug).length === 1 && runRows(c.slug)[0].action_log === "" && runRows(c.slug)[0].revision === 0 && runRows(c.slug)[0].status === "open", `${label}: and stores no move`);
  const still = await practicePage(true);
  check(still.revision === 0 && seedOf(still.sessionToken) === 424_244 && still.run === undefined, `${label}: the page after it is still the same board, unlocked`);
  same(still.view, start.view, `${label}: and the same first view`);
  newDevice();
  const beforeForged = writes;
  same(await post("v1.not.a.ticket", 0, { move: "lock" }), "/", `${label}: a form whose ticket the server cannot read is sent home`);
  check(!jar.has(cookie) && writes === beforeForged, `${label}: without a cookie and without a write`);
}

// 10. Usage without the migration. Runs and boards carry no slug check and save either way (sections 1 to 7 ran
// against tables without one); what the missing migration can refuse is a usage batch. The action sorts a batch
// into four calls, so a refusal takes down the events that caused it and nothing else, and it answers true for
// every batch whose ordinary events were stored: the browser's queue (src/lib/usage-events.ts) drops a batch on
// true and sends the same batch again every five seconds on false.
async function usageWithoutMigration(): Promise<void> {
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const pageView = { id: id(1), event: "page_view", target: "home" };
  const lateMove = { id: id(2), event: "game_control", game: "flag-mixer", mode: "daily", action: "next", source: "game" };
  const lateTarget = { id: id(3), event: "navigation", targetGame: "size-up", target: "play", source: "home" };
  const shareArrival = { id: id(4), event: "share_arrival", action: "share", target: "home" };
  const lateShare = { id: id(5), event: "share_result", game: "size-up", mode: "daily", action: "share", outcome: "clipboard", source: "result" };
  const mixed = [pageView, lateMove, lateTarget, shareArrival, lateShare];
  const ids = (rows: readonly UsageRow[]) => rows.map((row) => row.id ?? "").sort();
  const reset = (state: { migrated: boolean; shareSchema?: boolean; down?: boolean }) => Object.assign(usageDb, { shareSchema: true, down: false, ...state, offered: [], stored: [] });
  const offeredTimes = (row: UsageRow) => usageDb.offered.filter((batch) => batch.some((item) => item.id === row.id)).length;
  newDevice();

  // The rules the action sorts by.
  const validated = usageRules.validateUsageBatch(mixed);
  check(validated !== null && validated.length === 5 && validated[1].game === "flag-mixer" && validated[2].targetGame === "size-up", "usage: both slugs pass validation as game and as target game, now that no slug is held back");
  check(usageRules.usageRoute("/games/size-up/play?mode=daily").game === "size-up" && usageRules.usageRoute("/games/flag-mixer/leaderboard").game === "flag-mixer", "usage: a route of either game names its game");
  same((validated ?? []).map((event) => usageRules.namesLateSlug(event)), [false, true, true, false, true], "usage: an event is late when its game or its target game is Size Up or Flag Mixer");
  check(!usageRules.namesLateSlug({ id: id(9), event: "game_control", game: "pinpoint", targetGame: "geo-wordle" }), "usage: no other game is late");

  // Before the migration: a mixed batch.
  reset({ migrated: false });
  check(await usageActions.recordUsageBatch(mixed) === true, "usage, no migration: a mixed batch answers true, so the browser lets it go");
  same(ids(usageDb.stored), ids([pageView, shareArrival]), "usage, no migration: the page view and the share arrival are stored, once each");
  for (const row of mixed) check(offeredTimes(row) === 1, `usage, no migration: ${row.event} was offered to the database exactly once`);
  check(usageDb.offered.length === 4, "usage, no migration: four calls: ordinary, share attribution, late, late share");
  check(usageDb.offered.every((batch) => batch.every((row) => usageRules.namesLateSlug(row as Parameters<typeof usageRules.namesLateSlug>[0])) || batch.every((row) => !usageRules.namesLateSlug(row as Parameters<typeof usageRules.namesLateSlug>[0]))), "usage, no migration: no call mixes a late event with another");

  // Before the migration: a batch of late events only. This is the batch a result screen of either game produces.
  reset({ migrated: false });
  check(await usageActions.recordUsageBatch([lateMove, lateTarget, lateShare]) === true, "usage, no migration: a batch of late events only answers true and is not sent again");
  check(usageDb.stored.length === 0 && [lateMove, lateTarget, lateShare].every((row) => offeredTimes(row) === 1), "usage, no migration: each was offered once and dropped");

  // With the migration: everything is stored, each event once.
  reset({ migrated: true });
  check(await usageActions.recordUsageBatch(mixed) === true, "usage, migration applied: the batch answers true");
  same(ids(usageDb.stored), ids(mixed), "usage, migration applied: all five events are stored, each once");

  // The two migrations are independent: without the share-attribution one, a share of a late game is dropped
  // and the plain events of the same game are still stored.
  reset({ migrated: true, shareSchema: false });
  check(await usageActions.recordUsageBatch(mixed) === true, "usage, no share schema: the batch answers true");
  same(ids(usageDb.stored), ids([pageView, lateMove, lateTarget]), "usage, no share schema: the plain events of both games are stored, the two share events are dropped");
  reset({ migrated: false, shareSchema: false });
  check(await usageActions.recordUsageBatch(mixed) === true, "usage, neither migration: the batch answers true");
  same(ids(usageDb.stored), ids([pageView]), "usage, neither migration: the page view is stored");

  // What must stay as it was: when the database refuses the ordinary events, the answer is false and the queue keeps them.
  reset({ migrated: true, down: true });
  check(await usageActions.recordUsageBatch(mixed) === false, "usage, database down: the answer is false, the browser keeps the batch");
  reset({ migrated: true, down: true });
  check(await usageActions.recordUsageBatch([lateMove]) === true, "usage, database down: a batch of late events only is let go (they are optional until the migration is confirmed)");
  check(await usageActions.recordUsageBatch([{ id: "no", event: "page_view" }]) === false && await usageActions.recordUsageBatch([{ id: id(8), event: "page_view", game: "risk-zone" }]) === false, "usage: an invalid batch is refused before any call");
  reset({ migrated: false });
}

async function main(): Promise<void> {
  const today = getTodayDateKey();
  await protocol(mixer);
  nonInterference(mixer, 2000);
  renderedBoards(mixer, 300);
  await postedForms(mixer);
  await protocol(sizeUp);
  nonInterference(sizeUp, 2000);
  sizeUpDrawing(2000);
  renderedBoards(sizeUp, 300);
  await postedForms(sizeUp);
  await usageWithoutMigration();

  // The dealer of the practice module is a function of its arguments only (section 4.2: it is rebuilt at every commit).
  const one = await estimate.flagMixerSessionModule("practice", today, EDITION);
  const two = await estimate.flagMixerSessionModule("practice", today, EDITION);
  for (let seed = 1; seed <= 200; seed += 1) assert.deepStrictEqual(one.create(seed, "practice", today), two.create(seed, "practice", today));
  checks++;
  check((await estimate.flagMixerSessionModule("daily", today, EDITION)) === mixerModule.gameModule && (await estimate.flagMixerSessionModule("practice", today, EDITION, true)) === mixerModule.gameModule, "flag-mixer: a daily and an archived ticket are played with the base module");
  const sizeOne = await estimate.sizeUpSessionModule("practice", today, EDITION);
  const sizeTwo = await estimate.sizeUpSessionModule("practice", today, EDITION);
  for (let seed = 1; seed <= 200; seed += 1) assert.deepStrictEqual(sizeOne.create(seed, "practice", today), sizeTwo.create(seed, "practice", today));
  checks++;
  check((await estimate.sizeUpSessionModule("daily", today, EDITION)) === sizeModule.gameModule && (await estimate.sizeUpSessionModule("practice", today, EDITION, true)) === sizeModule.gameModule, "size-up: a daily and an archived ticket are played with the base module");
  same(mulberry32(1)(), mulberry32(1)(), "the seeded generator is deterministic");
  void mixerCodec;
  void mixerViews;

  if (getTodayDateKey() !== today) throw new Error("Midnight in Berlin passed during the run: the day of the boards changed under the check. Run it again.");
  console.log(`check-estimate-sessions: ${checks} checks passed; in-memory database only (${writes} writes, ${coincidences} public numbers and texts and ${shownCoincidences} colours or sizes on screen equal to a later answer)`);
}

main().then(() => process.exit(0), (error: unknown) => {
  console.error(error);
  process.exit(1);
});
