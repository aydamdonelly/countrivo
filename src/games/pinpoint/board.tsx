import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { KeyHint } from "@/features/play/key-hint";
import { boardOwnsKeys, isGameHelpOpen, oncePerPress, playedByKeys, standOn, typingIn, useWindowKey } from "@/features/play/keys";
import { PlayDock, PlayStage, useFrameTelling } from "@/features/play/shell/stage";
import { BREATH_MS } from "@/features/play/use-telling";
import { Borders, Land, MapButtons } from "@/games/_shared/map-defs";
import { WORLD, WORLD_W, clampFrame, frameBox, landBox, unionBox, useMapHand, useMapView, viewBox, zoomFrame, type Box, type Frame, type MapXY } from "@/games/_shared/map-view";
import { useLocale, useText } from "@/i18n/context";
import { projectPoint, unprojectPoint, type MapPoint } from "@/lib/game-logic/map-projection";
import type { PinpointReveal, PinpointView } from "@/lib/game-logic/pinpoint/engine";
import { Button } from "@/ui/button";
import { CountUp } from "@/ui/count-up";
import { Flag } from "@/ui/flag";
import type { PinpointAction } from "./module";
import { PIN_TEXT, ROUNDS, verdictWord } from "./text";
import "@/games/games.css";

export interface PinBoardProps {
  view: PinpointView;
  /** A move is out and nothing covers the wait: the map rests. */
  busy: boolean;
  /** Any move is out: the button waits. */
  waiting: boolean;
  act(action: PinpointAction): void;
}

/** How wide the map is once a pin stands: a third of the world, close enough to aim. */
const AIM_W = WORLD_W / 3;

function point(xy: MapXY): Box { return { minX: xy.x, minY: xy.y, maxX: xy.x, maxY: xy.y }; }

/** The frame of a reveal: your pin, the country, and the countries that lay nearer. Only what the server sent after the pin. */
export function revealFrame(reveal: PinpointReveal): Frame {
  const boxes: Box[] = [point(projectPoint(reveal)), point(projectPoint(reveal.nearest))];
  const land = landBox(reveal.path, projectPoint(reveal.nearest));
  // Land that lies across the date line has a box as wide as the world: the pin and its border frame it then.
  if (land && land.maxX - land.minX < 360) boxes.push(land);
  for (const near of reveal.nearer) boxes.push(point(near));
  const all = unionBox(boxes);
  return all ? frameBox(all, 30, 0.2) : WORLD;
}

function Pin({ at, className }: { at: MapPoint; className?: string }) {
  const p = projectPoint(at);
  // The pin keeps its size on screen whatever the zoom: `--k` is the share of the world the map shows.
  return <g className={`pp-pin${className ? ` ${className}` : ""}`} style={{ transform: `translate(${p.x}px, ${p.y}px) scale(calc(var(--k) * var(--pp-pin)))` }}>
    <path d="M0 0s-7-8-7-13a7 7 0 1 1 14 0C7-8 0 0 0 0Z" /><circle cy="-13" r="2.6" />
  </g>;
}

/**
 * The map is the whole stage. The first tap sets the pin and the map glides in around it; from there the pin
 * is dragged or tapped into place and dropped with the button. The board never knows where the country is:
 * its outline, its neighbours and the outlines of the countries that lay nearer arrive with the reveal.
 */
