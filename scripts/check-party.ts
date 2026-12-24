/*
 * Party rooms, the parts that need neither a browser nor a database. Pure: reads source files and calls
 * pure functions; opens no network and writes nothing.
 *
 *   1. Room codes: twenty letters that cannot be misheard or misread, four of them, read back from what
 *      people type or paste.
 *   2. The deal: the same seed gives the same questions and the same key for every player; every question
 *      has its right answer among the options exactly once; no country twice in a round.
 *   3. Names: the same rule as a published leaderboard name.
 *   4. The standing: most right answers first, the earlier one ahead when level; the phases of a round.
 *   5. The calling plan: how often a browser asks, and what twelve players cost over a round.
 *   6. The import graph: nothing a browser loads reaches the dealer or the room's server file by a value import.
 *   7. The migration: row level security on every table, no grant to anon or authenticated, and the function
 *      that forgets a device knows the party tables.
 *
 * Run: node --import tsx scripts/check-party.ts
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { nextCallIn } from "@/lib/party/calls";
import { CODE_LETTERS, drawPartyCode, isPartyCode, readPartyCode, typedPartyCode } from "@/lib/party/code";
import { dealParty } from "@/lib/party/deal";
import { COUNTDOWN_MS, GRACE_MS, PARTY_KINDS, PARTY_RULES } from "@/lib/party/games";
import { cleanPlayerName, playerNameProblem } from "@/lib/player-name";
import { lanesFor, phaseOf, rankPlayers } from "@/lib/party/standing";
import type { PartyView } from "@/lib/party/types";
import { mulberry32 } from "@/lib/seeded-random";

let failed = 0;
function check(name: string, pass: boolean, detail = ""): void {
  if (!pass) failed += 1;
  console.log(`${pass ? "ok  " : "FAIL"} ${name}${detail ? `  ${detail}` : ""}`);
}

/* 1 */
check("codes: twenty letters, none of A E I O U L", CODE_LETTERS.length === 20 && !/[AEIOUL]/.test(CODE_LETTERS));
const rng = mulberry32(7);
const drawn = Array.from({ length: 2000 }, () => drawPartyCode(rng));
check("codes: every drawn code is a code", drawn.every(isPartyCode));
check("codes: typed, spaced and lower case are read", readPartyCode(" hw fk ") === "HWFK" && readPartyCode("hw-fk") === "HWFK");
check("codes: a wrong length or letter is no code", readPartyCode("HWF") === null && readPartyCode("HALL") === null && readPartyCode("HWFKX") === null);
check("codes: typing drops what cannot be in a code", typedPartyCode("h1w f!k9z") === "HWFK");

/* 2 */
for (const kind of PARTY_KINDS) {
  const rules = PARTY_RULES[kind];
  const a = dealParty(kind, mulberry32(12345)), b = dealParty(kind, mulberry32(12345)), c = dealParty(kind, mulberry32(54321));
  check(`${kind}: same seed, same round`, JSON.stringify(a) === JSON.stringify(b));
  check(`${kind}: another seed, another round`, JSON.stringify(a.questions) !== JSON.stringify(c.questions));
  check(`${kind}: ${rules.total} questions and a key of the same length`, a.questions.length === rules.total && a.key.length === rules.total, `${a.questions.length}`);
  check(`${kind}: the key is the right option of every question`, a.questions.every((question, index) => question.correct === a.key[index]));
  let sound = true;
  const seen = new Set<string>();
  for (let seed = 1; seed <= 40; seed += 1) {
    const deal = dealParty(kind, mulberry32(seed * 7919));
    seen.clear();
    for (const question of deal.questions) {
      const options = question.kind === "higher" ? 2 : question.options.length;
      if (question.correct < 0 || question.correct >= options) sound = false;
      if (question.kind !== "higher" && new Set(question.options).size !== question.options.length) sound = false;
      if (question.kind === "higher" && (question.left.value === question.right.value || (question.right.value > question.left.value) !== (question.correct === 0))) sound = false;
      const id = question.kind === "higher" ? question.right.iso3 : question.iso3;
      if (seen.has(id)) sound = false;
      seen.add(id);
    }
    if (deal.questions.length !== rules.total) sound = false;
  }
  check(`${kind}: forty rounds are sound (answer among the options, no country twice)`, sound);
  // More questions than anybody answers: one right answer every second with no pause is the ceiling.
  check(`${kind}: nobody runs out of questions`, rules.total >= rules.seconds * 0.8, `${rules.total} for ${rules.seconds} s`);
}
const higher = dealParty("higher", mulberry32(99));
let longest = 0, run = 0, before = -1;
for (const value of higher.key) { run = value === before ? run + 1 : 1; before = value; longest = Math.max(longest, run); }
check("higher: never more than four calls of one kind in a row", longest <= 4, `${longest}`);

