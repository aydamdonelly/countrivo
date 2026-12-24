#!/usr/bin/env node
/*
 * This week's place: checks the authored places in scripts/data/weekly-places/ and writes src/data/weekly-places.json.
 * One place per week, Monday to Sunday in Berlin, from FIRST_WEEK on. Which place gets which week is not in the file: the
 * server deals them thirty at a time with its secret (src/lib/weekly/deal.ts), and only the first of a block is fixed.
 * The file is read on the server only (src/server/weekly.ts): a clue leaves it when a device has earned it, the name,
 * the coordinates and the story when the device has guessed or the week is over.
 *
 * Checked here: four clues from hard to easy and a story of 70 to 110 words in both languages, no name of the place in a
 * clue, no name of its country before the fourth clue, two coordinate sources that agree, and a point that lies in (or,
 * for a place off the coast, near) the country it is filed under by the atlas in src/data/geography.json.
 * The fourth clue narrows to a region and names nothing that names the place: the town, lake, island or reef a place
 * lies in goes into `banned`, which holds for all four clues. The naming sentence belongs to the story.
 * `spot` is the radius in km within which a pin counts as on the spot, for a place that is larger than the default.
 *
 * Run: node scripts/build-weekly-places.mjs   (--check compares only and exits 1 on a difference)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIRST_WEEK, WEEKLY_PLACES } from './data/weekly-places/index.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TARGET = join(ROOT, 'src/data/weekly-places.json');
const read = (name) => JSON.parse(readFileSync(join(ROOT, 'src/data', name), 'utf8'));
const countries = new Map(read('countries.json').map((country) => [country.iso3, country]));
const german = read('country-names-de.json');
const atlas = read('geography.json').countries;

const KINDS = new Set(['lake', 'island', 'city', 'ruins', 'border', 'desert', 'bridge', 'rock', 'reef']);
const WORDS = { min: 70, max: 110 };
const CLUE = { min: 40, max: 190 };
/** On the spot: the default is ON_THE_SPOT_KM of src/lib/weekly/distance.ts, and no place is wider than the largest. */
const SPOT = { default: 25, max: 60 };
const problems = [];
const fold = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’']/g, '').toLowerCase();
/** Whole words only: a clue about Oman may say "Roman". */
const mentions = (text, name) => new RegExp(`(^|[^\\p{L}])${fold(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'u').test(fold(text));
const words = (text) => text.split(/\s+/).filter(Boolean).length;

const RAD = Math.PI / 180;
function km(a, b) {
  const dLat = (b[0] - a[0]) * RAD, dLon = (b[1] - a[1]) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.sin(dLon / 2) ** 2;
  return 6371.0088 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}
function inRing(lat, lon, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** 0 inside the country, otherwise the distance to its nearest outline point in km (the atlas is 1:50m, so a small island may be missing). */
function kmToCountry(lat, lon, iso3) {
  const shape = atlas[iso3];
  if (!shape) return Infinity;
  let nearest = Infinity;
  for (const polygon of shape.polygons) {
    if (inRing(lat, lon, polygon[0]) && !polygon.slice(1).some((hole) => inRing(lat, lon, hole))) return 0;
    for (const ring of polygon) for (const [x, y] of ring) nearest = Math.min(nearest, km([lat, lon], [y, x]));
  }
  return nearest;
}

if (new Date(`${FIRST_WEEK}T12:00:00Z`).getUTCDay() !== 1) problems.push(`FIRST_WEEK ${FIRST_WEEK} is not a Monday`);

const seen = new Set();
const places = WEEKLY_PLACES.map((entry, index) => {
  const where = entry.name?.en ?? `place ${index + 1}`;
  if (seen.has(where)) problems.push(`${where}: told twice`);
  seen.add(where);
  if (!KINDS.has(entry.kind)) problems.push(`${where}: unknown kind ${entry.kind}`);
  for (const locale of ['en', 'de']) {
    if (!entry.name?.[locale]) problems.push(`${where}: no ${locale} name`);
    if (!entry.title?.[locale] || entry.title[locale].length > 48) problems.push(`${where}: ${locale} story title is missing or longer than 48 characters`);
    const clues = entry.clues?.[locale] ?? [];
    if (clues.length !== 4) problems.push(`${where}: ${clues.length} ${locale} clues, 4 needed`);
    const story = entry.story?.[locale] ?? '';
    const count = words(story);
    if (count < WORDS.min || count > WORDS.max) problems.push(`${where}: ${locale} story has ${count} words, ${WORDS.min} to ${WORDS.max} allowed`);
    const names = [entry.name.en, entry.name.de, ...(entry.banned ?? [])];
    // A country's name in the language of the clue: German `Island` is Iceland, English `island` is not.
    const lands = (entry.countries ?? []).flatMap((iso3) => locale === 'de' ? [german[iso3]] : [countries.get(iso3)?.name, countries.get(iso3)?.displayName]).filter(Boolean);
    clues.forEach((clue, at) => {
      if (clue.length < CLUE.min || clue.length > CLUE.max) problems.push(`${where}: ${locale} clue ${at + 1} has ${clue.length} characters, ${CLUE.min} to ${CLUE.max} allowed`);
      // `24. Dezember` and `8. Jahrhundert` end no sentence.
      const sentences = clue.split(/(?<=[^\d][.?])\s+/).length;
      if (sentences > 2) problems.push(`${where}: ${locale} clue ${at + 1} has ${sentences} sentences`);
      for (const name of names) if (mentions(clue, name)) problems.push(`${where}: ${locale} clue ${at + 1} names the place (${name})`);
      if (at < 3) for (const name of lands) if (mentions(clue, name)) problems.push(`${where}: ${locale} clue ${at + 1} names the country (${name})`);
    });
    for (const text of [...clues, story, entry.title?.[locale] ?? '']) {
      if (/[!\u2014\u2013]/.test(text)) problems.push(`${where}: a ${locale} text has an exclamation mark or a dash`);
      if (text !== text.trim() || /\s{2}/.test(text)) problems.push(`${where}: a ${locale} text has stray spaces`);
    }
  }
  if (!Array.isArray(entry.countries) || !entry.countries.length) problems.push(`${where}: no country`);
  for (const iso3 of entry.countries ?? []) if (!countries.has(iso3) || !atlas[iso3]) problems.push(`${where}: ${iso3} is not in the atlas`);
  const [lat, lon] = entry.at ?? [], [lat2, lon2] = entry.second ?? [];
  if (![lat, lon, lat2, lon2].every(Number.isFinite) || Math.abs(lat) > 85 || lat < -65 || Math.abs(lon) > 180) problems.push(`${where}: coordinates are missing or off the map`);
  else {
    const apart = km([lat, lon], [lat2, lon2]);
    if (apart > (entry.spread ?? 5)) problems.push(`${where}: the two coordinate sources are ${apart.toFixed(1)} km apart, ${entry.spread ?? 5} allowed`);
    // The atlas is drawn at 1:50m: a point on a real coast can lie some kilometres off its simplified one.
    const reach = entry.offshore ?? 10;
    for (const iso3 of entry.countries ?? []) {
      const away = kmToCountry(lat, lon, iso3);
      if (away > reach) problems.push(`${where}: ${away.toFixed(0)} km from ${iso3} by the atlas, ${reach} allowed`);
    }
    // Nobody else's ground: on land the point must not lie inside a country the place is not filed under.
    for (const iso3 of Object.keys(atlas)) if (!entry.countries.includes(iso3) && kmToCountry(lat, lon, iso3) === 0) problems.push(`${where}: the point lies in ${iso3}`);
  }
  if (!/^https:\/\/[^\s]+$/.test(entry.source?.[1] ?? '') || !entry.source?.[0]) problems.push(`${where}: no source`);
  const spot = entry.spot ?? SPOT.default;
  if (!Number.isInteger(spot) || spot < SPOT.default || spot > SPOT.max) problems.push(`${where}: on the spot within ${spot} km, ${SPOT.default} to ${SPOT.max} allowed`);
  return {
    kind: entry.kind, name: entry.name, lat: Number(lat?.toFixed(4)), lon: Number(lon?.toFixed(4)), spotKm: spot, countries: entry.countries,
    clues: entry.clues, title: entry.title, story: entry.story, source: { label: entry.source?.[0], url: entry.source?.[1] },
  };
});
if (!places.length || places.length % 30) problems.push(`${places.length} places, a whole number of blocks of 30 needed`);
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }

const text = `${JSON.stringify({ firstWeek: FIRST_WEEK, places }, null, 1)}\n`;
if (process.argv.includes('--check')) {
  if (readFileSync(TARGET, 'utf8') !== text) { console.error('weekly-places.json is out of date: run node scripts/build-weekly-places.mjs'); process.exit(1); }
  console.log(`weekly-places.json is current: ${places.length} places from ${FIRST_WEEK} on`);
} else {
  writeFileSync(TARGET, text);
  console.log(`Wrote ${places.length} places from ${FIRST_WEEK} on, ${Math.round(text.length / 1024)} KB`);
}
