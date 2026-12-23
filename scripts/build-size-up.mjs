// Builds the Size Up outlines: every playable country in an equal-area projection centred on
// itself, all at one common scale, from Natural Earth polygons and the official areas in
// src/data/stats.json (area-km2, REST Countries 2023). Offline: reads local files only, d3-geo is
// a dev dependency of this script.
//
// The committed outlines come from the 1:10m atlas. The shared src/data/geography.json is 1:50m and
// simplified at 0.05° (about 5.5 km), which leaves Qatar 11 points, so the finer input is built on
// the side and stays out of the repo. To regenerate, with countries-10m.json of world-atlas 2.0.2
// in a folder <dir> outside the repo (the file https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-10m.json,
// 3,661,071 bytes, sha256 3bc6f1d367a9bcec479841bae0e76092f512838411d0cef124e92eec4db45f79):
//
//   node scripts/build-geography.mjs --atlas <dir>/countries-10m.json --out <dir>/geography-10m.json --tolerance 0
//   node scripts/build-size-up.mjs --geography <dir>/geography-10m.json
//
// Options
//   --geography <file>   the polygons to draw from, as build-geography.mjs writes them. Without it
//                        the shared 1:50m file is read and the small countries come out coarse.
//   --report             prints every country's numbers, writes nothing
//   --replace-source     write although the polygons come from another source than the committed
//                        outlines. Without it such a run is refused, so that a plain run cannot
//                        put the coarse 1:50m outlines back.
//
// Outputs
//   src/data/size-up.json              the index the engine deals from: iso3, area, outline box
//   src/data/size-up-shapes.json       every outline, read on the server only: the two outlines of a
//                                      round reach the browser inside the view the server sends, and
//                                      no outline is a public file (an outline file per country would
//                                      hand out the unit that turns a drawing back into its true size)
//
// Rules (also in the engine header)
//   Projection   Lambert azimuthal equal-area, rotated to the centroid of the country's largest
//                part, sphere radius 6371 km: projected units are kilometres, so areas are true.
//                Rotating to the country also puts the antimeridian on the far side of the globe.
//   Antimeridian the atlas cuts land at 180°, so Chukotka, Wrangel Island and three of Fiji's
//                islands arrive in two polygons each. Two polygons that run along the same stretch
//                of the meridian are joined into one before anything else, and the cut drops out.
//   Edges        an edge of the atlas is a straight line in longitude and latitude. Projecting
//                only its ends would draw the great circle between them instead: the 49th
//                parallel, one edge of 2,004 km in the 1:50m file, would run up to 92 km north of
//                the border. An edge is halved until the two lines are less than a quarter of a
//                unit apart. The 1:10m atlas has no edge that long.
//   Parts        the largest part always. L is the square root of the largest part's area. Going
//                from the biggest remaining part down, a part joins when it holds at least 0.4 %
//                of the largest part's area and the sea gap to a part already kept is at most
//                L / 2, or when it holds at least 10 % and the gap is at most 2 L; repeated until
//                nothing joins, so island chains (Indonesia, Japan, Canada's Arctic) link up.
//                Alaska stays with the United States, Borneo with Malaysia, Svalbard with
//                Norway; the Galápagos, Madeira, Hawaii, French Guiana and Réunion are left off.
//                Holes are kept (Lesotho inside South Africa).
//   Area match   the kept outline must be within 16 % of the official area. The outline is then
//                scaled by sqrt(official / outline) (at most 8 % in length) so every outline on
//                screen covers exactly its official area at the common scale.
//   Readable     at least 10,000 km², the largest part at least 25 % of the kept area, and at
//                most 12 parts holding 90 % of it. The thresholds were set on the 1:50m polygons,
//                where smaller states are dots, and are kept so that the pool stays what it was.
//   Detail       one unit is sqrt(area) / 240 km, so every country covers 57,600 square units
//                and its outline is written in whole units. Douglas-Peucker drops what a phone
//                cannot show: the tolerance is one pixel when the longer side of the country's
//                box is drawn 300 px long, a little more than the board reaches at 390 px wide
//                (a tall desktop window draws up to 550 px, and the outlines read as cut paper
//                there), and never more than 2 units, so that long and scattered countries
//                (Chile, Norway, Indonesia) keep the detail of their narrow bodies. A spike,
//                where the outline turns straight back on itself, has no width and is dropped.
//                Where two segments of the result cross, each gets back the source point
//                farthest from it, until nothing crosses or a channel narrower than a unit has
//                no point left to give. Last, the outline is scaled once more, so that what is
//                drawn rather than the source covers the official area.
import { geoAzimuthalEqualArea, geoArea, geoCentroid, geoDistance, geoInterpolate } from 'd3-geo';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

