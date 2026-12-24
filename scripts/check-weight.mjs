// What reaches a browser stays light.
//
// The pages people land on carried the coastline (249 KB), the borders (62 KB), the outline of every country
// (351 KB) and the whole country table (58 KB) in their scripts, the first two once more in their HTML. This
// check holds what replaced that:
//
//  1. The files under public/maps and src/data/map-base.json are what scripts/build-map-files.mjs writes from
//     the data, and src/data/country-briefs.json is what scripts/build-country-briefs.mjs writes.
//  2. No file that runs in the browser ("use client" and everything it imports, lazily or not) reaches a data
//     file that belongs to the server: the country table, the geometry, the coast, the outlines, the statistics.
//     The two known exceptions are named with their reason.
//  3. A game's own scripts stay under a budget, so the next heavy import is seen when it is made.
//  4. If a production build stands in .next, nothing under .next/static holds the coast, an outline or a whole
//     country record. A needle that must be in the server build is looked for there first, so a search that
//     finds nothing cannot pass by a wrong spelling.
//     A page waits for few stylesheets before it paints: counted and weighed per page from the build's manifests.
//  5. The games keep their secrets with the new arrangement: a Pinpoint board that has not dropped its pin
//     carries no outline, and a GeoWordle board carries only the outlines of its guesses.
//
// Reads files only. No server, no browser, no request.   node --import tsx scripts/check-weight.mjs
// WEIGHT_SAY=1 prints the figure of every game and page, WEIGHT_OF=geo-wordle the heaviest files of one game.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const require = createRequire(path.join(root, 'package.json'));
const esbuild = createRequire(require.resolve('tsx/package.json'))('esbuild');
let checks = 0;
const check = (value, label) => { assert.ok(value, label); checks += 1; };
const read = file => readFileSync(path.join(root, file), 'utf8');
const json = file => JSON.parse(read(file));

