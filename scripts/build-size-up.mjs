// Builds the Size Up outlines: every playable country in an equal-area projection centred on
// itself, all at one common scale, from the Natural Earth 1:50m polygons the repo already ships
// (src/data/geography.json) and the official areas in src/data/stats.json (area-km2, REST
// Countries 2023). Offline: reads repo files only, d3-geo is a dev dependency of this script.
//
//   node scripts/build-size-up.mjs            writes the three outputs below
//   node scripts/build-size-up.mjs --report   prints every country's numbers, writes nothing
//
// Outputs
//   src/data/size-up.json              the index the engine deals from: iso3, area, outline box
//   src/data/size-up-shapes.json       every outline, read on the server for the first board
//   public/size-up/{ISO3}.json         one outline per file, fetched by the browser for later boards
//
// Rules (also in the engine header)
//   Projection   Lambert azimuthal equal-area, rotated to the centroid of the country's largest
//                part, sphere radius 6371 km: projected units are kilometres, so areas are true.
//                Rotating to the country also puts the antimeridian cut on the far side of the
//                globe, so Russia, Fiji or New Zealand's outlying pieces join up again.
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
//   Readable     at least 10,000 km² (smaller states are dots at 1:50m), the largest part at
//                least 25 % of the kept area, and at most 12 parts holding 90 % of it.
import { geoAzimuthalEqualArea, geoArea, geoCentroid } from 'd3-geo';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';

const REPORT = process.argv.includes('--report');
const read = (p) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const geography = read('src/data/geography.json');
const stats = read('src/data/stats.json');
const sovereign = read('src/data/sovereign.json');
const countries = read('src/data/countries.json');
const nameOf = new Map(countries.map((c) => [c.iso3, c.displayName ?? c.name]));

const R = 6371;
const MIN_AREA = 10000;
const PART_SHARE = 0.004;
const PART_REACH = 0.5;
const BIG_PART_SHARE = 0.1;
const BIG_PART_REACH = 2;
const AREA_TOLERANCE = 0.16;
const MAIN_SHARE = 0.25;
const MAX_PARTS_90 = 12;
/** Path detail: one unit is sqrt(area) / UNITS_ACROSS km; Douglas-Peucker drops detail under TOLERANCE units. */
const UNITS_ACROSS = 240;
const TOLERANCE = 0.9;

function simplify(ring, tolerance) {
  if (ring.length < 5) return ring;
  const keep = new Uint8Array(ring.length);
  keep[0] = 1; keep[ring.length - 1] = 1;
  const stack = [[0, ring.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = ring[a]; const [bx, by] = ring[b];
    const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
    let largest = tolerance, index = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = ring[i];
      const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
      const d = Math.hypot(px - ax - t * dx, py - ay - t * dy);
      if (d > largest) { largest = d; index = i; }
    }
    if (index >= 0) { keep[index] = 1; stack.push([a, index], [index, b]); }
  }
  return ring.filter((_, i) => keep[i]);
}

const planarArea = (ring) => { let s = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]); return s / 2; };

