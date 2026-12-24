/*
 * What the two map games share: a frame on the flat world map (720 by 300 units, see map-projection.ts),
 * the glide from one frame to the next, and the hand on the map: drag, pinch, wheel, tap.
 *
 * A frame is the box that must be visible. The map is drawn with the box fitted into its element, so on a
 * tall phone a wide frame shows more sea above and below it and never less land than the box holds. No
 * frame is computed from the size of the screen: the first HTML and the hydrated page are the same.
 */
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";

export interface Frame { x: number; y: number; w: number; h: number }
export interface Box { minX: number; minY: number; maxX: number; maxY: number }
export interface MapXY { x: number; y: number }

export const WORLD_W = 720, WORLD_H = 300;
export const WORLD: Frame = { x: WORLD_W / 2, y: WORLD_H / 2, w: WORLD_W, h: WORLD_H };
/** The closest look: about 500 km across. */
const MIN_W = 9;

export function viewBox(frame: Frame): string {
  const r = (n: number) => Math.round(n * 100) / 100;
  return `${r(frame.x - frame.w / 2)} ${r(frame.y - frame.h / 2)} ${r(frame.w)} ${r(frame.h)}`;
}

/** Keeps a frame on the map: no wider than the world, its centre inside it. */
export function clampFrame(frame: Frame): Frame {
  const w = Math.max(MIN_W, Math.min(WORLD_W, frame.w)), h = w * (frame.h / frame.w);
  if (w >= WORLD_W - 1) return WORLD;
  return { w, h, x: Math.max(w / 4, Math.min(WORLD_W - w / 4, frame.x)), y: Math.max(h / 4, Math.min(WORLD_H - h / 4, frame.y)) };
}

/** A frame `factor` times as wide around a point of the map (or its own centre). */
export function zoomFrame(frame: Frame, factor: number, around?: MapXY): Frame {
  const w = Math.max(MIN_W, Math.min(WORLD_W, frame.w * factor)), k = w / frame.w;
  const at = around ?? frame;
  // The point under the finger stays under the finger.
  return clampFrame({ w, h: frame.h * k, x: at.x + (frame.x - at.x) * k, y: at.y + (frame.y - at.y) * k });
}

/** The box of an SVG path's absolute M and L points. */
export function pathBox(path: string | undefined): Box | null {
  if (!path) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const m of path.matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)) {
    const x = Number(m[1]), y = Number(m[2]);
    if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  return Number.isFinite(minX) ? { minX, minY, maxX, maxY } : null;
}

/** Pieces of land this close to each other (six degrees) are looked at together. */
const TOGETHER = 12;

function apart(a: Box, b: Box): number {
  return Math.hypot(Math.max(0, a.minX - b.maxX, b.minX - a.maxX), Math.max(0, a.minY - b.maxY, b.minY - a.maxY));
}

/**
 * The box of the land one means by a country: its largest piece with the islands that lie around it, and the
 * piece at `near`. France is looked at in Europe and not across the Atlantic, New Zealand not around the world.
 */
export function landBox(path: string | undefined, near: MapXY): Box | null {
  const pieces = (path ?? "").split(/(?=M)/).flatMap(piece => pathBox(piece) ?? []);
  if (!pieces.length) return null;
  const size = (b: Box) => (b.maxX - b.minX) * (b.maxY - b.minY), at: Box = { minX: near.x, minY: near.y, maxX: near.x, maxY: near.y };
  const main = pieces.reduce((best, b) => size(b) > size(best) ? b : best), closest = pieces.reduce((best, b) => apart(b, at) < apart(best, at) ? b : best);
  let box = main, rest = pieces.filter(b => b !== main);
  for (let grown = true; grown;) {
    const joins = rest.filter(b => apart(b, box) <= TOGETHER);
    grown = joins.length > 0;
    box = unionBox([box, ...joins]) ?? box;
    rest = rest.filter(b => !joins.includes(b));
  }
  return unionBox([box, closest]);
}

