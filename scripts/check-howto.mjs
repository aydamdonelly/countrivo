// "How to play": the three sentences and the three pictures of every game, in both languages. Static, no server.
//
//   node --import tsx scripts/check-howto.mjs
//
// Holds what the sheet (src/ui/game-help.tsx) and the article (src/features/seo/game-article.tsx) rely on:
//   - every game and every help topic has three steps in English and German, each at most 90 characters, one or
//     two short sentences, no exclamation mark, no dash used as punctuation, and the German is not the English left over
//   - every step has its picture in both languages: a WebP of exactly 600 x 450 under 32 KB
//   - a picture both languages share exists once, and the list of shared pictures is the same in
//     src/content/table.ts and in scripts/build-howto-images.mjs
//   - every file under public/howto is used, and the script that makes the pictures knows every topic
// The pictures themselves are made by scripts/build-howto-images.mjs; this check never looks at a board.
import { createRequire } from 'node:module';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { helpSteps, stepPicture, tableGames, STEP_PICTURE_TOPICS, SHARED_STEP_PICTURES } = require('../src/content/table.ts');

const WIDTH = 600, HEIGHT = 450, MAX_BYTES = 32 * 1024, MAX_CHARS = 90;
const LOCALES = ['en', 'de'];
let checks = 0;
const failures = [];
const ok = (condition, message) => { checks += 1; if (!condition) failures.push(message); };

/** Width and height of a WebP file from its header (lossy, lossless or extended). */
function webpSize(bytes) {
  if (bytes.length < 30 || bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.toString('latin1', 8, 12) !== 'WEBP') return null;
  const kind = bytes.toString('latin1', 12, 16);
  if (kind === 'VP8 ') return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
  if (kind === 'VP8L') { const bits = bytes.readUInt32LE(21); return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }; }
  if (kind === 'VP8X') return { width: bytes.readUIntLE(24, 3) + 1, height: bytes.readUIntLE(27, 3) + 1 };
  return null;
}

const games = tableGames('en').map(game => game.slug);
ok(games.length === 11, `${games.length} games on the table`);
for (const slug of games) ok(STEP_PICTURE_TOPICS.includes(slug), `${slug}: has no step pictures`);

const used = new Set();
for (const topic of STEP_PICTURE_TOPICS) {
  const steps = Object.fromEntries(LOCALES.map(locale => [locale, helpSteps(topic, locale)]));
  for (const locale of LOCALES) {
    const where = `${topic} (${locale})`;
    ok(steps[locale]?.length === 3, `${where}: three steps`);
    for (const [index, step] of (steps[locale] ?? []).entries()) {
      const at = `${where} step ${index + 1}`;
      ok(step.length >= 20 && step.length <= MAX_CHARS, `${at}: ${step.length} characters, at most ${MAX_CHARS}: "${step}"`);
      ok(!/[!\u2014\u2013]| - /.test(step), `${at}: an exclamation mark or a dash in "${step}"`);
      ok(/[.?]$/.test(step) && step.trim() === step && !/ {2}/.test(step), `${at}: "${step}" does not end as a sentence`);
      ok((step.match(/[.?](?= |$)/g) ?? []).length <= 3, `${at}: more than three sentences in "${step}"`);
      const file = stepPicture(topic, index, locale);
      ok(file, `${at}: no picture`);
      if (!file) continue;
      const shared = SHARED_STEP_PICTURES.includes(`${topic}-${index + 1}`);
      ok(file.startsWith(locale === 'en' || shared ? '/howto/' : `/howto/${locale}/`) && (locale === 'en' || shared || !file.startsWith(`/howto/${topic}`)), `${at}: ${file} is in the wrong folder`);
      used.add(file);
      const disk = path.join('public', file);
      if (!existsSync(disk)) { ok(false, `${at}: ${disk} is missing. Run scripts/build-howto-images.mjs`); continue; }
      const bytes = readFileSync(disk), size = webpSize(bytes);
      ok(size && size.width === WIDTH && size.height === HEIGHT, `${disk}: ${size ? `${size.width} x ${size.height}` : 'not a WebP'}, must be ${WIDTH} x ${HEIGHT}`);
      ok(bytes.length < MAX_BYTES, `${disk}: ${(bytes.length / 1024).toFixed(1)} KB, must be under 32 KB`);
      ok(bytes.length > 2 * 1024, `${disk}: ${bytes.length} bytes is an empty picture`);
    }
  }
  ok(steps.en?.every((step, index) => step !== steps.de?.[index]), `${topic}: a German step is the English one`);
}

// A shared picture exists once.
for (const name of SHARED_STEP_PICTURES) {
  ok(/^[a-z-]+-[123]$/.test(name) && STEP_PICTURE_TOPICS.includes(name.slice(0, -2)), `shared picture ${name}: no such step`);
  ok(!existsSync(`public/howto/de/${name}.webp`), `public/howto/de/${name}.webp exists, but the picture is shared`);
}

// Every file in public/howto is used.
const walk = dir => readdirSync(dir).flatMap(name => { const at = path.join(dir, name); return statSync(at).isDirectory() ? walk(at) : [at]; });
for (const file of walk('public/howto')) ok(used.has(`/${path.relative('public', file).split(path.sep).join('/')}`), `${file} is used by no step`);

// The script that makes the pictures knows every topic and shares the same pictures.
const builder = readFileSync('scripts/build-howto-images.mjs', 'utf8');
for (const topic of STEP_PICTURE_TOPICS) ok(new RegExp(`\\n  '?${topic}'?: async g =>`).test(builder), `scripts/build-howto-images.mjs makes no pictures for ${topic}`);
const sharedThere = /const SHARED = new Set\(\[([^\]]*)\]\)/.exec(builder)?.[1].split(',').map(name => name.trim().replace(/['"]/g, '')).filter(Boolean) ?? null;
ok(sharedThere && sharedThere.slice().sort().join() === SHARED_STEP_PICTURES.slice().sort().join(), `shared pictures differ: the script has ${sharedThere}, the table ${SHARED_STEP_PICTURES}`);

if (failures.length) { console.error(failures.map(line => `FAIL ${line}`).join('\n')); console.error(`${failures.length} of ${checks} checks failed`); process.exit(1); }
console.log(`How to play: ${checks} checks passed (${STEP_PICTURE_TOPICS.length} topics, ${used.size} pictures)`);