/* 3 */
check("names: trimmed and spaces folded", cleanPlayerName("  Mara   Lu ") === "Mara Lu");
check("names: an ordinary name passes", playerNameProblem("Mara") === null && playerNameProblem("Jörg O'Neil-2") === null);
check("names: too short, too long, signs, reserved words are refused", [ "M", "x".repeat(21), "<b>mara", "admin", "Countrivo" ].every(name => playerNameProblem(name) !== null));

/* 4 */
const people = [
  { id: 1, correct: 9, reachedAt: 5000 }, { id: 2, correct: 12, reachedAt: 9000 }, { id: 3, correct: 12, reachedAt: 7000 },
  { id: 4, correct: 0, reachedAt: null }, { id: 5, correct: 3, reachedAt: 2000 }, { id: 6, correct: 1, reachedAt: 1000 },
];
check("standing: most right first, the earlier one ahead when level", rankPlayers(people).map(player => player.id).join() === "3,2,1,5,6,4");
const lanes = lanesFor(people, 4, 4);
check("standing: a phone shows four lanes and the reader is one of them", lanes.lanes.length === 4 && lanes.lanes.some(lane => lane.player.id === 4 && lane.place === 6) && lanes.more === 2);
const round = { status: "running" as const, startsAt: 10_000, endsAt: 70_000 };
check("phases: countdown, race, closing, podium", phaseOf(round, 9_000) === "countdown" && phaseOf(round, 10_000) === "race" && phaseOf(round, 70_000) === "closing"
  && phaseOf({ ...round, status: "finished" }, 80_000) === "podium" && phaseOf({ status: "lobby", startsAt: null, endsAt: null }, 0) === "lobby");

/* 5 */
function room(over: Partial<PartyView>): PartyView {
  return { code: "HWFK", game: "flags", status: "lobby", round: 0, seconds: 60, lockMs: 2000, total: 60, startsAt: null, endsAt: null, now: 0, expiresAt: 7_200_000,
    meId: 1, winnerId: null, players: [], question: null, reveal: null, lockedUntil: null, ...over };
}
const racing = room({ status: "running", round: 1, startsAt: 10_000, endsAt: 70_000 });
check("calls: every 2 s in the lobby and in a race", nextCallIn(room({}), 0, true, 0, false) === 2000 && nextCallIn(racing, 20_000, true, 0, false) === 2000);
check("calls: every 15 s in a hidden tab", nextCallIn(racing, 20_000, false, 0, false) === 15_000);
check("calls: on the dot at the start, the end of a pause and the end of the clock",
  nextCallIn(racing, 9_500, true, 0, false) === 540 && nextCallIn({ ...racing, reveal: { question: { kind: "flags", src: "", options: [] }, picked: 0, correct: 1, line: "" }, lockedUntil: 20_700 }, 20_000, true, 0, false) === 740
  && nextCallIn(racing, 69_500, true, 0, false) === 540);
check("calls: once after the clock, when the database has settled", nextCallIn(racing, 70_000, true, 0, false) === GRACE_MS + 120);
check("calls: slower after a failure, never slower than 5 s", nextCallIn(racing, 20_000, true, 1, false) === 2000 && nextCallIn(racing, 20_000, true, 4, false) === 5000);
check("calls: a podium nobody has touched for ten minutes asks every 10 s", nextCallIn(room({ status: "finished", round: 1, startsAt: 10_000, endsAt: 70_000 }), 70_000 + 601_000, true, 0, false) === 10_000);
for (const kind of PARTY_KINDS) {
  const { seconds } = PARTY_RULES[kind];
  const polls = Math.ceil((COUNTDOWN_MS + seconds * 1000 + GRACE_MS) / 2000) + 2;
  console.log(`     ${kind}: a watcher makes about ${polls} calls a round (${seconds} s); twelve of them ${polls * 12}. An answer is a call of its own and brings the room with it.`);
}

