#!/usr/bin/env node
/*
 * Checks the authored stories in scripts/data/country-stories.mjs and writes src/data/country-stories.json,
 * keyed by ISO alpha-3 code. Every playable country has exactly one story.
 * Run: node scripts/build-country-stories.mjs   (--check compares only and exits 1 on a difference)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COUNTRY_STORIES } from './data/country-stories.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TARGET = join(ROOT, 'src/data/country-stories.json');
const read = (name) => JSON.parse(readFileSync(join(ROOT, 'src/data', name), 'utf8'));
const countries = new Map(read('countries.json').map((country) => [country.iso3, country]));
const german = read('country-names-de.json');
const pool = read('sovereign.json');

const LIMITS = { clue: { en: 125, de: 145 }, story: { en: 190, de: 220 } };
const problems = [];
const seen = new Set();
const fold = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** Whole words only: the clue about Oman may say "Roman". */
const mentions = (text, name) => new RegExp(`(^|[^\\p{L}])${fold(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'u').test(fold(text));

for (const entry of COUNTRY_STORIES) {
  const country = countries.get(entry.iso3), where = `${entry.iso3}`;
  if (!country || !pool.includes(entry.iso3)) { problems.push(`${where}: not a playable country`); continue; }
  if (seen.has(entry.iso3)) problems.push(`${where}: told twice`);
  seen.add(entry.iso3);
  for (const part of ['clue', 'story']) for (const locale of ['en', 'de']) {
    const text = entry[part]?.[locale] ?? '';
    if (text.length < 40) problems.push(`${where}: ${part} ${locale} is missing or too short`);
    if (text.length > LIMITS[part][locale]) problems.push(`${where}: ${part} ${locale} has ${text.length} characters, ${LIMITS[part][locale]} allowed`);
    if (/[!\u2014\u2013]/.test(text)) problems.push(`${where}: ${part} ${locale} has an exclamation mark or a dash`);
    if (text !== text.trim() || /\s{2}/.test(text)) problems.push(`${where}: ${part} ${locale} has stray spaces`);
  }
  for (const name of [country.displayName, country.name, country.capital]) if (name && mentions(entry.clue.en, name)) problems.push(`${where}: the English clue names ${name}`);
  for (const name of [german[entry.iso3], country.capital]) if (name && mentions(entry.clue.de, name)) problems.push(`${where}: the German clue names ${name}`);
  if (!/^https:\/\/[^\s]+$/.test(entry.source[1]) || !entry.source[0]) problems.push(`${where}: no source`);
}
for (const iso3 of pool) if (!seen.has(iso3)) problems.push(`${iso3}: no story`);
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }

const result = {};
for (const entry of [...COUNTRY_STORIES].sort((a, b) => a.iso3.localeCompare(b.iso3))) {
  result[entry.iso3] = { clue: entry.clue, story: entry.story, source: { label: entry.source[0], url: entry.source[1] } };
}
const text = `${JSON.stringify(result, null, 1)}\n`;
if (process.argv.includes('--check')) {
  if (readFileSync(TARGET, 'utf8') !== text) { console.error('country-stories.json is out of date'); process.exit(1); }
  console.log(`country-stories.json is current: ${seen.size} stories`);
} else {
  writeFileSync(TARGET, text);
  console.log(`Wrote ${seen.size} stories, ${Math.round(text.length / 1024)} KB`);
}