let REPORT = false;
let REPLACE_SOURCE = false;
let geographyFile = null;
for (let i = 2; i < process.argv.length; i++) {
  const name = process.argv[i], value = process.argv[i + 1];
  if (name === '--report' && !REPORT) REPORT = true;
  else if (name === '--replace-source' && !REPLACE_SOURCE) REPLACE_SOURCE = true;
  else if (name === '--geography' && geographyFile === null) {
    if (value === undefined || value.startsWith('--')) throw new Error('--geography needs a file');
    geographyFile = value; i += 1;
  } else throw new Error(`Unknown or repeated option ${name}. Options: --geography <file>, --report, --replace-source`);
}
const read = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const geography = geographyFile ? JSON.parse(readFileSync(geographyFile, 'utf8')) : read('src/data/geography.json');
if (!geography?.countries || typeof geography.source !== 'string') throw new Error(`--geography: ${geographyFile} is not a file written by build-geography.mjs`);
const stats = read('src/data/stats.json');
const sovereign = read('src/data/sovereign.json');
const countries = read('src/data/countries.json');
const nameOf = new Map(countries.map((c) => [c.iso3, c.displayName ?? c.name]));

const R = 6371;
const RADIANS = Math.PI / 180;
const MIN_AREA = 10000;
const PART_SHARE = 0.004;
const PART_REACH = 0.5;
const BIG_PART_SHARE = 0.1;
const BIG_PART_REACH = 2;
const AREA_TOLERANCE = 0.16;
const MAIN_SHARE = 0.25;
const MAX_PARTS_90 = 12;
/** Two cut ends on the antimeridian are one point when their latitudes differ by at most this many degrees (the atlas grid is 0.0017°). */
const CUT_MATCH = 0.01;
/** Path detail: one unit is sqrt(area) / UNITS_ACROSS km. */
const UNITS_ACROSS = 240;
/** Douglas-Peucker tolerance: PIXELS of error when the longer box side is drawn DRAWN px long, and at most MAX_TOLERANCE units. */
const DRAWN = 300;
const PIXELS = 1;
const MAX_TOLERANCE = 2;
/** A ring under this many square units is not drawn. */
const MIN_RING = 2;
/** An edge is halved while it lies more than this many units from the line the atlas means, and at most MAX_HALVINGS times. */
const EDGE_GAP = 0.25;
const MAX_HALVINGS = 12;

const planarArea = (ring) => { let s = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]); return s / 2; };

/**
 * The ring with every long edge halved until it follows the straight line in longitude and
 * latitude that the atlas means to within `limit` km, measured at the middle of the edge against
 * the great circle that projecting its two ends alone would draw.
 */
function alongTheMap(ring, limit) {
  const out = [ring[0]];
  const add = (a, b, depth) => {
    let span = b[0] - a[0];
    if (span > 180) span -= 360; else if (span < -180) span += 360;
    // In radians the two lines are at most about |span| * (|span| + 4 |rise|) / 16 apart: nearly every
    // edge is too short to ask further.
    const most = R * RADIANS ** 2 * Math.abs(span) * (Math.abs(span) + 4 * Math.abs(b[1] - a[1])) / 16;
    if (depth < MAX_HALVINGS && most > limit / 2) {
      const lng = a[0] + span / 2;
      const middle = [lng > 180 ? lng - 360 : lng < -180 ? lng + 360 : lng, (a[1] + b[1]) / 2];
      if (geoDistance(middle, geoInterpolate(a, b)(0.5)) * R > limit) { add(a, middle, depth + 1); add(middle, b, depth + 1); return; }
    }
    out.push(b);
  };
  for (let i = 1; i < ring.length; i++) add(ring[i - 1], ring[i], 0);
  return out;
}

