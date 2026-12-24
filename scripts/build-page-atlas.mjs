// The world map the pages draw (/countries, /world-map-quiz): the outlines of
// src/data/client-world-atlas.json, written for the wire. Same viewBox and the same countries;
// each ring is thinned to what a map of at most 1,120 CSS pixels can show (Douglas-Peucker, 0.1
// of a map unit, about a seventh of a pixel there), islands too small to paint are dropped as
// long as a country keeps one, and the points are written as one-decimal steps from the last
// point instead of absolute two-decimal pairs. Run after build-client-geography.mjs:
//   node scripts/build-page-atlas.mjs
import { readFileSync, writeFileSync } from "node:fs";

const dataRoot = new URL("../src/data/", import.meta.url);
const atlas = JSON.parse(readFileSync(new URL("client-world-atlas.json", dataRoot), "utf8"));
const countries = JSON.parse(readFileSync(new URL("countries.json", dataRoot), "utf8"));

const TOLERANCE = 0.1;
/** A ring under this area (square map units) is under a fifth of a pixel on the widest map. */
const MIN_AREA = 0.04;

function rings(d) {
  return d.split("M").filter(Boolean).map(part => part.replace(/Z/gi, "").split("L").map(pair => pair.split(",").map(Number)));
}

function area(ring) {
  let sum = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2;
}

function thin(points, tolerance) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [first, last] = stack.pop();
    const [x1, y1] = points[first], [x2, y2] = points[last];
    const dx = x2 - x1, dy = y2 - y1, length = Math.hypot(dx, dy);
    let worst = 0, at = -1;
    for (let i = first + 1; i < last; i += 1) {
      const [x, y] = points[i];
      const distance = length === 0 ? Math.hypot(x - x1, y - y1) : Math.abs(dy * x - dx * y + x2 * y1 - y2 * x1) / length;
      if (distance > worst) { worst = distance; at = i; }
    }
    if (worst > tolerance && at > 0) { keep[at] = 1; stack.push([first, at], [at, last]); }
  }
  return points.filter((_, i) => keep[i]);
}

/** A number in tenths, as SVG reads it shortest: `-.6`, `12`, `3.4`. */
const tenths = value => String(value / 10).replace(/^(-?)0\./, "$1.");
/** Two numbers need a separator only when the second does not start with a sign. */
const pair = (x, y) => `${tenths(x)}${y < 0 ? "" : " "}${tenths(y)}`;

function write(ring) {
  const grid = ring.map(([x, y]) => [Math.round(x * 10), Math.round(y * 10)]);
  let [px, py] = grid[0];
  let out = `M${pair(px, py)}`, steps = "";
  for (const [x, y] of grid.slice(1)) {
    const dx = x - px, dy = y - py;
    if (dx === 0 && dy === 0) continue;
    steps += `${steps && dx >= 0 ? " " : ""}${pair(dx, dy)}`;
    px = x; py = y;
  }
  return steps ? `${out}l${steps}z` : "";
}

const before = Object.values(atlas.shapes).reduce((sum, d) => sum + d.length, 0);
const shapes = {};
for (const [iso3, d] of Object.entries(atlas.shapes)) {
  const all = rings(d).filter(ring => ring.length >= 3).sort((a, b) => area(b) - area(a));
  const shown = all.filter((ring, index) => index === 0 || area(ring) >= MIN_AREA);
  const written = shown.map(ring => {
    // A closed ring repeats its first point; thinning works on the open line and the path closes itself.
    const open = ring.length > 3 && ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1] ? ring.slice(0, -1) : ring;
    const thinned = thin([...open, open[0]], TOLERANCE).slice(0, -1);
    return write(thinned.length >= 3 ? thinned : open);
  }).filter(Boolean).join("");
  // A place smaller than the grid (Vatican City) keeps the outline it came with.
  shapes[iso3] = written || d;
}

// What a link on the map needs, so the map does not pull the country table into the page with it.
const bySlug = Object.fromEntries(countries.map(country => [country.iso3, country]));
const places = {};
for (const iso3 of [...Object.keys(shapes), ...Object.keys(atlas.points)]) {
  const country = bySlug[iso3];
  if (country) places[iso3] = [country.slug, country.displayName ?? country.name, country.continent];
}
const points = Object.fromEntries(Object.entries(atlas.points).map(([iso3, [x, y]]) => [iso3, [Math.round(x * 10) / 10, Math.round(y * 10) / 10]]));

writeFileSync(new URL("page-world-atlas.json", dataRoot), JSON.stringify({ viewBox: atlas.viewBox, shapes, points, places }) + "\n");
const after = Object.values(shapes).reduce((sum, d) => sum + d.length, 0);
console.log(`Page atlas: ${Object.keys(shapes).length} outlines, ${before.toLocaleString("en-US")} to ${after.toLocaleString("en-US")} characters of path data`);
