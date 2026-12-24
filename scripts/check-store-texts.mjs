// The App Store drafts in docs/store: every field inside Apple's limit, the number of games right, no word
// the store forbids. Static, reads one file. Run: node scripts/check-store-texts.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const file = 'docs/store/2026-12-24-app-store-texts.md';
const text = readFileSync(file, 'utf8');
const fields = new Map();
for (const match of text.matchAll(/<!-- field: ([a-zA-Z-]+)\.([a-z]+) max (\d+) (chars|bytes) -->\n```\n([\s\S]*?)\n```/g)) {
  const [, locale, name, max, unit, body] = match;
  fields.set(`${locale}.${name}`, { locale, name, max: Number(max), unit, body });
}
let checks = 0;
const check = (value, label) => { assert.ok(value, label); checks += 1; };

for (const key of ['en.name', 'de.name', 'en.subtitle', 'de.subtitle', 'en.keywords', 'de.keywords', 'en.promo', 'de.promo', 'en.description', 'de.description', 'en.whatsnew', 'de.whatsnew']) check(fields.has(key), `${key} is drafted`);
const LIMITS = { name: [30, 'chars'], subtitle: [30, 'chars'], keywords: [100, 'bytes'], promo: [170, 'chars'], description: [4000, 'chars'], whatsnew: [4000, 'chars'] };
const lengths = [];
for (const [key, field] of fields) {
  const [max, unit] = LIMITS[field.name];
  check(field.max === max && field.unit === unit, `${key} is measured against Apple's limit (${max} ${unit})`);
  const size = unit === 'bytes' ? Buffer.byteLength(field.body, 'utf8') : [...field.body].length;
  check(size <= max, `${key}: ${size} of ${max} ${unit}`);
  check(size >= (field.name === 'description' ? 1200 : field.name === 'whatsnew' ? 80 : max * 0.8), `${key} uses its room (${size} of ${max})`);
  check(!/[!\u2014\u2013]/.test(field.body) && !/\p{Extended_Pictographic}/u.test(field.body), `${key}: no exclamation mark, dash or emoji`);
  lengths.push(`${key} ${size}/${max}`);
}

// Keywords: commas without spaces, no repeat, nothing that name or subtitle already holds, no other app's name.
const words = value => value.toLowerCase().split(/[^a-zäöüß]+/).filter(Boolean);
for (const locale of ['en', 'de', 'en-GB']) {
  const field = fields.get(`${locale}.keywords`);
  if (!field) continue;
  const list = field.body.split(',');
  check(!/\s/.test(field.body) && list.every(word => /^[a-zäöüß]+$/.test(word)), `${locale} keywords are plain words separated by commas`);
  check(new Set(list).size === list.length, `${locale} keywords repeat nothing`);
  const base = locale === 'en-GB' ? 'en' : locale;
  const taken = new Set([...words(fields.get(`${base}.name`).body), ...words(fields.get(`${base}.subtitle`).body)]);
  check(list.every(word => !taken.has(word) && !taken.has(`${word}s`) && !taken.has(word.replace(/s$/, ''))), `${locale} keywords repeat no word of name or subtitle`);
  check(list.every(word => !['wordle', 'worldle', 'globle', 'geoguessr', 'seterra', 'app', 'game', 'games', 'free', 'best'].includes(word)), `${locale} keywords hold no other app's name and no word Apple rejects`);
}

// The number of games, and the nine by name.
const GAMES = ['Higher or Lower', 'GeoWordle', 'Flag Quiz', 'Pinpoint', 'Size Up', 'Stat Guesser', 'Flag Mixer', 'Blind Pick', 'Country Draft'];
for (const locale of ['en', 'de']) {
  const description = fields.get(`${locale}.description`).body;
  for (const game of GAMES) check(description.includes(`• ${game}:`), `${locale} description names ${game}`);
  check(JSON.stringify(GAMES) === JSON.stringify([...description.matchAll(/^• ([A-Za-z ]+):/gm)].map(match => match[1]).filter(name => GAMES.includes(name))), `${locale} description lists the nine in the order of the day`);
  for (const name of ['promo', 'description', 'whatsnew']) {
    const body = fields.get(`${locale}.${name}`).body;
    check(!/\b(six|seven|eight|sechs|sieben|acht)\b (new |daily |short |neue |kurze |tägliche )?(geograph|geograf|games|spiele|dailies|rätsel)/i.test(body), `${locale} ${name} names no old number of games`);
    check(/\b(nine|neun)\b/i.test(body), `${locale} ${name} says nine`);
  }
  check(!/auf englisch\.|in english only/i.test(description), `${locale} description no longer says the games are English only`);
  check(!/\b(best|#1|number one|beste[rsn]?)\b/i.test(fields.get(`${locale}.subtitle`).body + fields.get(`${locale}.name`).body), `${locale} name and subtitle make no claim`);
}
check(fields.get('de.name').body !== fields.get('en.name').body && fields.get('de.keywords').body !== fields.get('en.keywords').body, 'The German name and keywords are their own, not the English ones');
check(/^Countrivo: /.test(fields.get('de.name').body) && /^Countrivo: /.test(fields.get('en.name').body), 'Both names start with the brand');

// Captions: ten scenes, both languages, short enough for one line of a picture.
const rows = [...text.matchAll(/^\| (\d+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|$/gm)];
check(rows.length === 10, 'Ten screenshot scenes');
for (const [, number, , english, german] of rows) check(english.trim().length <= 34 && german.trim().length <= 36 && !/[!\u2014]/.test(english + german), `Caption ${number} fits one line in both languages`);

console.log(`Store texts: ${checks} checks passed. ${lengths.join(', ')}.`);