// 1. Generated files are fresh.
for (const script of ['build-map-files.mjs', 'build-country-briefs.mjs']) {
  const run = spawnSync(process.execPath, [path.join(root, 'scripts', script), '--check'], { encoding: 'utf8' });
  check(run.status === 0, `${script} --check: ${run.stderr || run.stdout}`);
}
const base = json('src/data/map-base.json');
for (const key of ['land', 'borders', 'outlines']) check(/^\/maps\/[a-z]+\.[0-9a-f]{10}\.(svg#[a-z]|json)$/.test(base[key]), `map-base.json names a file by its content: ${base[key]}`);
check(base.coarse.length < 16_000, `the coarse coast of the first HTML stays small (${base.coarse.length} bytes)`);
check(/source: '\/maps\/:path\*'[\s\S]{0,160}immutable/.test(read('next.config.ts')), 'next.config.ts caches /maps/ for ever');
const outlines = json(`public${base.outlines}`), serverPaths = json('src/data/map-country-paths.json');
check(Object.keys(outlines).join() === Object.keys(serverPaths).join(), 'the outlines file holds the countries of the board map, no more');

// 2. and 3. What the client files import.
const walk = dir => readdirSync(dir).flatMap(name => { const file = path.join(dir, name); return statSync(file).isDirectory() ? walk(file) : /\.tsx?$/.test(name) ? [file] : []; });
const directive = text => /^\s*(?:\/\*[\s\S]*?\*\/\s*|\/\/[^\n]*\n\s*)*["']use (client|server)["']/.exec(text)?.[1] ?? null;
const clients = walk(path.join(root, 'src')).filter(file => directive(readFileSync(file, 'utf8')) === 'client');
check(clients.length >= 60, `"use client" files were found (${clients.length})`);
const empty = { contents: 'module.exports = new Proxy({}, { get: () => () => null });', loader: 'js' };
const cut = { name: 'cut', setup(build) {
  build.onResolve({ filter: /^(server-only|next|next\/.*|node:.*)$/ }, args => ({ path: args.path, namespace: 'cut' }));
  build.onLoad({ filter: /.*/, namespace: 'cut' }, () => empty);
  build.onLoad({ filter: /\.css$/ }, () => ({ contents: '', loader: 'js' }));
  // A "use server" file reaches the browser as a reference, never as code.
  build.onLoad({ filter: /\.tsx?$/ }, args => directive(readFileSync(args.path, 'utf8')) === 'server' ? empty : undefined);
} };
const built = await esbuild.build({ entryPoints: clients, bundle: true, write: false, outdir: 'out', splitting: true, minify: true, metafile: true, plugins: [cut],
  alias: { '@': path.join(root, 'src') }, jsx: 'automatic', format: 'esm', external: ['react', 'react-dom', 'react/jsx-runtime'], logLevel: 'silent' });
const inputs = built.metafile.inputs, rel = file => path.relative(root, path.resolve(file));
const bytes = new Map();
for (const output of Object.values(built.metafile.outputs)) for (const [file, part] of Object.entries(output.inputs)) bytes.set(file, (bytes.get(file) ?? 0) + part.bytesInOutput);

/** Everything an entry reaches, with the file that brought each one in. `lazy` follows `import()` too. */
function reach(entry, lazy) {
  const start = Object.keys(inputs).find(key => path.resolve(key) === entry);
  const from = new Map([[start, null]]), queue = [start];
  while (queue.length) {
    const at = queue.shift();
    for (const link of inputs[at]?.imports ?? []) {
      if (link.external || (!lazy && link.kind === 'dynamic-import') || from.has(link.path)) continue;
      from.set(link.path, at); queue.push(link.path);
    }
  }
  return from;
}
const chain = (from, file) => { const steps = []; for (let at = file; at; at = from.get(at)) steps.push(rel(at)); return steps.join(' < '); };

/** Data of the server. A browser gets what it needs of it in a view, or as a file under public/maps. */
const SERVER_DATA = ['countries.json', 'geography.json', 'geography-coastline.json', 'client-coastline.json', 'client-map-borders.json', 'map-country-paths.json', 'world-atlas.json',
  'stats.json', 'ranks.json', 'borders.json', 'draft-records.json', 'draft-pool.json', 'draft-pool-v3.json', 'draft-pool-v4.json', 'draft-biographies.json', 'figures.json', 'figure-credits.json',
  'flag-mixer.json', 'size-up.json', 'size-up-shapes.json', 'silhouettes.json', 'country-stories.json', 'weekly-places.json', 'clay-og.json', 'categories.json'].map(name => `src/data/${name}`);
/** Atlases that still travel in a script, each with the one file that may bring it and why. */
const KNOWN = {
  'src/data/client-world-atlas.json': { by: ['src/features/quiz/map-geometry.ts'], why: 'the map quiz tests every tap against every outline while it runs; it is a page of its own, not a landing board' },
  'src/data/page-world-atlas.json': { by: ['src/features/seo/world-map.tsx', 'src/features/seo/name-them-all-map.ts'], why: 'the world map of /countries is its links, and the continent quiz of a list colours its countries one by one' },
};
const problems = [];
for (const entry of clients) {
  const from = reach(entry, true);
  for (const file of from.keys()) {
    const name = rel(file);
    if (SERVER_DATA.includes(name)) problems.push(`${chain(from, file)}`);
    if (KNOWN[name]) { let at = file; while (from.get(at) && /^src\/lib\/data\//.test(rel(from.get(at)))) at = from.get(at); if (!KNOWN[name].by.includes(rel(from.get(at) ?? ''))) problems.push(`${name} came in by another way: ${chain(from, file)}`); }
  }
}
check(problems.length === 0, `no client file reaches the server's data:\n  ${[...new Set(problems)].slice(0, 12).join('\n  ')}`);

/** The nine dailies and the two drills: what a host brings with it at once, minified, without React and Next. */
const HOST_BUDGET_KB = 246;
const hosts = readdirSync(path.join(root, 'src/games'), { withFileTypes: true }).filter(entry => entry.isDirectory() && existsSync(path.join(root, 'src/games', entry.name, 'host.tsx'))).map(entry => entry.name);
check(hosts.length >= 11, `every game has a host (${hosts.length})`);
for (const slug of hosts) {
  const from = reach(path.join(root, 'src/games', slug, 'host.tsx'), false);
  const size = [...from.keys()].reduce((sum, file) => sum + (bytes.get(file) ?? 0), 0), heavy = [...from.keys()].filter(file => (bytes.get(file) ?? 0) > 20 * 1024);
  if (process.env.WEIGHT_SAY) console.log(`${slug}: ${(size / 1024).toFixed(1)} KB`);
  if (process.env.WEIGHT_OF === slug) for (const file of [...from.keys()].sort((a, b) => (bytes.get(b) ?? 0) - (bytes.get(a) ?? 0)).slice(0, 30)) console.log(`  ${((bytes.get(file) ?? 0) / 1024).toFixed(1).padStart(5)} KB  ${rel(file)}`);
  check(size < HOST_BUDGET_KB * 1024, `${slug}: the host brings ${Math.round(size / 1024)} KB, under ${HOST_BUDGET_KB}`);
  check(heavy.length === 0, `${slug}: no single file over 20 KB comes with the host: ${heavy.map(file => `${rel(file)} ${Math.round(bytes.get(file) / 1024)} KB`).join(', ')}`);
}
// The atlas of the map quiz is fetched when a map is asked for (src/features/quiz/map-quiz-entry.tsx). A flag or
// capital quiz, which shares its page with the map topics, must not bring it along: it was 103 KB over the line.
const atlasAtOnce = clients.filter(entry => reach(entry, false).has(Object.keys(inputs).find(key => rel(key) === 'src/data/client-world-atlas.json'))).map(rel).sort();
check(atlasAtOnce.join() === 'src/features/quiz/map-quiz.tsx', `only the map quiz itself holds the atlas without waiting; every other client file reaches it through an import(): ${atlasAtOnce.join(', ')}`);
check(/dynamic\(\(\) => import\("\.\/map-quiz"\)/.test(read('src/features/quiz/map-quiz-entry.tsx')) && /from "\.\/map-quiz-entry"/.test(read('src/features/quiz/map-board.tsx')), 'the map board asks for the map quiz through its lazy entry');

for (const slug of ['geo-wordle', 'pinpoint']) {
  const from = reach(path.join(root, 'src/games', slug, 'host.tsx'), true);
  check(![...from.keys()].some(file => /map-country-paths|coastline|map-borders\.json/.test(file)), `${slug}: no coast, border or outline is imported, lazily or not`);
}

// 4. The build, if there is one.
const staticDir = path.join(root, '.next/static'), serverDir = path.join(root, '.next/server');
const filesUnder = dir => !existsSync(dir) ? [] : readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? filesUnder(path.join(dir, entry.name)) : [path.join(dir, entry.name)]);
if (existsSync(staticDir) && existsSync(serverDir)) {
  const browser = filesUnder(staticDir).filter(file => /\.(js|css|json|html|txt)$/.test(file)).map(file => [file, readFileSync(file, 'utf8')]);
  const server = filesUnder(serverDir).filter(file => /\.(js|json|html|rsc|body)$/.test(file)).map(file => readFileSync(file, 'utf8'));
  check(browser.length > 20, `.next/static holds the browser's files (${browser.length})`);
  const coast = json('src/data/client-coastline.json').land, borders = json('src/data/client-map-borders.json').borders;
  const longest = Object.values(serverPaths).sort((a, b) => b.length - a.length)[0];
  const needles = [
    { what: 'the coastline', text: coast.slice(2000, 2080), onServer: false },
    { what: 'the borders', text: borders.slice(2000, 2080), onServer: false },
    { what: 'the outline of a country', text: longest.slice(2000, 2080), onServer: true },
    { what: 'a whole country record', text: '"flagSvgPath"', alt: 'flagSvgPath:', onServer: true },
  ];
  for (const needle of needles) {
    const spellings = [needle.text, needle.alt].filter(Boolean);
    if (needle.onServer) check(server.some(text => spellings.some(s => text.includes(s))), `${needle.what} is in the server build in the spelling searched for`);
    const hit = browser.find(([, text]) => spellings.some(s => text.includes(s)));
    check(!hit, `${needle.what} is in no file a browser downloads${hit ? `: ${rel(hit[0])}` : ''}`);
  }
  // The same data in the short form of the files under public/maps must not have crept into a script either.
  const landFile = read(`public${base.land.split('#')[0]}`), short = landFile.slice(3000, 3080);
  check(!browser.some(([, text]) => text.includes(short)), 'the coast file is in no script');
  // What a page waits for before it paints: the stylesheets of its entry. There were 21 on the home and 16 on a
  // game page (25 and 23 with the ones the first HTML added on its way down). The limits are what was reached on
  // 24 December 2026 plus a little; the gzip sizes include the copy every rule has for old browsers.
  const PAGE_STYLES = {
    'app/(en)/(play)/page': { files: 8, kb: 68 }, 'app/de/(play)/page': { files: 8, kb: 68 },
    'app/(en)/(play)/games/[slug]/page': { files: 5, kb: 60 }, 'app/de/(play)/games/[slug]/page': { files: 5, kb: 60 },
    'app/(en)/(play)/quiz/[slug]/page': { files: 6, kb: 62 }, 'app/(en)/(play)/world-map-quiz/page': { files: 6, kb: 62 },
    'app/(en)/(app)/leaderboard/page': { files: 7, kb: 42 }, 'app/(en)/(seo)/countries/[slug]/page': { files: 4, kb: 34 },
  };
  const gz = new Map();
  for (const [entry, limit] of Object.entries(PAGE_STYLES)) {
    const file = path.join(serverDir, `${entry}_client-reference-manifest.js`);
    check(existsSync(file), `${entry} has a manifest in the build`);
    const sandbox = { globalThis: { __RSC_MANIFEST: {} } };
    new Function('globalThis', readFileSync(file, 'utf8'))(sandbox.globalThis);   // The manifest is a script that fills one object.
    const named = Object.entries(Object.values(sandbox.globalThis.__RSC_MANIFEST)[0].entryCSSFiles ?? {}).find(([key]) => key.endsWith(`/${entry}`))?.[1] ?? [];
    const sheets = named.map(sheet => sheet.path);
    check(sheets.length > 1, `${entry} names its stylesheets (${sheets.length})`);
    for (const sheet of sheets) if (!gz.has(sheet)) gz.set(sheet, gzipSync(readFileSync(path.join(root, '.next', sheet))).length);
    const kb = Math.round(sheets.reduce((sum, sheet) => sum + gz.get(sheet), 0) / 1024);
    if (process.env.WEIGHT_SAY) console.log(`${entry}: ${sheets.length} stylesheets, ${kb} KB`);
    check(sheets.length <= limit.files, `${entry} waits for ${sheets.length} stylesheets, at most ${limit.files}`);
    check(kb <= limit.kb, `${entry} waits for ${kb} KB of styles, at most ${limit.kb}`);
  }
} else console.log('No production build in .next: the built files were not searched.');

// 5. Secrets.
const { createPinpoint, dropPin, pinpointView } = await import('../src/lib/game-logic/pinpoint/engine.ts');
const { geoWordleView } = await import('../src/lib/game-logic/geo-wordle/engine.ts');
let seed = 11; const rng = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const placing = createPinpoint(rng), before = JSON.stringify(pinpointView(placing, 'en'));
check(!/[ML]-?\d+\.?\d*,-?\d/.test(before), 'a Pinpoint board without a pin carries no outline');
const revealed = dropPin(placing, 20, 0), view = pinpointView(revealed, 'en');
check(view.current && view.current.path.length > 10, 'the reveal carries the outline of its country');
check(view.current.nearer.every(near => view.current.cost > 0 && typeof near.path === 'string' && near.path === serverPaths[near.iso3]), 'the countries that lay nearer bring their outlines with the reveal');
if (view.nextView) check(!/[ML]-?\d+\.?\d*,-?\d/.test(JSON.stringify(view.nextView)), 'the next round of Pinpoint is a name without an outline');
const geo = geoWordleView({ answerIso3: 'FRA', guesses: [], clueAt: null, phase: 'playing' }, 'en');
check(geo.answerPath === null && Object.keys(geo.guessPaths).length === 0, 'a fresh GeoWordle board carries no outline');

console.log(`check-weight: ${checks} checks passed`);
