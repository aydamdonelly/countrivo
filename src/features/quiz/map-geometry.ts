/*
 * The map a map quiz is played on, cut from the world atlas (Equal Earth, 720 by 324): the window of a
 * continent, the outline and the middle of each of its countries, and which of them are too small for a
 * finger and get a ring. Oceania lies on both edges of the atlas, so its eastern islands are moved over
 * to stand right of Fiji.
 */
import type { QuizRegion } from "@/content/quiz-regions";
import { worldAtlas } from "@/lib/data/world-atlas";

export type Box = readonly [x: number, y: number, width: number, height: number];

export interface MapLand {
  iso3: string;
  /** Empty for a state the atlas only knows as a point. */
  d: string;
  cx: number;
  cy: number;
  /** Too small to tap: drawn with a ring around its middle. */
  small: boolean;
  /** The shorter side of its largest outline, in atlas units. */
  span: number;
}

export interface RegionMap {
  box: Box;
  lands: MapLand[];
  /** Every other country in the window, as one outline that cannot be tapped. */
  context: string;
}

/** The window of each set, in atlas units. The world's leaves out the empty sea at both edges of the atlas: its lands run from Alaska at 46 to New Zealand at 685. */
const WINDOWS: Readonly<Record<QuizRegion, Box>> = {
  world: [38, 0, 656, 324],
  europe: [318, 8, 118, 88],
  africa: [306, 76, 174, 202],
  asia: [400, 34, 232, 180],
  americas: [96, 2, 206, 320],
  oceania: [566, 146, 188, 164],
};

/** An outline narrower and lower than this many atlas units is small. */
const SMALL = 4;
/** How far the islands east of the date line are moved so that they stand right of Fiji. */
const WRAP = 700;
const WRAP_BELOW = 300;

function bounds(d: string): [number, number, number, number] | null {
  const numbers = d.match(/-?\d+(?:\.\d+)?/g);
  if (!numbers || numbers.length < 2) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let index = 0; index + 1 < numbers.length; index += 2) {
    const x = Number(numbers[index]), y = Number(numbers[index + 1]);
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return [x0, y0, x1, y1];
}

/** The bounds of the largest ring of an outline. */
function largest(d: string): [number, number, number, number] | null {
  let best: [number, number, number, number] | null = null, size = -1;
  for (const ring of d.match(/M[^M]+/g) ?? []) {
    const box = bounds(ring);
    if (!box) continue;
    const area = (box[2] - box[0]) * (box[3] - box[1]);
    if (area > size) { size = area; best = box; }
  }
  return best;
}

/** Moves every ring of an outline that lies at the western edge over to the eastern one. */
function wrapped(d: string): string {
  return (d.match(/M[^M]+/g) ?? []).map(ring => {
    const box = bounds(ring);
    if (!box || (box[0] + box[2]) / 2 >= WRAP_BELOW) return ring;
    let even = true;
    return ring.replace(/-?\d+(?:\.\d+)?/g, value => { const out = even ? String(Math.round((Number(value) + WRAP) * 100) / 100) : value; even = !even; return out; });
  }).join("");
}

const cache = new Map<string, RegionMap>();