export function unionBox(boxes: readonly Box[]): Box | null {
  if (!boxes.length) return null;
  return { minX: Math.min(...boxes.map(b => b.minX)), minY: Math.min(...boxes.map(b => b.minY)), maxX: Math.max(...boxes.map(b => b.maxX)), maxY: Math.max(...boxes.map(b => b.maxY)) };
}

/** A box grown by a distance on the ground. A degree of longitude is short near the poles, so the box grows wider there. */
export function growBox(box: Box, km: number): Box {
  const dy = (km / 111) * 2, lat = 85 - (box.minY + box.maxY) / 4;
  const dx = dy / Math.max(0.25, Math.cos(Math.max(Math.abs(lat) - (km / 111), 0) * Math.PI / 180));
  return { minX: box.minX - dx, minY: box.minY - dy, maxX: box.maxX + dx, maxY: box.maxY + dy };
}

/** The frame that shows a box with room around it, never narrower than `minW` and in the proportions of the world map. */
export function frameBox(box: Box, minW: number, pad = 0.08): Frame {
  const minX = Math.max(0, box.minX), maxX = Math.min(WORLD_W, box.maxX), minY = Math.max(0, box.minY), maxY = Math.min(WORLD_H, box.maxY);
  const ratio = WORLD_W / WORLD_H;
  const w = Math.min(WORLD_W, Math.max(minW, (maxX - minX) * (1 + 2 * pad), (maxY - minY) * (1 + 2 * pad) * ratio));
  if (w >= WORLD_W - 1) return WORLD;
  const h = w / ratio;
  return { w, h, x: Math.max(w / 2, Math.min(WORLD_W - w / 2, (minX + maxX) / 2)), y: Math.max(h / 2, Math.min(WORLD_H - h / 2, (minY + maxY) / 2)) };
}

