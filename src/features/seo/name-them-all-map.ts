import { countryBriefs } from "@/lib/data/briefs";
import { pageAtlas } from "@/lib/data/page-atlas";
import { sovereignIso3 } from "@/lib/data/sovereign";

/** The part of the world map one continent's quiz draws: its frame, the outlines inside it, the dots of its smallest states. */
export interface NameAllMap {
  viewBox: string;
  shapes: Record<string, string>;
  points: Record<string, number[]>;
}

interface Box { left: number; top: number; right: number; bottom: number }

/** The box of an outline of the page atlas: steps of tenths from the point before, or absolute pairs for the smallest places. */
function boxOf(path: string): Box | null {
  const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (const ring of path.split("M").filter(Boolean)) {
    const numbers = (ring.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number), steps = !/L/i.test(ring) || ring.includes("l");
    let x = 0, y = 0;
    for (let i = 0; i + 1 < numbers.length; i += 2) {
      if (i === 0 || !steps) { x = numbers[i]; y = numbers[i + 1]; } else { x += numbers[i]; y += numbers[i + 1]; }
      if (x < box.left) box.left = x; if (x > box.right) box.right = x; if (y < box.top) box.top = y; if (y > box.bottom) box.bottom = y;
    }
  }
  return Number.isFinite(box.left) ? box : null;
}

/**
 * Read from the light atlas the pages draw (page-atlas.ts), not from the games' one. Pure, so the first HTML and
 * the browser make the same picture: the outlines that can be seen in the continent's box at any width.
 */
export function nameAllMap(continent: string): NameAllMap {
  const sovereign = new Set(sovereignIso3);
  const pool = countryBriefs.filter(country => country.continent === continent && sovereign.has(country.iso3));
  const boxes = new Map(Object.entries(pageAtlas.shapes).flatMap(([iso3, path]) => { const box = boxOf(path); return box ? [[iso3, box] as const] : []; }));
  const own: Box[] = pool.flatMap(country => {
    const box = boxes.get(country.iso3), point = pageAtlas.points[country.iso3];
    return box ? [box] : point ? [{ left: point[0], top: point[1], right: point[0], bottom: point[1] }] : [];
  });
  if (!own.length) return { viewBox: pageAtlas.viewBox, shapes: pageAtlas.shapes, points: pageAtlas.points };
  const left = Math.min(...own.map(b => b.left)) - 8, top = Math.min(...own.map(b => b.top)) - 8;
  const right = Math.max(...own.map(b => b.right)) + 8, bottom = Math.max(...own.map(b => b.bottom)) + 8;
  const round = (n: number) => Math.round(n * 10) / 10;
  // The picture keeps its proportions inside a box that is between 0.9 and 3 times as wide as high (name-them-all.css:
  // 288 by 320 on the narrowest phone, 959 by 320 just under the desktop layout), so more of the world than the frame
  // shows beside or above it. Everything that can be seen at any width stays; the rest of the world is not sent.
  const WIDEST = 3.05, NARROWEST = 0.85;
  const beside = Math.max(0, ((bottom - top) * WIDEST - (right - left)) / 2), above = Math.max(0, ((right - left) / NARROWEST - (bottom - top)) / 2);
  const seen = (box: Box) => box.right > left - beside && box.left < right + beside && box.bottom > top - above && box.top < bottom + above;
  return {
    viewBox: `${round(left)} ${round(top)} ${round(right - left)} ${round(bottom - top)}`,
    shapes: Object.fromEntries(Object.entries(pageAtlas.shapes).filter(([iso3]) => { const box = boxes.get(iso3); return box ? seen(box) : false; })),
    points: Object.fromEntries(pool.flatMap(country => pageAtlas.points[country.iso3] && !pageAtlas.shapes[country.iso3] ? [[country.iso3, pageAtlas.points[country.iso3]] as const] : [])),
  };
}