/** The map of a set. `countries` are the states of the set by ISO code. */
export function regionMap(region: QuizRegion, countries: readonly string[]): RegionMap {
  const key = `${region}:${countries.join(",")}`;
  const known = cache.get(key);
  if (known) return known;
  const box = WINDOWS[region];
  const own = new Set(countries);
  const wrap = region === "oceania";
  const lands: MapLand[] = [];
  const rest: string[] = [];
  for (const iso3 of countries) {
    const shape = worldAtlas.shapes[iso3];
    if (shape) {
      const d = wrap ? wrapped(shape) : shape;
      // An island state is as large as its largest island, and that island is where its ring stands.
      const b = largest(d);
      if (!b) continue;
      const small = Math.max(b[2] - b[0], b[3] - b[1]) < SMALL;
      // The world map asks only what a finger can find on it; its small states are part of the picture.
      if (region === "world" && small) { rest.push(d); continue; }
      // The middle of the part that is in the window: Russia's lies far east of the map of Europe.
      const x0 = Math.max(b[0], box[0]), x1 = Math.min(b[2], box[0] + box[2]), y0 = Math.max(b[1], box[1]), y1 = Math.min(b[3], box[1] + box[3]);
      lands.push({ iso3, d, cx: x1 > x0 ? (x0 + x1) / 2 : (b[0] + b[2]) / 2, cy: y1 > y0 ? (y0 + y1) / 2 : (b[1] + b[3]) / 2, small, span: Math.min(b[2] - b[0], b[3] - b[1]) });
      continue;
    }
    const point = worldAtlas.points[iso3];
    if (!point || region === "world") continue;
    lands.push({ iso3, d: "", cx: point[0] < WRAP_BELOW && wrap ? point[0] + WRAP : point[0], cy: point[1], small: true, span: 0 });
  }
  for (const [iso3, shape] of Object.entries(worldAtlas.shapes)) {
    if (own.has(iso3)) continue;
    const b = bounds(shape);
    if (b && b[2] >= box[0] && b[0] <= box[0] + box[2] && b[3] >= box[1] && b[1] <= box[1] + box[3]) rest.push(shape);
  }
  const map: RegionMap = { box, lands, context: rest.join("") };
  cache.set(key, map);
  return map;
}

/** The countries of a set a round can ask for. */
export function mapPool(region: QuizRegion, countries: readonly string[]): string[] {
  return regionMap(region, countries).lands.map(land => land.iso3);
}

/** A window zoomed by `factor` around a point, kept inside the map's own window. */
export function zoomed(base: Box, view: Box, factor: number, x: number, y: number): Box {
  const width = Math.min(base[2], Math.max(base[2] / 10, view[2] / factor));
  const scale = width / view[2];
  const height = view[3] * scale;
  return clamped(base, [x - (x - view[0]) * scale, y - (y - view[1]) * scale, width, height]);
}

export function clamped(base: Box, view: Box): Box {
  const width = Math.min(view[2], base[2]), height = Math.min(view[3], base[3]);
  const x = Math.min(Math.max(view[0], base[0]), base[0] + base[2] - width);
  const y = Math.min(Math.max(view[1], base[1]), base[1] + base[3] - height);
  return [x, y, width, height];
}

/** The ring as it is drawn, and how far around it a finger still means it, in screen pixels. */
export const RING_DISC = 11;
export const RING_REACH = 24;
/** An outline narrower than this on screen is one a finger aims at on purpose. */
export const TIGHT = 44;

/**
 * Which country a tap means. `under` is the outline under the finger, `scale` the screen pixels of one
 * atlas unit, `x` and `y` the tap in atlas units.
 *
 * A ring wins on its own disc. Next comes a narrow outline that was hit itself: Belgium beside
 * Luxembourg's ring. Then a ring within a finger's reach, over a large neighbour or the sea. Then the
 * outline under the finger, and on open sea the nearest narrow outline within reach.
 */
export function pickLand(lands: readonly MapLand[], x: number, y: number, scale: number, under: string | null): string | null {
  let ring: MapLand | null = null, ringAt = RING_REACH;
  let near: MapLand | null = null, nearAt = RING_REACH;
  let hit: MapLand | null = null;
  for (const land of lands) {
    const distance = Math.hypot(land.cx - x, land.cy - y) * scale;
    if (land.iso3 === under) hit = land;
    if (land.small) { if (distance < ringAt) { ring = land; ringAt = distance; } }
    else if (land.span * scale < TIGHT && distance < nearAt) { near = land; nearAt = distance; }
  }
  if (ring && ringAt <= RING_DISC) return ring.iso3;
  if (hit && !hit.small && hit.span * scale < TIGHT) return hit.iso3;
  if (ring) return ring.iso3;
  if (under) return under;
  return near ? near.iso3 : null;
}
