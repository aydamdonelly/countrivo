// Every page loads the rules of what it shows. Static: reads src, starts nothing.
//
// A stylesheet reaches a page only through the imports of that page and of the layouts above it. A component that
// writes a class whose rules live in the stylesheet of another page looks right after a visit to that page and
// bare when its own page is opened first (the You page showed "All nine played" unstyled that way: its rules
// stood in leaderboard.css). For every page this check follows the imports, collects the stylesheets on the way
// and asks of every class a reached file writes as plain text: if a stylesheet in src has rules for it, one of
// the stylesheets of this page must have them.
//
// What it cannot see: a class put together at run time (`${a}-on`). What it sees too much of: a file with two
// components of which a page shows one. Such a case is named in SHOWN_ELSEWHERE with the reason, never skipped
// without one.
//
//   node scripts/check-css-reach.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(root, 'src');

/** `file class`: the file is reached by pages that never render the part of it that writes the class. */
const SHOWN_ELSEWHERE = new Map([
]);

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}
const all = walk(SRC), allSet = new Set(all);
const text = new Map();
const read = file => { if (!text.has(file)) text.set(file, fs.readFileSync(file, 'utf8')); return text.get(file); };

const EXT = ['', '.ts', '.tsx', '.css', '.mjs', '.js', '/index.ts', '/index.tsx'];
function resolve(from, spec) {
  const base = spec.startsWith('@/') ? path.join(SRC, spec.slice(2)) : spec.startsWith('.') ? path.resolve(path.dirname(from), spec) : null;
  if (!base) return null;
  for (const ext of EXT) if (allSet.has(base + ext)) return base + ext;
  return null;
}
const importsOf = new Map();
function imports(file) {
  if (importsOf.has(file)) return importsOf.get(file);
  const source = read(file), found = new Set();
  const patterns = /\.css$/.test(file) ? [/@import\s+(?:url\()?["']([^"']+)["']/g]
    : [/\bimport\s+(?:type\s+)?(?:[^"';]*?\sfrom\s+)?["']([^"']+)["']/g, /\bexport\s+[^"';]*?\sfrom\s+["']([^"']+)["']/g, /\bimport\(\s*["']([^"']+)["']\s*\)/g, /\brequire\(\s*["']([^"']+)["']\s*\)/g];
  for (const pattern of patterns) for (const match of source.matchAll(pattern)) {
    const target = resolve(file, match[1]);
    if (target) found.add(target);
  }
  importsOf.set(file, [...found]);
  return importsOf.get(file);
}

// Which classes a stylesheet has rules for.
const classesOf = new Map();
function classes(sheet) {
  if (!classesOf.has(sheet)) classesOf.set(sheet, new Set([...read(sheet).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\.(-?[A-Za-z_][\w-]*)/g)].map(match => match[1])));
  return classesOf.get(sheet);
}
const sheets = all.filter(file => file.endsWith('.css'));
const ruled = new Map();
for (const sheet of sheets) for (const name of classes(sheet)) { if (!ruled.has(name)) ruled.set(name, []); ruled.get(name).push(sheet); }

// Which classes a file writes as plain text: className="a b", className={"a"}, and the quoted pieces of a className expression.
const writtenOf = new Map();
function written(file) {
  if (writtenOf.has(file)) return writtenOf.get(file);
  const names = new Set();
  if (/\.tsx$/.test(file)) {
    const source = read(file);
    for (const match of source.matchAll(/className=(?:"([^"]*)"|\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\})/g)) {
      const pieces = match[1] !== undefined ? [match[1]] : [...match[2].matchAll(/"([^"]*)"|'([^']*)'|`([^`$]*)`/g)].map(piece => piece[1] ?? piece[2] ?? piece[3]);
      for (const piece of pieces) for (const name of piece.split(/\s+/)) if (/^-?[A-Za-z_][\w-]*$/.test(name)) names.add(name);
    }
  }
  writtenOf.set(file, names);
  return names;
}

const rel = file => path.relative(root, file);
const pages = all.filter(file => /^page\.tsx$/.test(path.basename(file)) && file.startsWith(path.join(SRC, 'app') + path.sep));
let failures = 0, looked = 0;
const said = new Set(), excused = new Set();
for (const page of pages) {
  const roots = [page];
  for (let dir = path.dirname(page); dir.startsWith(path.join(SRC, 'app')); dir = path.dirname(dir)) for (const name of ['layout.tsx', 'template.tsx']) if (allSet.has(path.join(dir, name))) roots.push(path.join(dir, name));
  const reached = new Set(roots), queue = [...roots];
  while (queue.length) for (const target of imports(queue.pop())) if (!reached.has(target)) { reached.add(target); queue.push(target); }
  const here = new Set();
  for (const file of reached) if (file.endsWith('.css')) for (const name of classes(file)) here.add(name);
  for (const file of reached) for (const name of written(file)) {
    if (!ruled.has(name)) continue;
    looked += 1;
    if (here.has(name)) continue;
    const key = `${rel(file)} ${name}`;
    if (SHOWN_ELSEWHERE.has(key)) { excused.add(key); continue; }
    if (said.has(key)) continue;
    said.add(key);
    failures += 1;
    console.error(`FAIL ${rel(page)} reaches ${rel(file)}, which writes .${name}; its rules stand only in ${ruled.get(name).map(rel).join(', ')}, which that page does not load`);
  }
}
for (const key of SHOWN_ELSEWHERE.keys()) if (!excused.has(key)) { failures += 1; console.error(`FAIL the exception "${key}" excuses nothing any more: remove it`); }
if (pages.length < 20 || sheets.length < 20 || looked < 2000) { failures += 1; console.error(`FAIL the check saw too little to mean anything: ${pages.length} pages, ${sheets.length} stylesheets, ${looked} classes looked at`); }
console.log(`check-css-reach: ${pages.length} pages, ${sheets.length} stylesheets, ${looked} written classes with rules looked at, ${excused.size} named exception(s), ${failures} failure(s)`);
if (failures) process.exit(1);