/**
 * Joins polygons that the atlas cut at the antimeridian. A cut is a run of two or more ring
 * vertices at 180° or -180°; two polygons whose cuts cover the same latitudes in opposite
 * directions are one piece of land. The joined ring keeps the two points where the coast meets
 * the meridian and crosses it like any other line.
 */
function joinAtAntimeridian(polygons) {
  const onCut = (p) => Math.abs(p[0]) === 180;
  const cutsOf = (ring) => {
    const open = ring.slice(0, -1), n = open.length, cuts = [];
    if (open.every(onCut)) return cuts;
    for (let start = 0; start < n; start++) {
      if (!onCut(open[start]) || onCut(open[(start + n - 1) % n])) continue;
      let length = 1;
      while (onCut(open[(start + length) % n])) length += 1;
      if (length > 1) cuts.push({ open, start, end: (start + length - 1) % n });
    }
    return cuts;
  };
  /** The open ring from index `from` round to index `to`, both included. */
  const walk = ({ open }, from, to) => { const out = [open[from]]; for (let i = from; i !== to;) { i = (i + 1) % open.length; out.push(open[i]); } return out; };
  const joined = polygons.slice();
  for (let found = true; found;) {
    found = false;
    search: for (let a = 0; a < joined.length; a++) for (const cutA of cutsOf(joined[a][0])) {
      for (let b = 0; b < joined.length; b++) for (const cutB of b === a ? [] : cutsOf(joined[b][0])) {
        if (Math.abs(cutA.open[cutA.start][1] - cutB.open[cutB.end][1]) > CUT_MATCH || Math.abs(cutA.open[cutA.end][1] - cutB.open[cutB.start][1]) > CUT_MATCH) continue;
        // A from the end of its cut round to the start, then B without its cut, and closed.
        const ring = [...walk(cutA, cutA.end, cutA.start), ...walk(cutB, cutB.end, cutB.start).slice(1, -1)];
        ring.push(ring[0]);
        const polygon = [ring, ...joined[a].slice(1), ...joined[b].slice(1)];
        joined.splice(a, 1, polygon);
        joined.splice(b, 1);
        found = true;
        break search;
      }
    }
  }
  return joined;
}

/** Index of the source point between a and b that lies farthest from the segment a-b, if farther than `floor`; otherwise -1. */
function farthest(ring, a, b, floor) {
  const [ax, ay] = ring[a]; const [bx, by] = ring[b];
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
  let largest = floor, index = -1;
  for (let i = a + 1; i < b; i++) {
    const [px, py] = ring[i];
    const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
    const d = Math.hypot(px - ax - t * dx, py - ay - t * dy);
    if (d > largest) { largest = d; index = i; }
  }
  return index;
}