const index = [];
const shapes = {};
const rows = [];
for (const iso3 of sovereign) {
  const name = nameOf.get(iso3) ?? iso3;
  const area = stats[iso3]?.['area-km2'];
  const geo = geography.countries[iso3];
  if (!geo || typeof area !== 'number') { rows.push({ iso3, name, out: 'no outline or area' }); continue; }
  const parts = geo.polygons.map((coordinates) => ({ coordinates, km2: geoArea({ type: 'Polygon', coordinates }) * R * R, centre: geoCentroid({ type: 'Polygon', coordinates }) }));
  parts.sort((a, b) => b.km2 - a.km2);
  const main = parts[0];
  const projection = geoAzimuthalEqualArea().rotate([-main.centre[0], -main.centre[1]]).scale(R).translate([0, 0]);
  const length = Math.sqrt(main.km2);
  const vertices = (p) => p.coordinates[0].map((c) => projection(c));
  const gap = (a, b) => { let best = Infinity; for (const [ax, ay] of a) for (const [bx, by] of b) { const d = Math.hypot(ax - bx, ay - by); if (d < best) best = d; } return best; };
  const kept = [main];
  const keptPoints = [vertices(main)];
  let remaining = parts.slice(1).filter((p) => p.km2 >= PART_SHARE * main.km2);
  for (let grew = true; grew;) {
    grew = false;
    for (const p of remaining) {
      const reach = (p.km2 >= BIG_PART_SHARE * main.km2 ? BIG_PART_REACH : PART_REACH) * length;
      const points = vertices(p);
      if (keptPoints.some((k) => gap(points, k) <= reach)) { kept.push(p); keptPoints.push(points); grew = true; }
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

  // Project, correct to the official area, and quantise to integer units around the box centre.
  const correction = Math.sqrt(area / keptKm2);
  const unit = Math.sqrt(area) / UNITS_ACROSS;
  const project = (ring) => ring.map(([lng, lat]) => { const [x, y] = projection([lng, lat]); return [x * correction / unit, y * correction / unit]; });
  const projected = kept.map((p) => p.coordinates.map(project));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const poly of projected) for (const [x, y] of poly[0]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  let d = '';
  for (const poly of projected) {
    for (const ring of poly) {
      const pts = simplify(ring.map(([x, y]) => [x - cx, y - cy]), TOLERANCE).map(([x, y]) => [Math.round(x), Math.round(y)]);
      const dedup = pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);
      if (dedup.length < 4 || Math.abs(planarArea(dedup)) < 2) continue;
      let px = dedup[0][0], py = dedup[0][1];
      d += `M${px} ${py}l`;
      const steps = [];
      for (let i = 1; i < dedup.length - 1; i++) { steps.push(`${dedup[i][0] - px} ${dedup[i][1] - py}`); px = dedup[i][0]; py = dedup[i][1]; }
      d += steps.join(' ').replace(/ -/g, '-') + 'z';
    }
  }
  const w = Math.ceil(x1 - x0), h = Math.ceil(y1 - y0);
  const u = Number(unit.toFixed(4));
  shapes[iso3] = { u, w, h, d };
  index.push({ iso3, area: Math.round(area), w: Math.round(w * u), h: Math.round(h * u) });
  row.bytes = d.length;
}

if (REPORT) {
  for (const r of rows) console.log([r.iso3, r.name.padEnd(28), String(r.area ?? '').padStart(9), String(r.keptKm2 ?? '').padStart(9), r.match ? (r.match * 100).toFixed(0) + '%' : '', `${r.kept ?? ''}/${r.parts ?? ''}`, r.parts90 ?? '', r.mainShare ? (r.mainShare * 100).toFixed(0) + '%' : '', r.bytes ?? '', r.out ?? ''].join('\t'));
  const total = Object.values(shapes).reduce((s, x) => s + JSON.stringify(x).length, 0);
  console.log(`${index.length} playable of ${sovereign.length}; outlines ${(total / 1024).toFixed(1)} KB, largest ${Math.max(...Object.values(shapes).map((x) => JSON.stringify(x).length))} B`);
  process.exit(0);
}

index.sort((a, b) => a.iso3.localeCompare(b.iso3));
const meta = {
  source: geography.source,
  areaSource: 'stats.json area-km2 (REST Countries, 2023)',
  projection: 'Lambert azimuthal equal-area centred on the largest part; outlines scaled to the official area',
};
writeFileSync(new URL('../src/data/size-up.json', import.meta.url), JSON.stringify({ ...meta, countries: index }) + '\n');
const sorted = Object.fromEntries(Object.entries(shapes).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(new URL('../src/data/size-up-shapes.json', import.meta.url), JSON.stringify(sorted) + '\n');
const dir = new URL('../public/size-up/', import.meta.url);
mkdirSync(dir, { recursive: true });
for (const file of readdirSync(dir)) if (file.endsWith('.json')) rmSync(new URL(file, dir));
for (const [iso3, shape] of Object.entries(sorted)) writeFileSync(new URL(`${iso3}.json`, dir), JSON.stringify(shape) + '\n');
const bytes = Object.values(sorted).map((s) => JSON.stringify(s).length);
console.log(`size-up: ${index.length} playable of ${sovereign.length}; outlines ${(bytes.reduce((a, b) => a + b, 0) / 1024).toFixed(1)} KB in all, ${Math.min(...bytes)} to ${Math.max(...bytes)} B each`);
