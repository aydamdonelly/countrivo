/**
 * Size Up: engine, scoring curve, boards over thousands of seeds, outline data, stage layout,
 * codec and payload. Offline, no database.
 *
 *   node --import tsx scripts/check-size-up.ts
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { mulberry32 } from "../src/lib/seeded-random";
import { sovereignIso3 } from "../src/lib/data/public";
import { sizeUpEntries, type SizeUpShape } from "../src/lib/data/size-up";
import {
  MAX_RATIO,
  MAX_SCORE,
  MIN_RATIO,
  MIN_START_GAP,
  REFERENCE_ISO3,
  ROUNDS,
  ROUND_WEIGHTS,
  SLIDER_STEPS,
  STAGE_H,
  STAGE_W,
  areaForStep,
  createSizeUp,
  factLine,
  guessLine,
  lock,
  next,
  pointsFor,
  proportions,
  sizeUpPool,
  sizeUpShapeError,
  sizeUpView,
  stageLayout,
  truthStep,
  type SizeUpState,
} from "../src/lib/game-logic/size-up/engine";
import { gameModule } from "../src/games/size-up/module";
import { codec } from "../src/games/size-up/codec";
import type { SizeUpAction } from "../src/games/size-up/module";

const root = process.cwd();
let checks = 0;
let failures = 0;
function check(ok: boolean, what: string): void {
  checks += 1;
  if (!ok) {
    failures += 1;
    if (failures <= 40) console.error(`FAIL ${what}`);
  }
}
const near = (a: number, b: number, tolerance: number) => Math.abs(a - b) <= tolerance;

// --- the curve ---------------------------------------------------------------
const A = 500_000;
const table: [number, number][] = [[1, 100], [1.02, 99], [1.25, 90], [1.5, 82], [2, 70], [3, 52], [5, 30], [10, 0], [40, 0]];
for (const [ratio, points] of table) {
  check(pointsFor(A * ratio, A) === points, `curve: ${ratio} x too big scores ${points} (got ${pointsFor(A * ratio, A)})`);
  check(pointsFor(A / ratio, A) === points, `curve: ${ratio} x too small scores ${points} (got ${pointsFor(A / ratio, A)})`);
}
let previous = 101;
for (let k = 0; k <= 400; k += 1) {
  const ratio = 10 ** (k / 400);
  const p = pointsFor(A * ratio, A);
  check(p <= previous && p >= 0 && p <= 100 && Number.isInteger(p), `curve: monotone whole points at ratio ${ratio.toFixed(3)}`);
  check(p === pointsFor(A, A * ratio), `curve: symmetric at ratio ${ratio.toFixed(3)}`);
  previous = p;
}
check(pointsFor(0, A) === 0 && pointsFor(A, 0) === 0 && pointsFor(Number.NaN, A) === 0, "curve: no points for a missing size");
check(MAX_SCORE === 600 && ROUND_WEIGHTS.length === ROUNDS && ROUNDS === 5 && ROUND_WEIGHTS[4] === 2 && ROUND_WEIGHTS.slice(0, 4).every((w) => w === 1), "five rounds, the last double, 600 maximum");

// --- outline data ------------------------------------------------------------
const shapes: Record<string, SizeUpShape> = JSON.parse(readFileSync(path.join(root, "src/data/size-up-shapes.json"), "utf8"));
const stats: Record<string, Record<string, number | null>> = JSON.parse(readFileSync(path.join(root, "src/data/stats.json"), "utf8"));
const publicDir = path.join(root, "public/size-up");
const publicFiles = readdirSync(publicDir).filter((f) => f.endsWith(".json"));
check(publicFiles.length === sizeUpEntries.length && Object.keys(shapes).length === sizeUpEntries.length, `one outline per index entry (${sizeUpEntries.length})`);
const sovereign = new Set(sovereignIso3);

/** Area of an outline from its path, in km², by the shoelace formula over every ring. */
function outlineArea(shape: SizeUpShape): number {
  let total = 0;
  for (const ring of shape.d.split("z").filter(Boolean)) {
    const m = ring.match(/^M(-?\d+) (-?\d+)l(.*)$/);
    if (!m) return Number.NaN;
    let x = Number(m[1]);
    let y = Number(m[2]);
    const pts: [number, number][] = [[x, y]];
    const nums = (m[3].match(/-?\d+/g) ?? []).map(Number);
    for (let i = 0; i + 1 < nums.length; i += 2) { x += nums[i]; y += nums[i + 1]; pts.push([x, y]); }
    let s = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) s += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]);
    total += s / 2;
  }
  return Math.abs(total) * shape.u * shape.u;
}

