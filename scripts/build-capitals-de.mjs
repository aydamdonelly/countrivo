#!/usr/bin/env node
/*
 * German names of capital cities, written to src/data/capitals-de.json as { English name: German name }.
 * Only cities a German speaker spells differently are listed (Peking, Warschau, Kairo, Mexiko-Stadt); every
 * other capital keeps the spelling of src/data/capitals-accepted.json. The table below follows the list of
 * state names and capitals of the German Foreign Office ("Verzeichnis der Staatennamen für den amtlichen
 * Gebrauch") and, where that list keeps a local spelling, the name German atlases and news use.
 *
 * Run: node scripts/build-capitals-de.mjs   (--check compares only and exits 1 on a difference)
 * The script refuses a name that is no accepted capital any more, so a renamed capital cannot keep a stale twin.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TARGET = join(ROOT, 'src/data/capitals-de.json');

const GERMAN = {
  'Algiers': 'Algier', 'Yerevan': 'Jerewan', 'Vienna': 'Wien', 'Brussels': 'Brüssel', 'Yaoundé': 'Jaunde', 'Beijing': 'Peking',
  'Havana': 'Havanna', 'Nicosia': 'Nikosia', 'Prague': 'Prag', 'Copenhagen': 'Kopenhagen', 'Djibouti': 'Dschibuti', 'Cairo': 'Kairo',
  'Addis Ababa': 'Addis Abeba', 'Tbilisi': 'Tiflis', 'Athens': 'Athen', 'Guatemala City': 'Guatemala-Stadt', 'Reykjavik': 'Reykjavík',
  'New Delhi': 'Neu-Delhi', 'Tehran': 'Teheran', 'Baghdad': 'Bagdad', 'Rome': 'Rom', 'Tokyo': 'Tokio', 'Kuwait City': 'Kuwait-Stadt',
  'Bishkek': 'Bischkek', 'Tripoli': 'Tripolis', 'Luxembourg': 'Luxemburg', 'Mexico City': 'Mexiko-Stadt', 'Ulan Bator': 'Ulan-Bator',
  'Windhoek': 'Windhuk', 'Muscat': 'Maskat', 'Panama City': 'Panama-Stadt', 'Lisbon': 'Lissabon', 'Bucharest': 'Bukarest',
  'Moscow': 'Moskau', 'City of San Marino': 'San Marino', 'Riyadh': 'Riad', 'Belgrade': 'Belgrad', 'Singapore': 'Singapur',
  'Mogadishu': 'Mogadischu', 'Cape Town': 'Kapstadt', 'Khartoum': 'Khartum', 'Damascus': 'Damaskus', 'Taipei': 'Taipeh',
  'Dushanbe': 'Duschanbe', 'Kyiv': 'Kiew', 'Tashkent': 'Taschkent', 'Vatican City': 'Vatikanstadt', 'Sana\'a': 'Sanaa',
  'Warsaw': 'Warschau', 'Ashgabat': 'Aschgabat', 'Pyongyang': 'Pjöngjang', 'Santiago': 'Santiago de Chile', 'South Tarawa': 'Süd-Tarawa',
};

/** The ones the brief names; a table that loses one of them is broken. */
const MUST = { Beijing: 'Peking', Warsaw: 'Warschau', Cairo: 'Kairo', 'Mexico City': 'Mexiko-Stadt' };

const accepted = JSON.parse(readFileSync(join(ROOT, 'src/data/capitals-accepted.json'), 'utf8'));
const known = new Set(Object.values(accepted).flat());
const result = {};
for (const english of Object.keys(GERMAN).sort((a, b) => a.localeCompare(b, 'en'))) {
  if (!known.has(english)) throw new Error(`${english} is not an accepted capital in capitals-accepted.json`);
  if (GERMAN[english] === english) throw new Error(`${english} needs no entry: the German name is the same`);
  result[english] = GERMAN[english];
}
for (const [english, german] of Object.entries(MUST)) if (result[english] !== german) throw new Error(`${english} must be ${german}`);
// Two capitals of the data must never share one German name: an answer row would stand twice.
const names = [...known].map(english => result[english] ?? english);
const twice = names.filter((name, index) => names.indexOf(name) !== index);
if (twice.length) throw new Error(`German names used twice: ${[...new Set(twice)].join(', ')}`);

const text = `${JSON.stringify(result, null, 1)}\n`;
if (process.argv.includes('--check')) {
  if (readFileSync(TARGET, 'utf8') !== text) { console.error('capitals-de.json is out of date'); process.exit(1); }
  console.log(`capitals-de.json is current: ${Object.keys(result).length} German names for ${known.size} capitals`);
} else {
  writeFileSync(TARGET, text);
  console.log(`Wrote ${Object.keys(result).length} German capital names (${known.size} capitals keep or share their spelling)`);
}
