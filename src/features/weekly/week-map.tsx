"use client";

/*
 * The map of the weekly round. The pan, pinch, tap and keyboard handling is Pinpoint's (src/games/pinpoint/board.tsx),
 * copied so the two can change apart. Placing: tap or drag a pin, nothing is sent. Told: the pin, the place and the
 * line between them. The place is a prop and only ever passed once the server has told it. Coast and borders are the
 * files every map of the site draws (src/games/_shared/map-defs.tsx).
 */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Borders, Land, MapDefs } from "@/games/_shared/map-defs";
import { useText } from "@/i18n/context";
import type { Localized } from "@/i18n/locale";
import { projectPoint, unprojectPoint } from "@/lib/game-logic/map-projection";
import { controlEvent } from "@/lib/usage";
import { trackUsage } from "@/lib/usage-events";
import type { LatLon } from "@/lib/weekly/distance";

interface Viewport { x: number; y: number; zoom: number }
interface Gesture { x: number; y: number; unitsPerPixel: number; viewport: Viewport; dragged: boolean; dragPin: boolean }

const WORLD: Viewport = { x: 360, y: 150, zoom: 1 };
const MAX_ZOOM = 24;

interface Words { place: string; told: string; view: string; zoomIn: string; zoomOut: string; world: string; fit: string; at: (lat: string, lon: string) => string; empty: string }
const TEXT: Localized<Words> = {
  en: {
    place: "World map. Tap to place your pin. Arrow keys move it, Shift for small steps. Plus and minus zoom.",
    told: "World map with the place marked", view: "Map view", zoomIn: "Zoom in", zoomOut: "Zoom out", world: "Whole world", fit: "Show the place and your pin",
    at: (lat, lon) => `Pin at ${lat}, ${lon}.`, empty: "No pin yet.",
  },
  de: {
    place: "Weltkarte. Tippe, um deinen Pin zu setzen. Pfeiltasten bewegen ihn, mit Umschalt in kleinen Schritten. Plus und Minus zoomen.",
    told: "Weltkarte mit dem markierten Ort", view: "Kartenansicht", zoomIn: "Näher", zoomOut: "Weiter weg", world: "Ganze Welt", fit: "Ort und deinen Pin zeigen",
    at: (lat, lon) => `Pin bei ${lat}, ${lon}.`, empty: "Noch kein Pin.",
  },
};

function point(p: LatLon): { x: number; y: number } {
  return projectPoint({ lat: p.lat, lng: p.lon });
}

/** The view that holds the place and, if there is one, the pin. Never closer than a third of the world, so an island in an ocean still shows a coast. */
function toldViewport(place: LatLon, pin: LatLon | null): Viewport {
  const a = point(place), b = pin ? point(pin) : a;
  const width = Math.min(720, Math.max(240, Math.abs(a.x - b.x) * 1.5 + 40, (Math.abs(a.y - b.y) * 1.5 + 30) * 2));
  const height = width / 2;
  return { x: Math.max(width / 2, Math.min(720 - width / 2, (a.x + b.x) / 2)), y: Math.max(Math.min(150, height / 2), Math.min(Math.max(150, 300 - height / 2), (a.y + b.y) / 2)), zoom: 720 / width };
}

function degrees(value: number, positive: string, negative: string): string {
  return `${Math.abs(value).toFixed(1)}° ${value >= 0 ? positive : negative}`;
}

interface WeekMapProps {
  /** This device's pin. */
  pin: LatLon | null;
  /** Given while a pin can be placed. */
  onPin?: (pin: LatLon) => void;
  /** The place, once it is told. */
  place?: LatLon;
  placeName?: string;
  busy?: boolean;
}