/* 6 */
const root = process.cwd();
const src = path.join(root, "src");
function resolve(from: string, spec: string): string | null {
  const base = spec.startsWith("@/") ? path.join(src, spec.slice(2)) : spec.startsWith(".") ? path.resolve(path.dirname(from), spec) : null;
  if (!base) return null;
  for (const tail of ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]) { const file = base + tail; if (existsSync(file) && /\.(ts|tsx)$/.test(file)) return file; }
  return null;
}
function valueImports(file: string): string[] {
  const text = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const found: string[] = [];
  for (const match of text.matchAll(/^\s*(import|export)\s+(type\s+)?([^;]*?\s+from\s+)?["']([^"']+)["']/gm)) {
    if (match[2]) continue;
    const names = match[3] ?? "";
    const braces = /\{([^}]*)\}/.exec(names);
    // `import { type A, type B } from` is erased by the compiler like `import type`.
    if (braces && !/^\s*\w+\s*,/.test(names) && braces[1].split(",").map(part => part.trim()).filter(Boolean).every(part => part.startsWith("type "))) continue;
    found.push(match[4]);
  }
  for (const match of text.matchAll(/import\(\s*["']([^"']+)["']\s*\)/g)) found.push(match[1]);
  return found;
}
const first = (file: string) => /^\s*["']use (client|server)["']/.exec(readFileSync(file, "utf8").replace(/^(\s*\/\*[\s\S]*?\*\/\s*|\s*\/\/[^\n]*\n)*/, ""))?.[1] ?? null;
const partyDir = path.join(src, "features/party");
const entries = readdirSync(partyDir).filter(name => /\.tsx?$/.test(name)).map(name => path.join(partyDir, name)).filter(file => first(file) === "client");
// The dealer holds every right answer; the server file holds the secret that names the flag pictures.
const forbidden = (file: string) => file === path.join(src, "lib/party/deal.ts") || file === path.join(src, "server/party.ts");
const reached = new Map<string, string>();
const queue = [...entries];
for (const entry of entries) reached.set(entry, "");
let leak = "";
while (queue.length && !leak) {
  const file = queue.pop();
  if (!file) break;
  for (const spec of valueImports(file)) {
    const next = resolve(file, spec);
    if (!next || reached.has(next)) continue;
    reached.set(next, file);
    if (first(next) === "server") continue;
    if (forbidden(next)) { const chain = [next]; let at = file; while (at) { chain.push(at); at = reached.get(at) ?? ""; } leak = chain.map(step => path.relative(root, step)).join(" <- "); break; }
    queue.push(next);
  }
}
check(`graph: ${entries.length} client files of the room reach neither the dealer nor the room's server file`, entries.length >= 6 && !leak, leak);
check("graph: the dealer is reached from the server file", valueImports(path.join(src, "server/party.ts")).includes("@/lib/party/deal"));

/* 7 */
const sql = readFileSync(path.join(root, "supabase/migrations/20261224100000_countrivo_party_rooms.sql"), "utf8");
const tables = [...sql.matchAll(/create table if not exists public\.(countrivo_party_\w+)/g)].map(match => match[1]);
check("migration: three tables, row level security on each", tables.length === 3 && tables.every(table => sql.includes(`alter table public.${table} enable row level security`)), tables.join(", "));
check("migration: nothing granted to anon or authenticated", !/grant[^;]*\bto\b[^;]*\b(anon|authenticated|public)\b/i.test(sql));
const functions = [...new Set([...sql.matchAll(/create or replace function public\.(countrivo_\w+)/g)].map(match => match[1]))];
check("migration: every function is revoked from public and granted to the service role only", functions.every(name => new RegExp(`revoke all on function public\\.${name}\\(`).test(sql) && new RegExp(`grant execute on function public\\.${name}\\([^)]*\\) to service_role`).test(sql)), `${functions.length} functions`);
// Forgetting a browser is defined whole in the last file of the release, and in no other of its files.
const release = readdirSync(path.join(root, "supabase/migrations")).filter(name => name.startsWith("20261224"));
const holders = release.filter(name => readFileSync(path.join(root, "supabase/migrations", name), "utf8").includes("create or replace function public.countrivo_forget_device"));
check("migration: one file of the release says what forgetting a browser means", holders.join() === "20261224120000_countrivo_forget_and_cleanup.sql", holders.join(", "));
const forget = /create or replace function public\.countrivo_forget_device[\s\S]*?\$\$;/.exec(readFileSync(path.join(root, "supabase/migrations", holders[0] ?? release[0]), "utf8"))?.[0] ?? "";
// A room's letters can be guessed: whoever is not in it hears the same as for a room that does not exist.
check("migration: a stranger's start and choice of game are answered like a missing room", ["countrivo_party_start", "countrivo_party_game"].every(name => {
  const body = new RegExp(`create or replace function public\\.${name}\\([\\s\\S]*?\\$\\$;`).exec(sql)?.[0] ?? "";
  return body.indexOf("'not_found'") > 0 && body.indexOf("'not_host'") > body.lastIndexOf("'not_found'");
}));
check("migration: forgetting a device forgets its seats and attempts", forget.includes("countrivo_party_members") && forget.includes("countrivo_party_attempts"));
// The state function hands seed and key to the service role (the server deals the question from them); what the
// browser gets is the view type, and that has no place for either.
const viewType = readFileSync(path.join(src, "lib/party/types.ts"), "utf8");
check("view: the type the browser gets has no seed, no key and no right answer outside a reveal", !/\b(seed|key|answerKey)\b\??:/.test(viewType) && (viewType.match(/\bcorrect: number;/g) ?? []).length === 2);

if (failed) { console.error(`check-party: ${failed} failed`); process.exit(1); }
console.log("check-party: all passed");