function still(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

interface MapView {
  frame: Frame;
  /** Jumps there: a finger is moving the map. */
  set(next: Frame | ((now: Frame) => Frame)): void;
  /** Travels there in 400 ms; at once for a player who asked for less motion. */
  glide(next: Frame): void;
}

/** The frame on screen. It opens on `initial`, which the server draws too. */
export function useMapView(initial: Frame): MapView {
  const [frame, setFrame] = useState(initial);
  const now = useRef(initial), run = useRef(0);
  const set = useCallback((next: Frame | ((now: Frame) => Frame)) => {
    cancelAnimationFrame(run.current);
    now.current = typeof next === "function" ? next(now.current) : next;
    setFrame(now.current);
  }, []);
  const glide = useCallback((next: Frame) => {
    cancelAnimationFrame(run.current);
    const from = now.current;
    if (still() || (from.x === next.x && from.y === next.y && from.w === next.w)) { now.current = next; setFrame(next); return; }
    const began = performance.now();
    const step = (time: number) => {
      const t = Math.min(1, (time - began) / 400), e = 1 - (1 - t) ** 3;
      const mix = (a: number, b: number) => a + (b - a) * e;
      now.current = t === 1 ? next : { x: mix(from.x, next.x), y: mix(from.y, next.y), w: mix(from.w, next.w), h: mix(from.h, next.h) };
      setFrame(now.current);
      if (t < 1) run.current = requestAnimationFrame(step);
    };
    run.current = requestAnimationFrame(step);
  }, []);
  useEffect(() => () => cancelAnimationFrame(run.current), []);
  return { frame, set, glide };
}

interface MapHand {
  map: RefObject<SVGSVGElement | null>;
  view: MapView;
  /** Nothing answers: a move is out. */
  off?: boolean;
  /** A finger that went down and up in one place. */
  onTap?(point: MapXY): void;
  /** True when the finger went down on something that moves with it (a pin) and not on the map. */
  grabs?(point: MapXY, pixel: number): boolean;
  onGrab?(point: MapXY): void;
  /** One finger moves the map. Off while the whole world shows, so the page under it still scrolls. */
  pan?: boolean;
  /** The wheel zooms without a key held: only where the map is the whole stage. */
  wheel?: "always" | "pinch";
}

/** A point of the screen as a point of the map. */
function locateOn(node: SVGSVGElement | null, clientX: number, clientY: number): MapXY | null {
  const matrix = node?.getScreenCTM();
  if (!matrix) return null;
  const p = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
  return { x: p.x, y: p.y };
}

interface Press { x: number; y: number; unit: number; frame: Frame; moved: boolean; grabbed: boolean }

/** Pointer handlers for a map: `<svg ref={map} {...hand}>`. */
export function useMapHand({ map, view, off, onTap, grabs, onGrab, pan = true, wheel = "pinch" }: MapHand) {
  const fingers = useRef(new Map<number, MapXY>()), press = useRef<Press | null>(null);
  const pinch = useRef<{ distance: number; frame: Frame; at: MapXY } | null>(null);
  const frame = view.frame, set = view.set;

  const locate = (clientX: number, clientY: number) => locateOn(map.current, clientX, clientY);

  // The wheel must be able to stop the page from scrolling, which a React handler cannot.
  useEffect(() => {
    const node = map.current;
    if (!node) return;
    const onWheel = (event: WheelEvent) => {
      if (off || (wheel === "pinch" && !event.ctrlKey && !event.metaKey)) return;
      event.preventDefault();
      const at = locateOn(node, event.clientX, event.clientY) ?? undefined;
      set(now => zoomFrame(now, event.deltaY < 0 ? 1 / 1.2 : 1.2, at));
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, [map, off, wheel, set]);

  function onPointerDown(event: ReactPointerEvent<SVGSVGElement>) {
    if (off || (event.pointerType === "mouse" && event.button !== 0)) return;
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (fingers.current.size === 2) {
      const [a, b] = [...fingers.current.values()];
      const at = locate((a.x + b.x) / 2, (a.y + b.y) / 2);
      if (at) pinch.current = { distance: Math.hypot(a.x - b.x, a.y - b.y), frame, at };
      press.current = null;
      return;
    }
    const point = locate(event.clientX, event.clientY), matrix = map.current?.getScreenCTM();
    if (!point || !matrix) return;
    const unit = 1 / matrix.a;
    press.current = { x: event.clientX, y: event.clientY, unit, frame, moved: false, grabbed: grabs?.(point, unit) ?? false };
    // A finger that will move something keeps talking to the map when it leaves it.
    if (press.current.grabbed || pan) map.current?.setPointerCapture(event.pointerId);
  }
  function onPointerMove(event: ReactPointerEvent<SVGSVGElement>) {
    if (fingers.current.has(event.pointerId)) fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const two = pinch.current;
    if (two && fingers.current.size === 2) {
      const [a, b] = [...fingers.current.values()];
      set(zoomFrame(two.frame, Math.max(1, two.distance) / Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), two.at));
      return;
    }
    const down = press.current;
    if (!down || off) return;
    if (!down.moved && Math.hypot(event.clientX - down.x, event.clientY - down.y) < 5) return;
    down.moved = true;
    if (down.grabbed) { const point = locate(event.clientX, event.clientY); if (point) onGrab?.(point); return; }
    if (!pan) return;
    set(clampFrame({ ...down.frame, x: down.frame.x - (event.clientX - down.x) * down.unit, y: down.frame.y - (event.clientY - down.y) * down.unit }));
  }
  function end(event: ReactPointerEvent<SVGSVGElement>, tap: boolean) {
    fingers.current.delete(event.pointerId);
    if (pinch.current) { if (!fingers.current.size) pinch.current = null; press.current = null; return; }
    const down = press.current;
    press.current = null;
    if (!tap || !down || down.moved || off) return;
    const point = locate(event.clientX, event.clientY);
    if (point) onTap?.(point);
  }
  return {
    onPointerDown, onPointerMove,
    onPointerUp: (event: ReactPointerEvent<SVGSVGElement>) => end(event, true),
    onPointerCancel: (event: ReactPointerEvent<SVGSVGElement>) => end(event, false),
  };
}
