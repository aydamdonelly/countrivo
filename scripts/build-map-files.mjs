// The base map as files of their own: the browser fetches the coast, the borders and the outlines once and
// keeps them, instead of getting them with every page and every script bundle.
//
//   node scripts/build-map-files.mjs          writes public/maps/*, src/data/map-base.json and src/data/cabinet-map.json
//   node scripts/build-map-files.mjs --check  exits 1 when the files on disk are not what the data gives
//
// Read from the same data the maps drew before (build-client-geography.mjs, build-map-borders.mjs), so nothing
// on screen changes: every point keeps its two decimals. The files only write them shorter, as whole
// hundredths relative to the point before, and the element that draws them scales by 0.01.
//
// - land.<hash>.svg     the coastline, drawn with <use href="…#l">
// - borders.<hash>.svg  the land borders, drawn with <use href="…#b">
// - outlines.<hash>.json  every country's outline, fetched when a player first touches the GeoWordle map
// - src/data/map-base.json  the three addresses and a coarse coast (a few KB) that stands in the first HTML
//   until the fine one is there
// - cabinet.<hash>.svg  the small world under a finished Country Draft, one shape per country, each drawn with
//   <use href="…#PER">; src/data/cabinet-map.json holds its address
// The hash is of the content, so the files may be cached for ever (next.config.ts, /maps/).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';

const data = new URL('../src/data/', import.meta.url), maps = new URL('../public/maps/', import.meta.url);
const read = name => JSON.parse(readFileSync(new URL(name, data), 'utf8'));
const cabinet = JSON.parse(readFileSync(new URL('../src/assets/marks/draft-map.json', import.meta.url), 'utf8'));
const coastline = read('client-coastline.json'), mapBorders = read('client-map-borders.json'), countryPaths = read('map-country-paths.json');

function rings(path) {
  const found = path.match(/M[^M]+/g) ?? [];
  if (found.join('') !== path) throw new Error('Unexpected map path commands');
  return found.map(ring => {
    if (/[^ML\d.,Z-]/.test(ring)) throw new Error('Unexpected map path commands');
    return { closed: ring.endsWith('Z'), points: [...ring.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)].map(match => [Number(match[1]), Number(match[2])]) };
  });
}

/** A path in whole units of 1/scale, each point relative to the one before. */
function relative(path, scale = 100) {
  return rings(path).map(({ closed, points }) => {
    const whole = points.map(([x, y]) => [Math.round(x * scale), Math.round(y * scale)]);
    let [px, py] = whole[0], out = `M${px} ${py}`, line = '';
    for (const [x, y] of whole.slice(1)) {
      const dx = x - px, dy = y - py;
      px = x; py = y;
      line += `${line && dx >= 0 ? ' ' : ''}${dx}${dy >= 0 ? ' ' : ''}${dy}`;
    }
    if (line) out += `l${line}`;
    return closed ? `${out}z` : out;
  }).join('');
}

/** The same points read back, to prove that the short form lost nothing. */
function absolute(path, scale = 100) {
  return (path.match(/M[^M]+/g) ?? []).map(ring => {
    const numbers = (ring.match(/-?\d+/g) ?? []).map(Number);
    let x = numbers[0], y = numbers[1], out = `M${x / scale},${y / scale}`;
    for (let i = 2; i < numbers.length; i += 2) { x += numbers[i]; y += numbers[i + 1]; out += `L${x / scale},${y / scale}`; }
    return ring.endsWith('z') ? `${out}Z` : out;
  }).join('');
}
const same = (a, b) => JSON.stringify(rings(a).map(r => [r.closed, r.points.map(([x, y]) => [x.toFixed(2), y.toFixed(2)])])) === JSON.stringify(rings(b).map(r => [r.closed, r.points.map(([x, y]) => [x.toFixed(2), y.toFixed(2)])]));

function simplify(points, tolerance) {
  const closed = [...points, points[0]], keep = new Set([0, closed.length - 1]), stack = [[0, closed.length - 1]];
  while (stack.length) {
    const [start, end] = stack.pop();
    const [ax, ay] = closed[start], [bx, by] = closed[end];
    const dx = bx - ax, dy = by - ay, length = dx * dx + dy * dy;
    let largest = tolerance * tolerance, furthest = -1;
    for (let index = start + 1; index < end; index++) {
      const [x, y] = closed[index];
      const fraction = length ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / length)) : 0;
      const distance = (x - ax - fraction * dx) ** 2 + (y - ay - fraction * dy) ** 2;
      if (distance > largest) { largest = distance; furthest = index; }
    }
    if (furthest >= 0) { keep.add(furthest); stack.push([start, furthest], [furthest, end]); }
  }
  return closed.filter((_, index) => keep.has(index)).slice(0, -1);
}