/** Douglas-Peucker: marks the points of a closed ring that stay. */
function keepPoints(ring, tolerance) {
  const keep = new Uint8Array(ring.length);
  if (ring.length < 5) return keep.fill(1);
  keep[0] = 1; keep[ring.length - 1] = 1;
  const stack = [[0, ring.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const i = farthest(ring, a, b, tolerance);
    if (i >= 0) { keep[i] = 1; stack.push([a, i], [i, b]); }
  }
  return keep;
}

/**
 * The kept points of a ring in whole units, closed. A point that repeats the one before is dropped,
 * and so is the tip of a spike: a point where the outline turns straight back along the line it
 * came on, which is land or water of no width. first[k] and last[k] are the source indices that
 * drawn point k stands for; a point takes over the indices of a spike dropped after it.
 */
function wholeUnits(ring, keep) {
  const points = [], first = [], last = [];
  /** True when the outline, having run from a to b, turns straight back at b to reach (x, y). */
  const back = (a, b, x, y) => (b[0] - a[0]) * (y - b[1]) === (b[1] - a[1]) * (x - b[0]) && (b[0] - a[0]) * (x - b[0]) + (b[1] - a[1]) * (y - b[1]) < 0;
  for (let i = 0; i < ring.length; i++) {
    if (!keep[i]) continue;
    const x = Math.round(ring[i][0]), y = Math.round(ring[i][1]);
    let n = points.length;
    while (n > 1 && back(points[n - 2], points[n - 1], x, y)) { points.pop(); first.pop(); last[n - 2] = last.pop(); n -= 1; }
    if (n && points[n - 1][0] === x && points[n - 1][1] === y) last[n - 1] = i;
    else { points.push([x, y]); first.push(i); last.push(i); }
  }
  // The same at the point where the ring closes: drop it at both ends and close on the next one.
  for (let n = points.length; n > 3 && back(points[n - 2], points[0], points[1][0], points[1][1]); n = points.length) {
    for (const list of [points, first, last]) { list.shift(); list.pop(); }
    const end = points[points.length - 1];
    if (end[0] !== points[0][0] || end[1] !== points[0][1]) { points.push(points[0]); first.push(first[0]); last.push(last[0]); }
  }
  return { points, first, last, drawn: points.length >= 4 && Math.abs(planarArea(points)) >= MIN_RING };
}

const turn = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));

/** Every two segments of the drawn rings that cross. Touching does not count. */
function crossingPairs(rings) {
  const segments = [];
  rings.forEach(({ points, drawn }, r) => {
    if (!drawn) return;
    for (let k = 0; k + 1 < points.length; k++) {
      const p = points[k], q = points[k + 1];
      segments.push({ r, k, p, q, x0: Math.min(p[0], q[0]), x1: Math.max(p[0], q[0]), y0: Math.min(p[1], q[1]), y1: Math.max(p[1], q[1]) });
    }
  });
  segments.sort((a, b) => a.x0 - b.x0);
  const pairs = [];
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    for (let j = i + 1; j < segments.length && segments[j].x0 <= s.x1; j++) {
      const t = segments[j];
      if (t.y0 > s.y1 || t.y1 < s.y0) continue;
      if (turn(s.p, s.q, t.p) * turn(s.p, s.q, t.q) < 0 && turn(t.p, t.q, s.p) * turn(t.p, t.q, s.q) < 0) pairs.push([s, t]);
    }
  }
  return pairs;
}

/**
 * One country's rings, simplified and in whole units. Crossings are repaired by giving the
 * crossing segments their farthest source point back, the point Douglas-Peucker would add next.
 * Returns the rings that are drawn and the crossings that could not be repaired.
 */
function simplifyOutline(source, tolerance) {
  const keeps = source.map((ring) => keepPoints(ring, tolerance));
  for (;;) {
    const rings = source.map((ring, r) => wholeUnits(ring, keeps[r]));
    const pairs = crossingPairs(rings);
    let givenBack = 0;
    for (const pair of pairs) for (const { r, k } of pair) {
      const i = farthest(source[r], rings[r].last[k], rings[r].first[k + 1], -1);
      if (i >= 0 && !keeps[r][i]) { keeps[r][i] = 1; givenBack += 1; }
    }
    if (!givenBack) return { rings: rings.filter((ring) => ring.drawn).map((ring) => ring.points), crossings: pairs.length };
  }
}

/** The outline of projected polygons (km) at `scale` units per km: the path around the box centre, the box and what the path covers. */
function draw(polygons, scale) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [outer] of polygons) for (const [x, y] of outer) { x0 = Math.min(x0, x * scale); y0 = Math.min(y0, y * scale); x1 = Math.max(x1, x * scale); y1 = Math.max(y1, y * scale); }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const tolerance = Math.min(PIXELS * Math.max(x1 - x0, y1 - y0) / DRAWN, MAX_TOLERANCE);
  const { rings, crossings } = simplifyOutline(polygons.flat().map((ring) => ring.map(([x, y]) => [x * scale - cx, y * scale - cy])), tolerance);
  let d = '';
  for (const ring of rings) {
    let px = ring[0][0], py = ring[0][1];
    d += `M${px} ${py}l`;
    const steps = [];
    for (let i = 1; i < ring.length - 1; i++) { steps.push(`${ring[i][0] - px} ${ring[i][1] - py}`); px = ring[i][0]; py = ring[i][1]; }
    d += steps.join(' ').replace(/ -/g, '-') + 'z';
  }
  return { d, w: Math.ceil(x1 - x0), h: Math.ceil(y1 - y0), squareUnits: Math.abs(rings.reduce((s, ring) => s + planarArea(ring), 0)), points: rings.reduce((s, ring) => s + ring.length - 1, 0), crossings };
}