export function WeekMap({ pin, onPin, place, placeName, busy = false }: WeekMapProps) {
  const t = useText(TEXT);
  const told = place !== undefined;
  const placing = !!onPin && !told;
  const home = place ? toldViewport(place, pin) : WORLD;
  const [moved, setMoved] = useState<Viewport | null>(null);
  const viewport = moved ?? home;
  const [crosshair, setCrosshair] = useState<LatLon>({ lat: 15, lon: 0 });
  const [pixelWidth, setPixelWidth] = useState(640);
  const svg = useRef<SVGSVGElement>(null), gesture = useRef<Gesture | null>(null), zoomed = useRef(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>()), pinch = useRef<{ distance: number; viewport: Viewport } | null>(null);
  useEffect(() => {
    const node = svg.current;
    if (!node) return;
    const observer = new ResizeObserver(() => setPixelWidth(node.clientWidth || 640));
    observer.observe(node);
    // A wheel over the map zooms the map and never the page; React's own wheel listener is passive and cannot say so.
    const wheel = (event: WheelEvent) => event.preventDefault();
    node.addEventListener("wheel", wheel, { passive: false });
    return () => { observer.disconnect(); node.removeEventListener("wheel", wheel); };
  }, []);

  function setViewport(update: Viewport | ((previous: Viewport) => Viewport)) {
    setMoved(previous => typeof update === "function" ? update(previous ?? home) : update);
  }
  function put(next: LatLon) {
    setCrosshair(next);
    onPin?.({ lat: Math.round(next.lat * 1e4) / 1e4, lon: Math.round(next.lon * 1e4) / 1e4 });
  }
  function locate(clientX: number, clientY: number) {
    const matrix = svg.current?.getScreenCTM();
    if (!matrix) return null;
    const p = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
    return { x: p.x, y: p.y };
  }
  function unproject(p: { x: number; y: number }): LatLon {
    const q = unprojectPoint(p.x, p.y);
    return { lat: q.lat, lon: q.lng };
  }
  function zoom(amount: number) {
    if (!zoomed.current) { zoomed.current = true; trackUsage(controlEvent("zoom"), { action: "zoom", target: "week" }); }
    setViewport(v => {
      const focus = placing && pin ? point(pin) : null;
      return { x: focus?.x ?? v.x, y: focus?.y ?? v.y, zoom: Math.max(1, Math.min(MAX_ZOOM, v.zoom * amount)) };
    });
  }
  function pointerDown(e: PointerEvent<SVGSVGElement>) {
    if (busy) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    svg.current?.setPointerCapture(e.pointerId);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { distance: Math.hypot(a.x - b.x, a.y - b.y), viewport };
      gesture.current = null;
      return;
    }
    const p = locate(e.clientX, e.clientY), matrix = svg.current?.getScreenCTM();
    if (!p || !matrix) return;
    const selected = placing && pin ? point(pin) : null;
    // The pin's head is above its tip: a finger on either one takes the pin along.
    const reach = 26 / matrix.a;
    gesture.current = { x: e.clientX, y: e.clientY, unitsPerPixel: 1 / matrix.a, viewport, dragged: false, dragPin: !!selected && Math.abs(p.x - selected.x) < reach && p.y - selected.y < reach * 0.6 && selected.y - p.y < reach * 1.6 };
  }
  function pointerMove(e: PointerEvent<SVGSVGElement>) {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()], initial = pinch.current;
      setViewport({ ...initial.viewport, zoom: Math.max(1, Math.min(MAX_ZOOM, initial.viewport.zoom * Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, initial.distance))) });
      return;
    }
    const g = gesture.current;
    if (!g || busy) return;
    if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 4 && !g.dragged) return;
    g.dragged = true;
    const p = locate(e.clientX, e.clientY);
    if (!p) return;
    if (g.dragPin && placing) put(unproject(p));
    else setViewport({ ...g.viewport, x: Math.max(0, Math.min(720, g.viewport.x - (e.clientX - g.x) * g.unitsPerPixel)), y: Math.max(0, Math.min(300, g.viewport.y - (e.clientY - g.y) * g.unitsPerPixel)) });
  }
  function pointerUp(e: PointerEvent<SVGSVGElement>) {
    pointers.current.delete(e.pointerId);
    if (pinch.current) { if (!pointers.current.size) pinch.current = null; gesture.current = null; return; }
    const g = gesture.current;
    gesture.current = null;
    if (!g || g.dragged || !placing || busy) return;
    const p = locate(e.clientX, e.clientY);
    if (p && p.y >= 0 && p.y <= 300 && p.x >= 0 && p.x <= 720) put(unproject(p));
  }
  function keyboard(e: KeyboardEvent<SVGSVGElement>) {
    if (e.key === "+" || e.key === "=") { e.preventDefault(); zoom(1.7); return; }
    if (e.key === "-") { e.preventDefault(); zoom(1 / 1.7); return; }
    if (!placing || busy) return;
    const from = pin ?? crosshair, step = (e.shiftKey ? 0.1 : 1) * Math.max(0.2, Math.min(1, 4 / viewport.zoom));
    let next: LatLon | null = null;
    if (e.key === "ArrowUp") next = { ...from, lat: Math.min(85, from.lat + step) };
    if (e.key === "ArrowDown") next = { ...from, lat: Math.max(-65, from.lat - step) };
    if (e.key === "ArrowLeft") next = { ...from, lon: from.lon - step < -180 ? 180 : from.lon - step };
    if (e.key === "ArrowRight") next = { ...from, lon: from.lon + step > 180 ? -180 : from.lon + step };
    if (!next && (e.key === "Enter" || e.key === " ") && !pin) { e.preventDefault(); put(crosshair); return; }
    if (!next) return;
    e.preventDefault();
    if (pin) put(next); else setCrosshair(next);
    const p = point(next);
    setViewport(v => Math.abs(p.x - v.x) > 330 / v.zoom || Math.abs(p.y - v.y) > 160 / v.zoom ? { ...v, x: p.x, y: p.y } : v);
  }

  const w = 720 / viewport.zoom, h = 360 / viewport.zoom;
  // One map unit in CSS pixels, so the marks keep their size on screen at every zoom and width.
  const unit = w / Math.max(240, pixelWidth);
  const own = pin ? point(pin) : null, target = place ? point(place) : null, cross = point(crosshair);
  return <div className="week-map-wrap" data-told={told || undefined}>
    <MapDefs />
    <svg ref={svg} className="week-map" viewBox={`${viewport.x - w / 2} ${viewport.y - h / 2} ${w} ${h}`} role={placing ? "application" : "img"}
      aria-label={placing ? t.place : placeName ? `${t.told}: ${placeName}` : t.told} tabIndex={placing ? 0 : -1} data-placing={placing || undefined}
      onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp}
      onPointerCancel={e => { pointers.current.delete(e.pointerId); gesture.current = null; pinch.current = null; }}
      onDoubleClick={() => zoom(2)} onKeyDown={keyboard} onWheel={e => zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2)}>
      <Land className="week-map-land" /><Borders className="week-map-borders" />
      {own && target && Math.abs(own.x - target.x) < 360 ? <line className="week-map-line" x1={own.x} y1={own.y} x2={target.x} y2={target.y} strokeWidth={1.5 * unit} strokeDasharray={`${5 * unit} ${4 * unit}`} /> : null}
      {target ? <g className="week-map-place" transform={`translate(${target.x} ${target.y}) scale(${unit})`}><circle r="9" /><circle r="3.5" /></g> : null}
      {own ? <g className="week-map-pin" transform={`translate(${own.x} ${own.y}) scale(${unit * 1.5})`}><path d="M0 0s-7-8-7-13a7 7 0 1 1 14 0C7-8 0 0 0 0Z" /><circle cy="-13" r="2.5" /></g>
        : placing ? <g className="week-map-cross" transform={`translate(${cross.x} ${cross.y}) scale(${unit})`}><path d="M-9 0h18M0-9v18" /></g> : null}
    </svg>
    <div className="week-map-zoom" role="group" aria-label={t.view}>
      <button type="button" onClick={() => zoom(1.7)} aria-label={t.zoomIn} disabled={viewport.zoom >= MAX_ZOOM}>+</button>
      <button type="button" onClick={() => zoom(1 / 1.7)} aria-label={t.zoomOut} disabled={viewport.zoom <= 1}>−</button>
      <button type="button" onClick={() => setMoved(told ? WORLD : null)} aria-label={t.world} disabled={viewport.zoom === 1 && viewport.x === WORLD.x && viewport.y === WORLD.y}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M4 12h16M12 4c-5 5-5 11 0 16M12 4c5 5 5 11 0 16" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
      </button>
      {told ? <button type="button" onClick={() => setMoved(null)} aria-label={t.fit} disabled={moved === null}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
      </button> : null}
    </div>
    {placing ? <span className="sr-only" role="status">{pin ? t.at(degrees(pin.lat, "N", "S"), degrees(pin.lon, "E", "W")) : t.empty}</span> : null}
  </div>;
}
