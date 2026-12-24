// What a browser may know of a country: its codes, its names, where it is and its capital. No borders, no
// file paths: src/data/countries.json stays on the server, and the drills, the GeoWordle field and the
// lists that run in the browser read this instead (src/lib/data/briefs.ts).
//
//   node scripts/build-country-briefs.mjs          writes src/data/country-briefs.json
//   node scripts/build-country-briefs.mjs --check  exits 1 when the file is not what countries.json gives
//
// Same countries, same order: a seeded deal that walks the list deals the same cards on both sides.
// Written as rows with the repeated words (regions, continents) in tables of their own.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const file = new URL('../src/data/country-briefs.json', import.meta.url);
const countries = JSON.parse(readFileSync(new URL('../src/data/countries.json', import.meta.url), 'utf8'));
const table = values => [...new Set(values)].sort();
const regions = table(countries.map(c => c.region)), subregions = table(countries.map(c => c.subregion)), continents = table(countries.map(c => c.continent));
const rows = countries.map(c => [c.iso3, c.iso2, c.name, c.displayName === c.name ? 0 : c.displayName, c.slug, regions.indexOf(c.region), subregions.indexOf(c.subregion), continents.indexOf(c.continent), c.capital]);
const text = `${JSON.stringify({ regions, subregions, continents, rows })}\n`;

if (process.argv.includes('--check')) {
  if (!existsSync(file) || readFileSync(file, 'utf8') !== text) { console.error('src/data/country-briefs.json is missing or stale. Run: node scripts/build-country-briefs.mjs'); process.exit(1); }
  console.log(`Country briefs are what countries.json gives: ${rows.length} countries`);
} else {
  writeFileSync(file, text);
  console.log(`src/data/country-briefs.json: ${rows.length} countries, ${text.length} bytes (countries.json: ${JSON.stringify(countries).length})`);
}
