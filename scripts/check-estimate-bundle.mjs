// The built client files of the estimation games hold no answer data.
//
// scripts/check-estimate-graph.ts proves on the sources that no client file reaches the data
// of Flag Mixer or Size Up. This check proves the artefact: it reads the production build in
// .next (made by `next build`) and fails if a file under .next/static, which is everything a
// browser can download, contains
//   a flag template of src/data/flag-mixer.json (the five longest, in every spelling a
//     bundler writes text in), or one of its palettes, which are the answers;
//   an outline path of src/data/size-up-shapes.json (the five longest), the area table of
//     src/data/size-up.json, or a file named like one country's outline.
//
// A search that finds nothing proves little by itself, so each needle is first looked for
// where it has to be: in the server build. A needle the server build does not hold in the
// spelling searched for fails the check instead of passing it. The build must also hold the
// board of the game, so a build made before the game existed cannot pass either.
//
// Reads files only. No server, no browser, no request.
//   node --import tsx scripts/check-estimate-bundle.mjs
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const staticDir = join(root, '.next/static');
const serverDir = join(root, '.next/server');
const publicDir = join(root, 'public');

let checks = 0;
const check = (value, label) => { assert.ok(value, label); checks++; };
const json = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'));

function filesUnder(dir) {
  const found = [];
  if (!existsSync(dir)) return found;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...filesUnder(path));
    else if (entry.isFile()) found.push(path);
  }
  return found;
}

/** Fonts and pictures cannot hold the data as text; everything else under .next/static is read. */
const BINARY = new Set(['.woff', '.woff2', '.ttf', '.otf', '.eot', '.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.ico']);

check(existsSync(join(root, '.next/BUILD_ID')) && existsSync(staticDir) && existsSync(serverDir), 'there is a production build in .next (make it with the harness build script first)');
const buildId = readFileSync(join(root, '.next/BUILD_ID'), 'utf8').trim();
const built = statSync(join(root, '.next/BUILD_ID')).mtime;
const clientFiles = filesUnder(staticDir).filter((file) => !BINARY.has(extname(file).toLowerCase()));
const client = clientFiles.map((file) => ({ file: relative(root, file), text: readFileSync(file, 'utf8') }));
const scripts = client.filter((entry) => entry.file.endsWith('.js'));
check(scripts.length >= 20, `the build holds client scripts (${scripts.length})`);
// The server build is searched for the controls only; route files and server chunks, no traces or caches.
const server = filesUnder(serverDir).filter((file) => ['.js', '.rsc', '.html', '.json'].includes(extname(file))).map((file) => ({ file: relative(root, file), text: readFileSync(file, 'utf8') }));

