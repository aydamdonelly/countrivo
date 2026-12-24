#!/usr/bin/env node
/*
 * German country names for the 243 places of src/data/countries.json, written to
 * src/data/country-names-de.json as { ISO alpha-3: name }. The names come from the Unicode data in
 * Node (Intl.DisplayNames), the table below holds the ones a German speaker says differently.
 * Run: node scripts/build-country-names-de.mjs   (--check compares only and exits 1 on a difference)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TARGET = join(ROOT, 'src/data/country-names-de.json');

/** Everyday names in place of the Unicode ones, by ISO alpha-2 code. */
const SPOKEN = {
  US: 'USA', CI: 'Elfenbeinküste', CD: 'DR Kongo', CG: 'Republik Kongo', CV: 'Kap Verde', MD: 'Moldau', VA: 'Vatikanstadt', PS: 'Palästina',
  HK: 'Hongkong', MO: 'Macau', MM: 'Myanmar', TL: 'Osttimor', SZ: 'Eswatini', FK: 'Falklandinseln', FO: 'Färöer', BQ: 'Karibische Niederlande',
  CC: 'Kokosinseln', SH: 'St. Helena, Ascension und Tristan da Cunha', VI: 'Amerikanische Jungferninseln', VG: 'Britische Jungferninseln',
  MF: 'Saint-Martin', BL: 'Saint-Barthélemy', PM: 'Saint-Pierre und Miquelon', SJ: 'Spitzbergen und Jan Mayen', IM: 'Isle of Man',
  BN: 'Brunei', FM: 'Mikronesien', BY: 'Belarus', MK: 'Nordmazedonien', KG: 'Kirgisistan',
};

const names = new Intl.DisplayNames(['de'], { type: 'region', fallback: 'none' });
const countries = JSON.parse(readFileSync(join(ROOT, 'src/data/countries.json'), 'utf8'));
const result = {};
for (const country of [...countries].sort((a, b) => a.iso3.localeCompare(b.iso3))) {
  const name = SPOKEN[country.iso2] ?? names.of(country.iso2);
  if (!name) throw new Error(`No German name for ${country.iso2}`);
  result[country.iso3] = name;
}
const text = `${JSON.stringify(result, null, 1)}\n`;
if (process.argv.includes('--check')) {
  if (readFileSync(TARGET, 'utf8') !== text) { console.error('country-names-de.json is out of date'); process.exit(1); }
  console.log(`country-names-de.json is current: ${Object.keys(result).length} names`);
} else {
  writeFileSync(TARGET, text);
  console.log(`Wrote ${Object.keys(result).length} German names`);
}
