/*
 * The import graph of the two estimation games. Pure: parses source files with the TypeScript
 * compiler API, runs nothing of the app, opens no network and writes nothing.
 *
 * A daily's answers live in its data files (the flag templates with every colour, the areas
 * and outlines) and in the code that deals a board from them. If a client file reaches one of
 * them through a value import, the bundler puts the whole table into a chunk the browser
 * downloads, and the allow-listed view protects nothing. So:
 *
 *   1. Start at every file a browser can load: the two game hosts, the shared estimate host,
 *      the entry host that splits the games, the preloader, and every other file in `src`
 *      whose first statement is "use client".
 *   2. Follow value imports: `import … from`, `export … from`, side-effect imports and
 *      `import()` expressions. `import type` and specifiers marked `type` are erased by the
 *      compiler and are skipped. `@/` is `src/`; `.ts`, `.tsx`, `/index.ts`, `/index.tsx` are tried.
 *   3. Stop at a file whose first statement is "use server": the bundler replaces it with a
 *      stub that posts to the server.
 *   4. Fail, with the import chain, when the walk reaches a game's data, its dealer, its
 *      module (the module imports the dealer), or any file under `src/server/` other than
 *      the one import-free cookie codec the client has always shared (SHARED_SERVER_FILES).
 *   5. The positive: each game's `rules.ts` and `view.ts`, the two files the client is meant
 *      to import, reach nothing under `src/data/` or `src/lib/data/`, directly or through
 *      another file.
 *
 * A game would be listed in PENDING while it still played in the browser from a seed. For such
 * a game the check asserts the opposite, so the entry cannot be forgotten: the day its host
 * stops reaching its dealer, the check fails until the game is taken off the list. The list is
 * empty: both games are dealt and kept by the server.
 *
 * Run: npx tsx scripts/check-estimate-graph.ts
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

const ROOT = path.resolve(__dirname, "..");
const SRC = path.join(ROOT, "src");
const rel = (file: string) => path.relative(ROOT, file).split(path.sep).join("/");

interface GameGraph {
  slug: string;
  host: string;
  /** Files that hold the answers or deal them: no client file may reach one. */
  forbidden: string[];
  /** The data-free files a client may import (rules and view first, as the design names them): they reach no data file. */
  dataFree: string[];
}

const GAMES: GameGraph[] = [
  {
    slug: "flag-mixer",
    host: "src/games/flag-mixer/host.tsx",
    forbidden: [
      "src/data/flag-mixer.json",
      "src/lib/data/flag-mixer.ts",
      "src/lib/game-logic/flag-mixer/engine.ts",
      "src/games/flag-mixer/module.ts",
    ],
    dataFree: [
      "src/lib/game-logic/flag-mixer/rules.ts",
      "src/lib/game-logic/flag-mixer/view.ts",
      // what the board and the form without JavaScript import by value
      "src/lib/game-logic/flag-mixer/colour.ts",
      "src/lib/game-logic/flag-mixer/art.ts",
      "src/games/flag-mixer/format.ts",
      "src/games/flag-mixer/codec.ts",
      "src/games/estimate-views.ts",
    ],
  },
  {
    slug: "size-up",
    host: "src/games/size-up/host.tsx",
    forbidden: [
      "src/data/size-up.json",
      "src/data/size-up-shapes.json",
      "src/lib/data/size-up.ts",
      "src/lib/game-logic/size-up/engine.ts",
      "src/games/size-up/module.ts",
    ],
    dataFree: [
      "src/lib/game-logic/size-up/rules.ts",
      "src/lib/game-logic/size-up/view.ts",
      // what the board, the result and the form without JavaScript import by value
      "src/games/size-up/stage.tsx",
      "src/games/size-up/format.ts",
      "src/games/size-up/codec.ts",
      "src/games/estimate-views.ts",
    ],
  },
];

/** Games that still play in the browser from a seed: none. */
const PENDING = new Set<string>();

/**
 * `src/server/` is closed to the client with one exception that is older than these games:
 * the cookie codec, which `src/features/play/persist.ts` shares with the server by design
 * (its header says so). It is allowed only while it stays what it is: a file without a single
 * value import, so it can reach neither data nor server code.
 */
const SHARED_SERVER_FILES = ["src/server/progress.ts"];

