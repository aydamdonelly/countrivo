// Runs the check scripts of one group from scripts/checks.tsv, one after the other, and says what each one said.
//   node scripts/check-all.mjs list                 the groups and their scripts
//   node scripts/check-all.mjs static               everything that needs no server, database or browser
//   node scripts/check-all.mjs pw|server|prod       needs PLAYWRIGHT_MODULE; server and prod also COUNTRIVO_QA_BASE on localhost
//   node scripts/check-all.mjs check-day-table.ts   single scripts by file name
// Group "never" is refused. A script named check-* that the list does not know stops the run: classify it first.
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';

const HELPERS = new Set(['check-all.mjs', 'check-seo-font.ts', 'check-seo-png.mjs']);
const rows = readFileSync('scripts/checks.tsv', 'utf8').split('\n').filter((line) => line && !line.startsWith('#')).map((line) => { const [file, group, args, what] = line.split('\t'); return { file, group, args: args === '-' ? [] : args.split(' '), what }; });
const listed = new Set(rows.map((row) => row.file));
const files = readdirSync('scripts').filter((name) => /^check-.*\.(mjs|ts|sql)$/.test(name) && !HELPERS.has(name));
const unknown = files.filter((name) => !listed.has(name)), gone = rows.filter((row) => !files.includes(row.file)).map((row) => row.file);
if (unknown.length || gone.length) { console.error(`check-all: scripts/checks.tsv is out of date. Not listed: ${unknown.join(', ') || 'none'}. Listed but missing: ${gone.join(', ') || 'none'}.`); process.exit(2); }

const wanted = process.argv.slice(2);
const GROUPS = ['static', 'pw', 'server', 'prod', 'never'];
if (!wanted.length || wanted[0] === 'list') {
  for (const group of GROUPS) console.log(`${group} (${rows.filter((row) => row.group === group).length})\n${rows.filter((row) => row.group === group).map((row) => `  ${row.file}`).join('\n')}`);
  process.exit(wanted.length ? 0 : 2);
}
const chosen = wanted.flatMap((name) => GROUPS.includes(name) ? rows.filter((row) => row.group === name) : rows.filter((row) => row.file === name));
const missing = wanted.filter((name) => !GROUPS.includes(name) && !listed.has(name));
if (missing.length) { console.error(`check-all: not in scripts/checks.tsv: ${missing.join(', ')}`); process.exit(2); }
if (chosen.some((row) => row.group === 'never')) { console.error(`check-all: refused. ${chosen.filter((row) => row.group === 'never').map((row) => row.file).join(', ')} write to the production database or call an outside service.`); process.exit(2); }

const base = process.env.COUNTRIVO_QA_BASE, db = process.env.COUNTRIVO_QA_DB;
if (chosen.some((row) => row.group !== 'static') && !process.env.PLAYWRIGHT_MODULE) { console.error('check-all: set PLAYWRIGHT_MODULE to an installed playwright-core/index.mjs.'); process.exit(2); }
if (chosen.some((row) => row.group === 'server' || row.group === 'prod')) {
  let host = '';
  try { host = new URL(base ?? '').hostname; } catch { /* Reported below. */ }
  if (!['localhost', '127.0.0.1'].includes(host)) { console.error('check-all: set COUNTRIVO_QA_BASE to the local server, such as http://localhost:3000. These checks never run against a real host.'); process.exit(2); }
}

let failed = 0, skipped = 0;
for (const row of chosen) {
  if (row.args.includes('{db}') && !db) { console.log(`SKIP  ${row.file}  needs COUNTRIVO_QA_DB, the port of a local test database`); skipped++; continue; }
  const args = row.args.map((arg) => arg.replace('{base}', base ?? '').replace('{db}', db ?? ''));
  const started = Date.now();
  const run = spawnSync(process.execPath, ['--import', 'tsx', `scripts/${row.file}`, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
  const lines = `${run.stdout}\n${run.stderr}`.split('\n').map((line) => line.trim()).filter(Boolean);
  const ok = run.status === 0;
  const said = ok ? lines.at(-1) : lines.find((line) => /AssertionError|Error:|Timeout \d+ms/.test(line)) ?? lines.at(-1);
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${row.file}  ${((Date.now() - started) / 1000).toFixed(1)} s  ${(said ?? '').slice(0, 160)}`);
}
console.log(`check-all: ${chosen.length - failed - skipped} passed, ${failed} failed, ${skipped} skipped of ${chosen.length}.`);
process.exit(failed ? 1 : 0);