/**
 * The coast as the first HTML carries it: every landmass a thumb can see on the whole world, to one map unit
 * (half a pixel on a phone, a good pixel on a desktop). It stands only until the fine coast is drawn.
 */
function coarse(path) {
  return rings(path).flatMap(({ points }) => {
    const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
    if (Math.max(...xs) - Math.min(...xs) + Math.max(...ys) - Math.min(...ys) < 4) return [];
    const kept = simplify(points, 1);
    return kept.length < 3 ? [] : [`M${kept.map(([x, y]) => `${x},${y}`).join('L')}Z`];
  }).join('');
}

const land = relative(coastline.land), borders = relative(mapBorders.borders);
const outlines = Object.fromEntries(Object.entries(countryPaths).map(([iso3, path]) => [iso3, relative(path)]));
if (!same(absolute(land), coastline.land) || !same(absolute(borders), mapBorders.borders)) throw new Error('The short form of the coast or the borders differs from the data');
for (const [iso3, path] of Object.entries(countryPaths)) if (!same(absolute(outlines[iso3]), path)) throw new Error(`The short form of ${iso3} differs from the data`);

const svg = (id, d) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${coastline.viewBox}"><path id="${id}" transform="scale(.01)" vector-effect="non-scaling-stroke" d="${d}"/></svg>\n`;
const files = [
  { key: 'land', stem: 'land', ext: 'svg', body: svg('l', land), anchor: '#l' },
  { key: 'borders', stem: 'borders', ext: 'svg', body: svg('b', borders), anchor: '#b' },
  { key: 'outlines', stem: 'outlines', ext: 'json', body: `${JSON.stringify(outlines)}\n`, anchor: '' },
  { key: 'cabinet', stem: 'cabinet', ext: 'svg', anchor: '',
    body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${cabinet.viewBox}">${[['land', cabinet.land], ...Object.entries(cabinet.countries)].map(([id, d]) => `<path id="${id}" d="${d}"/>`).join('')}</svg>\n` },
].map(file => ({ ...file, name: `${file.stem}.${createHash('sha256').update(file.body).digest('hex').slice(0, 10)}.${file.ext}` }));
const addresses = Object.fromEntries(files.map(file => [file.key, `/maps/${file.name}${file.anchor}`]));
const base = { viewBox: coastline.viewBox, land: addresses.land, borders: addresses.borders, outlines: addresses.outlines, coarse: relative(coarse(coastline.land), 10) };
/** What a page has to know of its maps. The draft gets a file of its own: it needs no coast in its script. */
const notes = [
  { name: 'map-base.json', text: `${JSON.stringify(base)}\n` },
  { name: 'cabinet-map.json', text: `${JSON.stringify({ viewBox: cabinet.viewBox, file: addresses.cabinet })}\n` },
];

if (process.argv.includes('--check')) {
  const problems = [];
  for (const file of files) if (!existsSync(new URL(file.name, maps)) || readFileSync(new URL(file.name, maps), 'utf8') !== file.body) problems.push(`public/maps/${file.name} is missing or stale`);
  for (const note of notes) if (!existsSync(new URL(note.name, data)) || readFileSync(new URL(note.name, data), 'utf8') !== note.text) problems.push(`src/data/${note.name} is missing or stale`);
  const strays = existsSync(maps) ? readdirSync(maps).filter(name => !files.some(file => file.name === name)) : [];
  if (strays.length) problems.push(`public/maps holds files no page asks for: ${strays.join(', ')}`);
  if (problems.length) { console.error(problems.join('\n')); console.error('Run: node scripts/build-map-files.mjs'); process.exit(1); }
  console.log(`Map files are what the data gives: ${files.map(file => file.name).join(', ')}`);
} else {
  mkdirSync(maps, { recursive: true });
  for (const name of readdirSync(maps)) rmSync(new URL(name, maps));
  for (const file of files) writeFileSync(new URL(file.name, maps), file.body);
  for (const note of notes) writeFileSync(new URL(note.name, data), note.text);
  for (const file of files) console.log(`public/maps/${file.name}: ${file.body.length} bytes`);
  console.log(`Coarse coast in the first HTML: ${base.coarse.length} bytes, ${base.coarse.match(/M/g).length} of ${coastline.land.match(/M/g).length} landmasses`);
}