for (const entry of sizeUpEntries) {
  const shape = shapes[entry.iso3];
  check(!!shape && existsSync(path.join(publicDir, `${entry.iso3}.json`)), `${entry.iso3}: outline in both outputs`);
  if (!shape) continue;
  const served: SizeUpShape = JSON.parse(readFileSync(path.join(publicDir, `${entry.iso3}.json`), "utf8"));
  check(served.d === shape.d && served.u === shape.u, `${entry.iso3}: public file equals the server copy`);
  check(entry.area === Math.round(stats[entry.iso3]?.["area-km2"] ?? -1), `${entry.iso3}: area is stats.json area-km2`);
  check(entry.area >= 10_000, `${entry.iso3}: at least 10,000 km²`);
  check(/^[Mlz\d\s-]+$/.test(shape.d) && shape.u > 0, `${entry.iso3}: plain relative path`);
  check(near(entry.w, shape.w * shape.u, shape.u + 1) && near(entry.h, shape.h * shape.u, shape.u + 1), `${entry.iso3}: index box matches the outline box`);
  const drawn = outlineArea(shape);
  // Holes and quantisation: the drawn outline covers its official area within 4 %.
  check(Math.abs(drawn / entry.area - 1) <= 0.04, `${entry.iso3}: outline covers its official area (${(drawn / entry.area * 100).toFixed(1)} %)`);
}
check(REFERENCE_ISO3.every((iso3) => sizeUpEntries.some((e) => e.iso3 === iso3) && sovereign.has(iso3)), "every reference is playable and in the pool");

// --- boards ------------------------------------------------------------------
const pool = sizeUpPool();
check(pool.every((c) => sovereign.has(c.iso3)), "the pool is inside the current game pool");
const seen = new Map<string, number>();
const SEEDS = 4000;
for (let seed = 1; seed <= SEEDS; seed += 1) {
  const a = createSizeUp(mulberry32(seed));
  const b = createSizeUp(mulberry32(seed));
  check(JSON.stringify(a) === JSON.stringify(b), `seed ${seed}: deterministic`);
  check(a.rounds.length === ROUNDS, `seed ${seed}: five rounds`);
  const isos = a.rounds.flatMap((r) => [r.reference.iso3, r.target.iso3]);
  check(new Set(isos).size === isos.length, `seed ${seed}: no country twice`);
  for (const r of a.rounds) {
    seen.set(r.target.iso3, (seen.get(r.target.iso3) ?? 0) + 1);
    const ratio = r.target.area / r.reference.area;
    check(REFERENCE_ISO3.includes(r.reference.iso3), `seed ${seed}: reference from the list`);
    check(ratio <= MAX_RATIO && ratio >= 1 / MAX_RATIO && (ratio >= MIN_RATIO || ratio <= 1 / MIN_RATIO), `seed ${seed}: ratio ${ratio.toFixed(2)} in range`);
    const truth = truthStep(r);
    check(Math.abs(truth) < SLIDER_STEPS, `seed ${seed}: the truth is inside the slider`);
    check(Number.isInteger(r.start) && Math.abs(r.start) <= SLIDER_STEPS && Math.abs(r.start - truth) >= MIN_START_GAP, `seed ${seed}: the start is at least one doubling off`);
    check(pointsFor(areaForStep(r.reference.area, Math.round(truth)), r.target.area) === 100, `seed ${seed}: the best step scores 100`);
    // The stage: the reference and the target at the slider's top both fit; the layout ignores the target's true area.
    const layout = stageLayout(r.reference, proportions(r.target));
    const top = Math.sqrt(areaForStep(r.reference.area, SLIDER_STEPS) / r.target.area);
    const tw = r.target.w * top * layout.scale;
    const th = r.target.h * top * layout.scale;
    const rw = r.reference.w * layout.scale;
    check(layout.refX - rw / 2 >= -0.01 && layout.targetX + tw / 2 <= STAGE_W + 0.01 && layout.refX + rw / 2 <= layout.targetX - tw / 2 + 0.01, `seed ${seed}: both outlines fit side by side`);
    check(th <= STAGE_H && r.reference.h * layout.scale <= STAGE_H, `seed ${seed}: both outlines fit the stage height`);
    const doubled = { ...r.target, area: r.target.area * 2, w: r.target.w * Math.SQRT2, h: r.target.h * Math.SQRT2 };
    const other = stageLayout(r.reference, proportions(doubled));
    check(near(other.scale, layout.scale, 1e-9) && near(other.targetX, layout.targetX, 1e-9), `seed ${seed}: the layout does not depend on the target's size`);
    check(!/[—!]/.test(factLine(r)) && !/[—!]/.test(guessLine(r.reference, r.start)), `seed ${seed}: copy without em dash or exclamation mark`);
  }
}
const targets = [...seen.keys()];
check(targets.length === pool.length, `every pool country is dealt as a target (${targets.length} of ${pool.length})`);
const counts = [...seen.values()].sort((x, y) => x - y);
console.log(`check-size-up: ${pool.length} countries; over ${SEEDS} boards each target appears ${counts[0]} to ${counts[counts.length - 1]} times`);