/** The same text the way a bundler may write it: as it is, inside a JSON string, and inside a JSON string that is itself a string literal. */
function spellings(text) {
  const once = JSON.stringify(text).slice(1, -1);
  const twice = JSON.stringify(once).slice(1, -1);
  return [...new Set([text, once, twice, text.replaceAll("'", "\\'")])];
}
/** The longest piece of a text that no bundler has a reason to rewrite: no quote, no backslash, no angle bracket. */
function plainRun(text) {
  return text.split(/["'\\<>\n\r\t]/).reduce((best, piece) => (piece.length > best.length ? piece : best), '');
}
const holders = (where, needles) => where.filter((entry) => needles.some((needle) => entry.text.includes(needle))).map((entry) => entry.file);

/** A needle group: the control (the server build holds it) and the assertion (no client file does). */
function absent(what, needles, { control = true } = {}) {
  if (control) check(holders(server, needles).length > 0, `${what}: the server build holds it in a spelling this check searches for, so the search can find it`);
  const found = holders(client, needles);
  check(found.length === 0, `${what} is in no client file (found in ${found.slice(0, 3).join(', ')})`);
}

// ── Flag Mixer ───────────────────────────────────────────────────────────────────────────────
function flagMixer() {
  // This build holds the board that the server deals for: what its dock says before a mix is in a client script, in both languages.
  check(holders(scripts, ['The striped part is yours. Hue first.']).length > 0 && holders(scripts, ['Gestreift ist dein Teil. Zuerst der Farbton.']).length > 0, 'flag-mixer: this build holds the Flag Mixer board in English and German (build again if the game changed since)');
  const flags = json('src/data/flag-mixer.json').flags;
  check(Array.isArray(flags) && flags.length >= 100, `flag-mixer: the data file lists its flags (${flags.length})`);
  const longest = [...flags].sort((a, b) => b.art.length - a.art.length).slice(0, 5);
  check(longest.length === 5 && longest.every((flag) => flag.art.length >= 1000), 'flag-mixer: the five longest templates are real drawings');
  for (const flag of longest) {
    const head = flag.art.slice(0, 80);
    const run = plainRun(flag.art).slice(0, 80);
    check(run.length >= 40, `flag-mixer: the template of ${flag.iso3} has a plain piece long enough to search for (${run.length})`);
    absent(`flag-mixer: the template of ${flag.iso3}`, [...spellings(head), run]);
  }
  // The palettes are the answers. Three or more packed colours in a row do not occur by chance.
  const palettes = flags.filter((flag) => flag.palette.length >= 3);
  check(palettes.length >= 50, `flag-mixer: palettes of three or more colours (${palettes.length})`);
  const rows = palettes.map((flag) => flag.palette.join(','));
  const inServer = rows.filter((row) => holders(server, [row]).length > 0).length;
  check(inServer >= Math.ceil(rows.length * 0.9), `flag-mixer: the server build holds the palettes as rows of numbers, so the search can find them (${inServer} of ${rows.length})`);
  const leaked = palettes.filter((flag) => holders(client, [flag.palette.join(',')]).length > 0).map((flag) => flag.iso3);
  check(leaked.length === 0, `flag-mixer: no palette is in a client file (${leaked.slice(0, 5).join(', ')})`);
  return `flag-mixer: ${longest.length} templates and ${palettes.length} palettes in no client file`;
}

// ── Size Up ──────────────────────────────────────────────────────────────────────────────────
const ISO3_FILE = /^[A-Z]{3}\.json$/;
/** What a browser could fetch or read of Size Up: its needles in client files, and outline files by name. */
function sizeUpShipped() {
  const shapes = json('src/data/size-up-shapes.json');
  const longest = Object.entries(shapes).sort((a, b) => b[1].d.length - a[1].d.length).slice(0, 5);
  const paths = longest.map(([iso3, shape]) => ({ iso3, needles: spellings(shape.d.slice(0, 60)) }));
  const areaSource = json('src/data/size-up.json').areaSource;
  const named = [...filesUnder(staticDir), ...filesUnder(join(publicDir, 'size-up'))].filter((file) => ISO3_FILE.test(file.split('/').pop())).map((file) => relative(root, file));
  return { paths, areaSource, named, longest };
}
function sizeUp() {
  const shipped = sizeUpShipped();
  check(shipped.longest.length === 5 && shipped.longest.every(([, shape]) => shape.d.length >= 1000), 'size-up: the five longest outlines are real outlines');
  // What the dock of the server-run board says before a size is set, in both languages.
  check(holders(scripts, ['Slide until the size looks right']).length > 0 && holders(scripts, ['Schieb, bis die Gr\u00f6\u00dfe stimmt', 'Schieb, bis die Gr\\xf6\\xdfe stimmt', 'Schieb, bis die Gr\\u00f6\\u00dfe stimmt']).length > 0, 'size-up: this build holds the server-run Size Up board in English and German (build again if the game changed since)');
  for (const { iso3, needles } of shipped.paths) absent(`size-up: the outline of ${iso3}`, needles);
  check(typeof shipped.areaSource === 'string' && shipped.areaSource.length >= 20, 'size-up: the area table names its source');
  absent('size-up: the area table', spellings(shipped.areaSource));
  // The table itself, whatever became of its source line: one entry from the start, the middle and the end of the file,
  // as an object literal, as JSON text and as JSON text inside a string, the ways a bundler writes a JSON module.
  const entries = json('src/data/size-up.json').countries;
  check(Array.isArray(entries) && entries.length >= 100, `size-up: the area table lists its countries (${entries.length})`);
  for (const entry of [entries[0], entries[Math.floor(entries.length / 2)], entries[entries.length - 1]]) {
    const asJson = `"iso3":"${entry.iso3}","area":${entry.area},`;
    absent(`size-up: the area of ${entry.iso3}`, [`iso3:"${entry.iso3}",area:${entry.area},`, asJson, JSON.stringify(asJson).slice(1, -1)]);
  }
  check(shipped.named.length === 0, `size-up: no file a browser can fetch is named like one country's outline (${shipped.named.slice(0, 3).join(', ')})`);
  check(!existsSync(join(publicDir, 'size-up')), 'size-up: public/size-up is gone');
  return `size-up: ${shipped.paths.length} outlines, the area table and the outline files in no client file`;
}

const lines = [flagMixer(), sizeUp()];
console.log(`check-estimate-bundle: ${checks} assertions on build ${buildId} of ${built.toISOString().slice(0, 16).replace('T', ' ')} UTC, ${client.length} client files (${scripts.length} scripts), ${server.length} server files for the controls; ${lines.join('; ')}`);