/** The entry points named by the design; every "use client" file in `src` is added below. */
const NAMED_STARTS = [
  "src/games/flag-mixer/host.tsx",
  "src/games/size-up/host.tsx",
  "src/features/play/estimate-remote-host.tsx",
  "src/features/play/game-entry-host.tsx",
  "src/features/play/preload-game-host.ts",
];

let checks = 0;
function ok(condition: unknown, message: string): asserts condition {
  checks += 1;
  assert.ok(condition, message);
}

// ── parsing ──────────────────────────────────────────────────────────────────────────────
const parsed = new Map<string, ts.SourceFile>();
function sourceOf(file: string): ts.SourceFile {
  let source = parsed.get(file);
  if (!source) {
    const kind = file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, kind);
    parsed.set(file, source);
  }
  return source;
}

/** "use client" or "use server" when that is the file's first statement. */
function directiveOf(file: string): string | null {
  const first = sourceOf(file).statements[0];
  if (first && ts.isExpressionStatement(first) && ts.isStringLiteral(first.expression)) return first.expression.text;
  return null;
}

/** Specifiers of the imports that survive compilation. */
function valueImports(file: string): string[] {
  const found: string[] = [];
  const source = sourceOf(file);
  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) {
      const clause = statement.importClause;
      // `import "./x.css"` has no clause and runs the file.
      if (!clause) { found.push(statement.moduleSpecifier.text); continue; }
      if (clause.isTypeOnly) continue;
      const bindings = clause.namedBindings;
      const named = bindings && ts.isNamedImports(bindings) ? bindings.elements : null;
      // `import { type A, type B } from` is erased whole; a default or namespace import is a value.
      const erased = !clause.name && named !== null && named.length > 0 && named.every((element) => element.isTypeOnly);
      if (!erased) found.push(statement.moduleSpecifier.text);
    } else if (ts.isExportDeclaration(statement) && statement.moduleSpecifier && ts.isStringLiteral(statement.moduleSpecifier)) {
      if (statement.isTypeOnly) continue;
      const clause = statement.exportClause;
      const erased = clause !== undefined && ts.isNamedExports(clause) && clause.elements.length > 0 && clause.elements.every((element) => element.isTypeOnly);
      if (!erased) found.push(statement.moduleSpecifier.text);
    }
  }
  // `import("…")` anywhere in the file, and `require("…")` should one ever appear.
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && node.arguments.length === 1) {
      const [argument] = node.arguments;
      const dynamic = node.expression.kind === ts.SyntaxKind.ImportKeyword;
      const required = ts.isIdentifier(node.expression) && node.expression.text === "require";
      if ((dynamic || required) && ts.isStringLiteralLike(argument)) found.push(argument.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** The file a specifier names, or null for a package. Throws when a local import resolves to nothing. */
function resolve(from: string, specifier: string): string | null {
  let base: string;
  if (specifier.startsWith("@/")) base = path.join(SRC, specifier.slice(2));
  else if (specifier.startsWith(".")) base = path.resolve(path.dirname(from), specifier);
  else return null;
  const candidates = [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")];
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  throw new Error(`${rel(from)} imports "${specifier}", which resolves to no file`);
}

const isCode = (file: string) => /\.tsx?$/.test(file) && !file.endsWith(".d.ts");

/** Every file reachable from `start` through value imports, with the file it was first reached from. */
function reach(start: string, { stopAtServerActions }: { stopAtServerActions: boolean }): Map<string, string | null> {
  const from = new Map<string, string | null>([[start, null]]);
  const queue = [start];
  while (queue.length) {
    const file = queue.shift();
    if (file === undefined) break;
    // Data, styles and images are leaves. A server action file is a stub in the browser.
    if (!isCode(file)) continue;
    if (stopAtServerActions && file !== start && directiveOf(file) === "use server") continue;
    for (const specifier of valueImports(file)) {
      const target = resolve(file, specifier);
      if (target === null || from.has(target)) continue;
      from.set(target, file);
      queue.push(target);
    }
  }
  return from;
}

function chain(from: Map<string, string | null>, target: string): string {
  const steps: string[] = [];
  for (let at: string | null | undefined = target; at; at = from.get(at)) steps.unshift(rel(at));
  return steps.join("\n      imports ");
}

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (isCode(full)) out.push(full);
  }
  return out;
}

// ── the walk ─────────────────────────────────────────────────────────────────────────────
const everyFile = walk(SRC);
const clientFiles = everyFile.filter((file) => directiveOf(file) === "use client");
const starts = [...new Set([...NAMED_STARTS.map((file) => path.join(ROOT, file)), ...clientFiles])].sort();
for (const file of NAMED_STARTS) ok(existsSync(path.join(ROOT, file)), `${file} exists`);
ok(clientFiles.length >= 20, `"use client" files were found (${clientFiles.length})`);
for (const game of GAMES) ok(directiveOf(path.join(ROOT, game.host)) === "use client", `${game.host} is a client file`);

const ready = GAMES.filter((game) => !PENDING.has(game.slug));
const forbidden = new Map<string, string>();
for (const game of ready) for (const file of game.forbidden) forbidden.set(path.join(ROOT, file), game.slug);
for (const game of GAMES) for (const file of game.forbidden) {
  if (!PENDING.has(game.slug) || existsSync(path.join(ROOT, file))) ok(existsSync(path.join(ROOT, file)), `${file} exists (a renamed file would make this check blind)`);
}
const serverDir = path.join(SRC, "server") + path.sep;
const shared = new Set(SHARED_SERVER_FILES.map((file) => path.join(ROOT, file)));
for (const file of SHARED_SERVER_FILES) {
  const full = path.join(ROOT, file);
  ok(existsSync(full), `${file} exists`);
  const imports = valueImports(full);
  ok(imports.length === 0, `${file} is shared with the client and must import nothing (found ${imports.map((specifier) => `"${specifier}"`).join(", ")})`);
}

const failures: string[] = [];
let edges = 0;
for (const start of starts) {
  const from = reach(start, { stopAtServerActions: true });
  edges += from.size;
  for (const file of from.keys()) {
    const owner = forbidden.get(file);
    if (owner) failures.push(`${rel(start)} reaches ${rel(file)} (${owner}):\n      ${chain(from, file)}`);
    else if (file.startsWith(serverDir) && !shared.has(file)) failures.push(`${rel(start)} reaches the server file ${rel(file)}:\n      ${chain(from, file)}`);
  }
}
checks += starts.length;
if (failures.length) {
  // One chain per target is enough to act on; the count says how wide it is.
  const firstPerTarget = new Map<string, string>();
  for (const failure of failures) { const key = failure.split(" reaches ")[1].split(":")[0]; if (!firstPerTarget.has(key)) firstPerTarget.set(key, failure); }
  assert.fail(`${failures.length} client paths reach a file that holds or deals answers:\n  ${[...firstPerTarget.values()].join("\n  ")}`);
}

// The walk is only worth something if it sees what a bundler sees: prove it on known edges.
{
  const entry = reach(path.join(ROOT, "src/features/play/game-entry-host.tsx"), { stopAtServerActions: true });
  for (const game of GAMES) ok(entry.has(path.join(ROOT, game.host)), `the walk follows import() from the entry host to ${game.host}`);
  const mixer = reach(path.join(ROOT, "src/games/flag-mixer/host.tsx"), { stopAtServerActions: true });
  ok(mixer.has(path.join(SRC, "features/play/estimate-remote-host.tsx")), "the walk follows the Flag Mixer host to the shared estimate host");
  ok(mixer.has(path.join(SRC, "games/flag-mixer/board.tsx")), "the walk follows the Flag Mixer host to its board");
  ok(mixer.has(path.join(SRC, "lib/game-logic/flag-mixer/colour.ts")) && mixer.has(path.join(SRC, "lib/game-logic/flag-mixer/art.ts")), "the walk reaches the colour maths and the flag painter from the Flag Mixer host");
  // The board names rules.ts and view.ts for their types only: erased imports are not edges.
  const boardImports = valueImports(path.join(SRC, "games/flag-mixer/board.tsx"));
  ok(boardImports.includes("@/lib/game-logic/flag-mixer/colour") && !boardImports.includes("@/lib/game-logic/flag-mixer/view") && !boardImports.includes("@/lib/game-logic/flag-mixer/rules"), "a type-only import is not an edge, a value import is");
  const action = path.join(SRC, "app/actions/estimate-session.ts");
  ok(mixer.has(action), "the walk reaches the action file from the Flag Mixer host");
  ok(directiveOf(action) === "use server", "the action file starts with \"use server\"");
  ok(!mixer.has(path.join(SRC, "server/estimate-sessions.ts")), "the walk stops at the action file");
  // Without the stop the same walk does find the server and the data: the stop is what keeps them out.
  const through = reach(path.join(ROOT, "src/games/flag-mixer/host.tsx"), { stopAtServerActions: false });
  ok(through.has(path.join(SRC, "server/estimate-sessions.ts")) && through.has(path.join(SRC, "data/flag-mixer.json")), "walked through the action file, the server and the flag data are found");

  // The same for Size Up: its host reaches the board, the stage and the rules, stops at the action file, and behind that file lie the areas and the outlines.
  const sizeUp = reach(path.join(ROOT, "src/games/size-up/host.tsx"), { stopAtServerActions: true });
  ok(sizeUp.has(path.join(SRC, "features/play/estimate-remote-host.tsx")), "the walk follows the Size Up host to the shared estimate host");
  ok(sizeUp.has(path.join(SRC, "games/size-up/board.tsx")) && sizeUp.has(path.join(SRC, "games/size-up/stage.tsx")), "the walk follows the Size Up host to its board and from there to the stage");
  ok(sizeUp.has(path.join(SRC, "lib/game-logic/size-up/rules.ts")), "the walk reaches the Size Up rules from its host");
  const stageImports = valueImports(path.join(SRC, "games/size-up/stage.tsx"));
  ok(stageImports.length === 1 && stageImports[0] === "@/lib/game-logic/size-up/rules", `the stage imports the rules and nothing else by value (${stageImports.join(", ")})`);
  ok(sizeUp.has(action) && !sizeUp.has(path.join(SRC, "server/estimate-sessions.ts")), "the walk reaches the action file from the Size Up host and stops there");
  const sizeThrough = reach(path.join(ROOT, "src/games/size-up/host.tsx"), { stopAtServerActions: false });
  ok(sizeThrough.has(path.join(SRC, "data/size-up.json")) && sizeThrough.has(path.join(SRC, "data/size-up-shapes.json")) && sizeThrough.has(path.join(SRC, "lib/game-logic/size-up/engine.ts")),
    "walked through the action file, the areas, the outlines and the dealer are found");
  // The form without JavaScript is a server component that draws the same stage: it may not pull the board, which is full of hooks, or the data.
  const form = reach(path.join(SRC, "games/size-up/no-script.tsx"), { stopAtServerActions: true });
  ok(form.has(path.join(SRC, "games/size-up/stage.tsx")) && !form.has(path.join(SRC, "games/size-up/board.tsx")), "the Size Up form without JavaScript draws the stage and does not import the board");
  ok(GAMES[1].forbidden.every((file) => !form.has(path.join(ROOT, file))), "and reaches neither the data nor the dealer");
}

// A pending game still plays from a seed: its host reaches its dealer. When that stops, the list must change.
for (const game of GAMES) {
  if (!PENDING.has(game.slug)) continue;
  const from = reach(path.join(ROOT, game.host), { stopAtServerActions: true });
  const still = game.forbidden.filter((file) => from.has(path.join(ROOT, file)));
  ok(still.length > 0, `${game.slug} is listed as PENDING but its host no longer reaches its data or dealer: take it off the list so its files are checked`);
}

// The positive: what the client is meant to import carries no data.
const dataDirs = [path.join(SRC, "data") + path.sep, path.join(SRC, "lib", "data") + path.sep];
for (const game of ready) {
  for (const file of game.dataFree) {
    const full = path.join(ROOT, file);
    ok(existsSync(full), `${file} exists`);
    for (const specifier of valueImports(full)) {
      ok(!/^@\/(lib\/data|data)(\/|$)/.test(specifier), `${file} imports nothing from @/lib/data or @/data (found "${specifier}")`);
    }
    const from = reach(full, { stopAtServerActions: false });
    for (const reached of from.keys()) {
      ok(!dataDirs.some((dir) => reached.startsWith(dir)) && !reached.endsWith(".json"), `${file} reaches no data file, but:\n      ${chain(from, reached)}`);
    }
  }
}

const pending = GAMES.filter((game) => PENDING.has(game.slug)).map((game) => game.slug);
console.log(`check-estimate-graph: ${starts.length} client entry files, ${edges} reached files, ${checks} assertions, ${ready.map((game) => game.slug).join(" and ")} clean${pending.length ? ` (${pending.join(", ")} still plays in the browser and is not checked yet)` : ""}`);