const excluded = createSizeUp(mulberry32(7), { exclude: ["DEU", "FRA", "BRA"] });
check(excluded.rounds.every((r) => !["DEU", "FRA", "BRA"].includes(r.reference.iso3) && !["DEU", "FRA", "BRA"].includes(r.target.iso3)), "the exclude list keeps countries off the board");

// --- play, codec, payload, view ----------------------------------------------
function play(seed: number, offset: (round: number) => number): { state: SizeUpState; log: SizeUpAction[] } {
  let state = gameModule.create(seed, "practice", "2026-12-22");
  const log: SizeUpAction[] = [];
  while (!gameModule.done(state)) {
    const r = state.rounds[state.current];
    const a = state.phase === "sizing" ? { t: "lock" as const, s: Math.max(-SLIDER_STEPS, Math.min(SLIDER_STEPS, Math.round(truthStep(r)) + offset(state.current))) } : { t: "next" as const };
    log.push(a);
    state = gameModule.reduce(state, a);
  }
  return { state, log };
}
const perfect = play(11, () => 0);
check(perfect.state.total === 600, `perfect play scores 600 (got ${perfect.state.total})`);
const twice = play(12, () => 40);
// One step of rounding the truth moves the area by under 1 %, so "twice" lands on 69 to 71.
const unclamped = (s: SizeUpState, off: number) => s.rounds.filter((r) => Math.abs(Math.round(truthStep(r)) + off) <= SLIDER_STEPS);
check(unclamped(twice.state, 40).every((r) => r.points !== null && r.points >= 69 && r.points <= 71), `twice the area scores about 70 a round (got ${twice.state.total})`);
const half = play(13, () => -40);
check(unclamped(half.state, -40).every((r) => r.points !== null && r.points >= 69 && r.points <= 71), "half the area scores about 70 a round");
const enc = codec.enc(twice.log);
check(enc.length === 27 && JSON.stringify(codec.dec(enc)) === JSON.stringify(twice.log), `codec round trip (${enc})`);
let refused = 0;
for (const bad of ["x1", "z1l999", "z1q", "z1l20", `z1${"n".repeat(60)}`]) { try { codec.dec(bad); } catch { refused += 1; } }
check(refused === 5, "codec refuses malformed logs");
const payload = gameModule.payload(twice.state, { mode: "practice", dateKey: "2026-12-22", startedAt: "2026-12-22T10:00:00.000Z" });
check(sizeUpShapeError(payload.scoreRaw, payload.scoreMax, payload.resultJson) === null, "the payload passes the shape check");
check(sizeUpShapeError(payload.scoreRaw + 1, payload.scoreMax, payload.resultJson) === "score_mismatch", "a tampered score is refused");
check(sizeUpShapeError(payload.scoreRaw, payload.scoreMax, { ...payload.resultJson, points: [101, 0, 0, 0, 0] }) === "invalid_result", "points over 100 are refused");
const fresh = gameModule.create(5, "practice", "");
const view = sizeUpView(fresh);
check(view.length === 1 && view[0].target.area === null && view[0].target.w === null, "the daily view withholds the target's size before the lock");
const locked = lock(fresh, 0);
check(sizeUpView(locked)[0].target.area === locked.rounds[0].target.area, "the daily view shows the size after the lock");
check(lock(locked, 0) === locked && next(fresh) === fresh && lock(fresh, 101) === fresh && lock(fresh, 1.5) === fresh, "out-of-turn and out-of-range actions change nothing");

// --- no d3 in app code ---------------------------------------------------------
function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name)) : /\.(ts|tsx)$/.test(d.name) ? [path.join(dir, d.name)] : []));
}
const d3Users = walk(path.join(root, "src")).filter((file) => /from ["']d3-|from ["']topojson/.test(readFileSync(file, "utf8")));
check(d3Users.length === 0, `no d3 or topojson import in src (${d3Users.join(", ")})`);

console.log(`check-size-up: ${checks} assertions, ${failures} failure(s)`);
if (failures) process.exit(1);
console.log("check-size-up: clean");