const index = [];
const shapes = {};
const rows = [];
for (const iso3 of sovereign) {
  const name = nameOf.get(iso3) ?? iso3;
  const area = stats[iso3]?.['area-km2'];
  const geo = geography.countries[iso3];
  if (!geo || typeof area !== 'number') { rows.push({ iso3, name, out: 'no outline or area' }); continue; }
  const unit = Math.sqrt(area) / UNITS_ACROSS;
  // A ring that reads as more than half the globe is a collapsed or reversed ring of the source, not land.
  const parts = joinAtAntimeridian(geo.polygons)
    .map((polygon) => polygon.map((ring) => alongTheMap(ring, EDGE_GAP * unit)))
    .map((coordinates) => ({ coordinates, km2: geoArea({ type: 'Polygon', coordinates }) * R * R, centre: geoCentroid({ type: 'Polygon', coordinates }) }))
    .filter((p) => p.km2 < 2 * Math.PI * R * R);
  if (!parts.length) { rows.push({ iso3, name, out: 'no outline or area' }); continue; }
  parts.sort((a, b) => b.km2 - a.km2);
  const main = parts[0];
  const projection = geoAzimuthalEqualArea().rotate([-main.centre[0], -main.centre[1]]).scale(R).translate([0, 0]);
  const length = Math.sqrt(main.km2);
  const vertices = (p) => p.coordinates[0].map((c) => projection(c));
  const within = (a, b, reach) => { for (const [ax, ay] of a) for (const [bx, by] of b) if (Math.hypot(ax - bx, ay - by) <= reach) return true; return false; };
  const kept = [main];
  const keptPoints = [vertices(main)];
  let remaining = parts.slice(1).filter((p) => p.km2 >= PART_SHARE * main.km2);
  for (let grew = true; grew;) {
    grew = false;
    for (const p of remaining) {
      const reach = (p.km2 >= BIG_PART_SHARE * main.km2 ? BIG_PART_REACH : PART_REACH) * length;
      const points = vertices(p);
      if (keptPoints.some((k) => within(points, k, reach))) { kept.push(p); keptPoints.push(points); grew = true; }
    }
    remaining = remaining.filter((p) => !kept.includes(p));
  }
  const keptKm2 = kept.reduce((s, p) => s + p.km2, 0);
  const totalKm2 = parts.reduce((s, p) => s + p.km2, 0);
  let cumulative = 0, parts90 = 0;
  for (const p of kept) { if (cumulative >= 0.9 * keptKm2) break; cumulative += p.km2; parts90 += 1; }
  const match = keptKm2 / area;
  const row = { iso3, name, area, totalKm2: Math.round(totalKm2), keptKm2: Math.round(keptKm2), parts: parts.length, kept: kept.length, parts90, mainShare: main.km2 / keptKm2, match };
  rows.push(row);
  if (area < MIN_AREA) { row.out = 'under 10,000 km²'; continue; }
  if (Math.abs(match - 1) > AREA_TOLERANCE) { row.out = `outline ${(match * 100).toFixed(0)} % of official area`; continue; }
  if (main.km2 / keptKm2 < MAIN_SHARE || parts90 > MAX_PARTS_90) { row.out = 'too fragmented'; continue; }

  // Project, correct to the official area, simplify to whole units around the box centre, then
  // correct once more for what simplifying took or added.
  const projected = kept.map((p) => p.coordinates.map((ring) => ring.map((c) => projection(c))));
  const scale = Math.sqrt(area / keptKm2) / unit;
  const rough = draw(projected, scale);
  const outline = draw(projected, scale * Math.sqrt(UNITS_ACROSS ** 2 / rough.squareUnits));
  const u = Number(unit.toFixed(4));
  shapes[iso3] = { u, w: outline.w, h: outline.h, d: outline.d };
  index.push({ iso3, area: Math.round(area), w: Math.round(outline.w * u), h: Math.round(outline.h * u) });
  Object.assign(row, { bytes: outline.d.length, points: outline.points, crossings: outline.crossings, drawn: outline.squareUnits / UNITS_ACROSS ** 2 });
}