export function Board({ view, busy, waiting, act }: PinBoardProps) {
  const t = useText(PIN_TEXT), locale = useLocale(), telling = useFrameTelling();
  const reveal = view.current, last = view.round === ROUNDS - 1;
  const [pin, setPin] = useState<MapPoint | null>(null), [cross, setCross] = useState<MapPoint>({ lat: 20, lng: 0 });
  const map = useRef<SVGSVGElement>(null), grab = useRef<MapXY>({ x: 0, y: 0 });
  const root = useRef<HTMLDivElement>(null), dock = useRef<HTMLDivElement>(null);
  const mapView = useMapView(WORLD), glide = mapView.glide, frame = mapView.frame;
  const zoomed = frame.w < WORLD.w - 1;

  // The reveal frames the pin and the country, when the truth lands and not before.
  const goal = useMemo(() => reveal ? revealFrame(reveal) : null, [reveal]);
  const goalKey = goal ? viewBox(goal) : null, framed = useRef<string | null>(null);
  useEffect(() => {
    if (!goal || framed.current === goalKey) return;
    // Framed only once the move was made: a telling that ends early (reduced motion) must not swallow it.
    const timer = window.setTimeout(() => { framed.current = goalKey; glide(goal); }, telling.told ? 0 : BREATH_MS);
    return () => window.clearTimeout(timer);
  }, [goal, goalKey, glide, telling.told]);

  function place(next: MapPoint, aim = false) {
    const at = { lat: Math.max(-65, Math.min(85, next.lat)), lng: Math.max(-180, Math.min(180, next.lng)) };
    setPin(at); setCross(at);
    if (aim && frame.w > AIM_W) { const p = projectPoint(at); glide(clampFrame({ x: p.x, y: p.y, w: AIM_W, h: AIM_W * (WORLD.h / WORLD.w) })); }
  }
  function drop() {
    if (!pin || waiting || reveal) return;
    act({ t: "drop", lat: Math.round(pin.lat * 10000) / 10000, lng: Math.round(pin.lng * 10000) / 10000 });
  }
  function next() {
    if (telling.armed()) act({ t: "next" }); else telling.skip();
  }
  const hand = useMapHand({
    map, view: mapView, off: busy, wheel: "always", pan: zoomed,
    onTap: at => { if (!reveal) place(unprojectPoint(at.x, at.y), true); },
    grabs: (at, unit) => {
      if (reveal || !pin) return false;
      const p = projectPoint(pin), head = 13 * (frame.w / WORLD_W) * 2;
      if (Math.hypot(at.x - p.x, at.y - p.y) > 24 * unit && Math.hypot(at.x - p.x, at.y - (p.y - head)) > 24 * unit) return false;
      grab.current = { x: p.x - at.x, y: p.y - at.y };
      return true;
    },
    onGrab: at => place(unprojectPoint(at.x + grab.current.x, at.y + grab.current.y)),
  });

  /** A key on the map: the arrows move the pin, Enter and Space set and drop it, plus and minus zoom. */
  function onKeyDown(event: { key: string; shiftKey: boolean; repeat: boolean; metaKey: boolean; ctrlKey: boolean; altKey: boolean; preventDefault(): void }) {
    if (busy || reveal || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.repeat && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); return; }
    // A step is a fortieth of what the map shows: fine when close, quick from afar.
    const step = (event.shiftKey ? 0.25 : 1) * Math.max(0.1, frame.w / 80);
    const from = pin ?? cross;
    const to = event.key === "ArrowUp" ? { ...from, lat: from.lat + step } : event.key === "ArrowDown" ? { ...from, lat: from.lat - step }
      : event.key === "ArrowLeft" ? { ...from, lng: from.lng <= -180 ? 180 : from.lng - step } : event.key === "ArrowRight" ? { ...from, lng: from.lng >= 180 ? -180 : from.lng + step } : null;
    if (to) {
      event.preventDefault();
      if (pin) place(to); else setCross({ lat: Math.max(-65, Math.min(85, to.lat)), lng: Math.max(-180, Math.min(180, to.lng)) });
      const p = projectPoint(to);
      if (Math.abs(p.x - frame.x) > frame.w * 0.45 || Math.abs(p.y - frame.y) > frame.h * 0.45) mapView.set(clampFrame({ ...frame, x: p.x, y: p.y }));
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (pin) drop(); else place(cross, true);
    } else if (event.key === "+" || event.key === "=") { event.preventDefault(); glide(zoomFrame(frame, 1 / 1.7, pin ? projectPoint(pin) : undefined)); }
    else if (event.key === "-") { event.preventDefault(); glide(zoomFrame(frame, 1.7)); }
  }

  // The same keys from anywhere on the board: the map takes the key and the focus, and the page stays where it is.
  // After a pin is dropped, Enter does what the button does.
  useWindowKey(event => {
    const from = event.target, enter = event.key === "Enter", press = enter || event.key === " ";
    if (!press && !/^(Arrow(Up|Down|Left|Right)|[-+=])$/.test(event.key)) return;
    if (event.metaKey || event.ctrlKey || event.altKey || typingIn(from) || isGameHelpOpen() || !boardOwnsKeys(root.current)) return;
    if (from instanceof Node && map.current?.contains(from)) return;
    // Enter and Space on a button or a link press it.
    if (press && from instanceof HTMLElement && /^(BUTTON|A|SUMMARY)$/.test(from.tagName)) return;
    if (reveal) { if (enter && !event.repeat && !waiting) { event.preventDefault(); next(); } return; }
    if (busy) return;
    standOn(map.current);
    onKeyDown(event);
  });

  // A keyboard player keeps a place to stand: "Next country" once the pin is measured, the map of the next country.
  // The board is drawn anew for every round, so what the player used last is asked, not remembered here.
  const shown = !!reveal;
  useEffect(() => {
    if (!playedByKeys()) return;
    if (shown) standOn(dock.current?.querySelector("button"));
    else if (view.round > 0) standOn(map.current);
  }, [shown, view.round]);

  const target = reveal ? projectPoint(reveal.nearest) : null, source = reveal ? projectPoint(reveal) : null;
  const crossAt = projectPoint(cross), k = frame.w / WORLD_W;
  const scale: CSSProperties & Record<"--k", number> = { "--k": k };
  const points = reveal?.points ?? 0;
  const inFrame = (p: MapXY) => Math.abs(p.x - frame.x) < frame.w * 0.46 && Math.abs(p.y - frame.y) < frame.h * 0.44;

  return <>
    <PlayStage ref={root} className="pp" data-reveal={reveal ? "" : undefined}>
      <h2 className="pp-ask" data-long={t.find(view.country.iso3, view.country.name).length > 16 || undefined}>
        <Flag iso2={view.country.iso2} size="s" alt="" eager />
        {/* the question's own words hold the height, so the map never moves when the name alone stands there */}
        <span className="pp-ask-name" data-asked={t.find(view.country.iso3, view.country.name)}><span>{reveal ? reveal.name : t.find(view.country.iso3, view.country.name)}</span></span>
        {last ? <span className="pp-double"><b aria-hidden="true">{t.doubleShort}</b><span>{t.double}</span></span> : null}
      </h2>
      <div className="pp-mapbox">
        <svg ref={map} className="pp-map" viewBox={viewBox(frame)} style={scale} data-live={reveal ? undefined : ""}
          role={reveal ? "img" : "application"} tabIndex={reveal ? -1 : 0} onKeyDown={onKeyDown}
          aria-label={reveal ? t.heard(reveal, reveal.points) : t.mapLabel(view.country.iso3, view.country.name)} {...hand}>
          <Land className="map-land pp-ground" />
          {reveal ? <>
            <Borders className="map-borders map-truth" />
            {reveal.nearer.map((near, i) => {
              const shape = near.path;
              // The grey land is the mark; what it cost stands in the sentence under the map, in words.
              return <g key={near.iso3} className="pp-nearer" style={{ animationDelay: `calc(var(--rv-gap-at) + ${i * 60}ms)` }}>
                {shape ? <path d={shape} vectorEffect="non-scaling-stroke" /> : <circle cx={near.x} cy={near.y} r={5 * k} vectorEffect="non-scaling-stroke" />}
              </g>;
            })}
            <path className="pp-answer map-truth" d={reveal.path} vectorEffect="non-scaling-stroke" />
            {frame.w > 150 ? null : reveal.neighbours.filter(inFrame).map(n => <text key={n.name} className="pp-neighbour map-truth" x={n.x} y={n.y} textAnchor="middle">{n.name}</text>)}
            {target && source && !reveal.inside && Math.abs(source.x - target.x) < 360 ? <>
              <line className="pp-route rv-gap" x1={source.x} y1={source.y} x2={target.x} y2={target.y} vectorEffect="non-scaling-stroke" />
              <circle className="pp-target rv-gap" cx={target.x} cy={target.y} r={3.5 * k} vectorEffect="non-scaling-stroke" />
            </> : null}
            <Pin at={reveal} />
          </> : pin ? <Pin at={pin} className="pp-pin-live" />
            : <path className="pp-cross" d={`M${crossAt.x - 9 * k} ${crossAt.y}h${18 * k}M${crossAt.x} ${crossAt.y - 9 * k}v${18 * k}`} vectorEffect="non-scaling-stroke" />}
        </svg>
        {/* The way in stands there from the start, as in GeoWordle: a small country is a few pixels of the whole world. */}
        {reveal ? null : <MapButtons label={t.mapView}
          zoomIn={{ label: t.zoomIn, press: () => glide(zoomFrame(frame, 1 / 1.7, pin ? projectPoint(pin) : undefined)), off: busy || frame.w <= 12 }}
          zoomOut={zoomed ? { label: t.zoomOut, press: () => glide(zoomFrame(frame, 1.7)), off: busy } : undefined}
          world={zoomed ? { label: t.world, press: () => glide(WORLD) } : undefined} />}
      </div>
      {reveal ? <div className="pp-said">
        <p className="pp-verdict rv-verdict">
          <b>{verdictWord(reveal, t, locale)}</b>
          <span className="pp-points num">+<CountUp key={String(telling.told)} value={points} duration={400} animate={telling.told && telling.live} /></span>
        </p>
        {reveal.cost > 0 || last ? <p className="pp-why rv-verdict">{[reveal.cost > 0 ? t.nearer(reveal.away, reveal.cost) : null, last ? t.doubled(reveal.basePoints) + "." : null].filter(Boolean).join(" ")}</p> : null}
        <p className="pp-story rv-verdict">{reveal.story ?? reveal.where}</p>
      </div> : null}
      <p className="sr-only" role="status">{reveal ? (telling.told ? `${t.heard(reveal, reveal.points)} ${reveal.cost > 0 ? t.nearer(reveal.away, reveal.cost) : ""}` : "") : pin ? t.pinAt(`${pin.lat.toFixed(1)}°`, `${pin.lng.toFixed(1)}°`) : t.noPin}</p>
    </PlayStage>
    <PlayDock ref={dock} hint={<KeyHint keys={t.keys}>{t.hint}</KeyHint>}>
      {reveal ? <Button block disabled={waiting} onClick={next} onKeyDown={oncePerPress}>{last ? t.result : t.next}</Button>
        : pin ? <Button block disabled={waiting} onClick={drop}>{t.drop}</Button> : undefined}
    </PlayDock>
  </>;
}
