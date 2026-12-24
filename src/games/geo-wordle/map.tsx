import { Borders, Land } from "@/games/_shared/map-defs";
import { WORLD, frameBox, growBox, pathBox, unionBox, viewBox, type Box, type Frame } from "@/games/_shared/map-view";
import type { GeoGuess, GeoWordleView } from "@/lib/game-logic/geo-wordle/engine";
import { projectPoint } from "@/lib/game-logic/map-projection";
import { centroids } from "@/lib/data/centroids";
import { closestGuess, compass } from "./text";

/** A continent across: the map never frames less, so a frame says "somewhere here" and not "exactly here". */
const CONTINENT_W = 230;

export function centre(iso3: string): { x: number; y: number } | null {
  const c = centroids[iso3];
  return c ? projectPoint({ lat: c[0], lng: c[1] }) : null;
}

function boxOf(iso3: string, path: string | undefined): Box | null {
  const box = pathBox(path);
  if (box) return box;
  const c = centre(iso3);
  return c ? { minX: c.x, minY: c.y, maxX: c.x, maxY: c.y } : null;
}

/**
 * Where the hidden country can be, from what the rows already say: around the closest guess everything within
 * its distance, and the guesses that lie around that. Distances run between borders, so the circle is drawn
 * around the whole outline of that guess, and a continent is the least the map shows: the country is never
 * outside the frame, and the frame never says more than the rows do.
 */
export function searchFrame(view: Pick<GeoWordleView, "guesses" | "guessPaths" | "near">): Frame {
  if (!view.guesses.length) return WORLD;
  const closest = closestGuess(view.guesses);
  // The server names the part of the closest guess its distance was measured from; a country in one piece is its own part.
  const near = closest ? view.near ?? boxOf(closest.iso3, view.guessPaths[closest.iso3]) : null;
  if (!closest || !near || near.maxX - near.minX > 360) return WORLD;
  // A little more than the distance: the part was chosen by its corners.
  const reach = growBox(near, closest.distanceKm * 1.05 + 60);
  // A guess from the other side of the world would hold the frame open for ever: only the guesses around the search stay in it.
  const pad = Math.max(40, (reach.maxX - reach.minX) / 4);
  const around = view.guesses.flatMap(g => {
    const box = g === closest ? near : boxOf(g.iso3, view.guessPaths[g.iso3]), c = centre(g.iso3);
    return box && box.maxX - box.minX < 200 && c && c.x > reach.minX - pad && c.x < reach.maxX + pad && c.y > reach.minY - pad && c.y < reach.maxY + pad ? [box] : [];
  });
  const all = unionBox([reach, ...around]);
  return all ? frameBox(all, CONTINENT_W) : WORLD;
}

/** The finished board: the answer and every guess. */
function answerFrame(view: GeoWordleView): Frame {
  const boxes = view.guesses.flatMap(g => boxOf(g.iso3, view.guessPaths[g.iso3]) ?? []);
  const answer = view.answer ? boxOf(view.answer.iso3, view.answerPath ?? undefined) : null;
  if (answer) boxes.push(answer);
  const all = unionBox(boxes);
  return all ? frameBox(all, CONTINENT_W, 0.12) : WORLD;
}

/** The arrow of a row: one of eight directions. */
export function Arrow({ bearing, size = 20 }: { bearing: number; size?: number }) {
  return <svg className="gw-arrow" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" style={{ transform: `rotate(${compass(bearing) * 45 - 90}deg)` }}>
    <path d="M4 12h16m-6-6 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}

interface LandsProps {
  view: GeoWordleView;
  frame: Frame;
  /** The guess that is being told right now: its colour floods in, its arrow follows. */
  fresh?: string | null;
  arrows?: boolean;
}

/** Every guess in the colour of its distance; a country too small to see also as a dot. While the game runs, an arrow from each miss. */
export function GuessLands({ view, frame, fresh, arrows = true }: LandsProps) {
  const k = frame.w / 720, latest = view.guesses.at(-1);
  return <>
    {view.guesses.map(g => {
      if (g.correct && view.answerPath) return null;
      const d = view.guessPaths[g.iso3], box = pathBox(d), c = centre(g.iso3);
      const small = !box || Math.max(box.maxX - box.minX, box.maxY - box.minY) < frame.w / 60;
      return <g key={g.iso3} className={g.iso3 === fresh ? "map-truth" : undefined}>
        {d ? <path d={d} className={`gw-land gw-heat-${g.band}`} vectorEffect="non-scaling-stroke" /> : null}
        {small && c ? <circle className={`gw-land gw-heat-${g.band}`} cx={c.x} cy={c.y} r={4.5 * k} vectorEffect="non-scaling-stroke" /> : null}
      </g>;
    })}
    {arrows ? view.guesses.filter(g => !g.correct).map(g => {
      const c = centre(g.iso3);
      if (!c) return null;
      const last = g === latest;
      return <g key={`arrow-${g.iso3}`} className={`gw-map-arrow${last ? " gw-map-arrow-latest" : ""}${g.iso3 === fresh ? " rv-gap" : ""}`}
        transform={`translate(${c.x} ${c.y}) rotate(${compass(g.bearingDeg) * 45 - 90}) scale(${k * (last ? 2.8 : 2.3)})`}>
        <path d="M0 0h22m-7-7 7 7-7 7" className="gw-map-arrow-halo" /><path d="M0 0h22m-7-7 7 7-7 7" className="gw-map-arrow-line" /><circle r="3" className="gw-map-arrow-dot" />
      </g>;
    }) : null}
  </>;
}

/** The finished map: the answer in ink with its name, your guesses in their colours and the ways from each to the answer. */
export function AnswerMap({ view, label }: { view: GeoWordleView; label: string }) {
  const frame = answerFrame(view), k = frame.w / 720;
  const answer = view.answer ? centre(view.answer.iso3) : null;
  return <svg className="gw-map gw-answer-map" viewBox={viewBox(frame)} role="img" aria-label={label}>
    <Land className="map-land gw-ground" /><Borders />
    <GuessLands view={view} frame={frame} arrows={false} />
    {answer ? view.guesses.filter((g): g is GeoGuess => !g.correct).map(g => {
      const from = centre(g.iso3);
      return from && Math.abs(from.x - answer.x) < 360 ? <line key={g.iso3} className="gw-route" x1={from.x} y1={from.y} x2={answer.x} y2={answer.y} vectorEffect="non-scaling-stroke" /> : null;
    }) : null}
    {view.answerPath ? <path className="gw-answer-land" d={view.answerPath} vectorEffect="non-scaling-stroke" /> : null}
    {answer ? <circle className="gw-answer-ring" cx={answer.x} cy={answer.y} r={8 * k} vectorEffect="non-scaling-stroke" /> : null}
    {answer && view.answer ? <text className="gw-answer-label" x={answer.x} y={answer.y - 16 * k} fontSize={26 * k} textAnchor="middle">{view.answer.name}</text> : null}
  </svg>;
}