const sizes = Object.values(shapes).map((x) => JSON.stringify(x).length).sort((a, b) => a - b);
const points = rows.filter((r) => r.points).map((r) => r.points).sort((a, b) => a - b);
const middle = (sorted) => (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.ceil((sorted.length - 1) / 2)]) / 2;
const drawn = rows.filter((r) => r.drawn).map((r) => r.drawn);
const summary = `${index.length} playable of ${sovereign.length} from ${geography.source}; outlines ${(sizes.reduce((a, b) => a + b, 0) / 1024).toFixed(1)} KB in all, ${sizes[0]} to ${sizes[sizes.length - 1]} B each, median ${middle(sizes)} B; ${points[0]} to ${points[points.length - 1]} points, median ${middle(points)}; drawn area ${(Math.min(...drawn) * 100).toFixed(2)} to ${(Math.max(...drawn) * 100).toFixed(2)} % of official; ${rows.reduce((s, r) => s + (r.crossings ?? 0), 0)} crossings left`;
// The pool is part of the game and the atlas scale decides how the outlines read: say so when a
// run would change either.
const indexFile = new URL('../src/data/size-up.json', import.meta.url);
const committed = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, 'utf8')) : null;
const before = committed && new Set(committed.countries.map((c) => c.iso3));
const now = new Set(index.map((c) => c.iso3));
const poolLine = !before ? 'pool: no src/data/size-up.json to compare with'
  : [...now].every((c) => before.has(c)) && now.size === before.size ? `pool: the same ${now.size} countries as src/data/size-up.json`
    : `pool DIFFERS from src/data/size-up.json: in ${[...now].filter((c) => !before.has(c)).join(' ') || 'none'}, out ${[...before].filter((c) => !now.has(c)).join(' ') || 'none'}`;
const sourceLine = committed && committed.source !== geography.source ? `source DIFFERS from src/data/size-up.json: ${committed.source} there, ${geography.source} here` : null;

if (REPORT) {
  for (const r of rows) console.log([r.iso3, r.name.padEnd(28), String(r.area ?? '').padStart(9), String(r.keptKm2 ?? '').padStart(9), r.match ? (r.match * 100).toFixed(0) + '%' : '', `${r.kept ?? ''}/${r.parts ?? ''}`, r.parts90 ?? '', r.mainShare ? (r.mainShare * 100).toFixed(0) + '%' : '', r.bytes ?? '', r.points ?? '', r.out ?? ''].join('\t'));
  console.log(summary);
  console.log(poolLine);
  if (sourceLine) console.log(sourceLine);
  process.exit(0);
}

if (sourceLine && !REPLACE_SOURCE) {
  console.error(`size-up: ${sourceLine}. Nothing written. Pass --geography with the file the committed outlines were built from (see the header), or --replace-source to change the source on purpose.`);
  process.exit(1);
}

index.sort((a, b) => a.iso3.localeCompare(b.iso3));
const meta = {
  source: geography.source,
  areaSource: 'stats.json area-km2 (REST Countries, 2023)',
  projection: 'Lambert azimuthal equal-area centred on the largest part; outlines scaled to the official area',
};
writeFileSync(indexFile, JSON.stringify({ ...meta, countries: index }) + '\n');
const sorted = Object.fromEntries(Object.entries(shapes).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(new URL('../src/data/size-up-shapes.json', import.meta.url), JSON.stringify(sorted) + '\n');
console.log(`size-up: ${summary}`);
console.log(`size-up: ${poolLine}`);
if (sourceLine) console.log(`size-up: ${sourceLine}`);
