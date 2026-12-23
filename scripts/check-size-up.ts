/**
 * Size Up: rules, scoring curve, the dealer over thousands of seeds, outline data, the stage
 * layout, the sanitized view, lazy play, sizes on the wire, codec and payload. Offline, no
 * database.
 *
 *   node --import tsx scripts/check-size-up.ts
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { mulberry32 } from "../src/lib/seeded-random";
import { sovereignIso3 } from "../src/lib/data/public";
import { sizeUpEntries, sizeUpShape, type SizeUpShape } from "../src/lib/data/size-up";
import { REFERENCE_ISO3, createSizeUp, sizeUpPool } from "../src/lib/game-logic/size-up/engine";
import {
  MAX_RATIO,
  MAX_SCORE,
  MIN_RATIO,
  OUTLINE_UNITS,
  ROUNDS,
  ROUND_WEIGHTS,
  SLIDER_STEPS,
  STAGE_ENVELOPE_STEP,
  STAGE_H,
  STAGE_W,
  START_STEP,
  areaForStep,
  calledName,
  factLine,
  guessLine,
  guessRelation,
  heldName,
  lock,
  next,
  pointsFor,
  sizeUpShapeError,
  stageLayout,
  truthStep,
  unitKm,
  type SizeUpCountry,
  type SizeUpRound,
  type SizeUpState,
} from "../src/lib/game-logic/size-up/rules";
import { sizeUpView } from "../src/lib/game-logic/size-up/view";
import { gameModule } from "../src/games/size-up/module";
import { codec, type SizeUpAction } from "../src/games/size-up/codec";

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
const keysOf = (value: object): string => Object.keys(value).sort().join();
const bytes = (value: unknown): number => Buffer.byteLength(JSON.stringify(value), "utf8");
const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.ceil((sorted.length - 1) / 2)]) / 2;
};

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
check(START_STEP === 0 && areaForStep(A, START_STEP) === A, "every round opens at equal area");

// --- outline data ------------------------------------------------------------
const shapes: Record<string, SizeUpShape> = JSON.parse(readFileSync(path.join(root, "src/data/size-up-shapes.json"), "utf8"));
const stats: Record<string, Record<string, number | null>> = JSON.parse(readFileSync(path.join(root, "src/data/stats.json"), "utf8"));
// No outline is a file a browser can fetch: with its unit beside it, a public file would be the answer to every board.
check(!existsSync(path.join(root, "public/size-up")), "the directory public/size-up does not exist");
check(Object.keys(shapes).length === sizeUpEntries.length, `one outline per index entry (${sizeUpEntries.length})`);
const sovereign = new Set(sovereignIso3);

/** The rings of an outline as points in its own units. */
function ringsOf(shape: SizeUpShape): [number, number][][] | null {
  const rings: [number, number][][] = [];
  for (const ring of shape.d.split("z").filter(Boolean)) {
    const m = ring.match(/^M(-?\d+) (-?\d+)l(.*)$/);
    if (!m) return null;
    let x = Number(m[1]);
    let y = Number(m[2]);
    const pts: [number, number][] = [[x, y]];
    const nums = (m[3].match(/-?\d+/g) ?? []).map(Number);
    for (let i = 0; i + 1 < nums.length; i += 2) { x += nums[i]; y += nums[i + 1]; pts.push([x, y]); }
    rings.push(pts);
  }
  return rings;
}

/** Area of an outline from its path, in square units, by the shoelace formula over every ring. */
function outlineUnits(shape: SizeUpShape): number {
  const rings = ringsOf(shape);
  if (!rings) return Number.NaN;
  let total = 0;
  for (const pts of rings) {
    let s = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) s += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]);
    total += s / 2;
  }
  return Math.abs(total);
}

const unitAreas: number[] = [];
const vertexCounts: number[] = [];
for (const entry of sizeUpEntries) {
  const shape = shapes[entry.iso3];
  check(!!shape, `${entry.iso3}: the index entry has an outline`);
  if (!shape) continue;
  check(entry.area === Math.round(stats[entry.iso3]?.["area-km2"] ?? -1), `${entry.iso3}: area is stats.json area-km2`);
  check(entry.area >= 10_000, `${entry.iso3}: at least 10,000 km²`);
  check(/^[Mlz\d\s-]+$/.test(shape.d) && shape.u > 0, `${entry.iso3}: plain relative path`);
  check(near(entry.w, shape.w * shape.u, shape.u + 1) && near(entry.h, shape.h * shape.u, shape.u + 1), `${entry.iso3}: index box matches the outline box`);
  const units = outlineUnits(shape);
  const drawn = units * shape.u * shape.u;
  // Holes and quantisation: the drawn outline covers its official area within 4 %.
  check(Math.abs(drawn / entry.area - 1) <= 0.04, `${entry.iso3}: outline covers its official area (${(drawn / entry.area * 100).toFixed(1)} %)`);
  // The guarantee the view rests on: every outline covers the same number of square units, so a path says a shape and no size.
  check(Math.abs(units / OUTLINE_UNITS ** 2 - 1) <= 0.01, `${entry.iso3}: outline covers ${OUTLINE_UNITS} squared units within 1 % (${units})`);
  // What the board multiplies a unit by is the builder's own unit, to the four decimals the file keeps.
  check(near(unitKm(entry.area), shape.u, 0.00005 + 1e-9), `${entry.iso3}: unitKm of the area is the unit of the outline (${unitKm(entry.area)} against ${shape.u})`);
  const loaded = sizeUpShape(entry.iso3);
  check(!!loaded && loaded.d === shape.d && loaded.w === shape.w && loaded.h === shape.h && loaded.u === shape.u, `${entry.iso3}: the loader hands out the outline of the shapes file`);
  unitAreas.push(units);
  vertexCounts.push((ringsOf(shape) ?? []).reduce((n, ring) => n + ring.length, 0));
}
check(REFERENCE_ISO3.every((iso3) => sizeUpEntries.some((e) => e.iso3 === iso3) && sovereign.has(iso3)), "every reference is playable and in the pool");
// Coarse outlines do not read as their countries: none may fall under 8 points (the 1:50m atlas had 37 under 40, the fewest 9).
check(Math.min(...vertexCounts) >= 8, `no outline has fewer than 8 points (the fewest has ${Math.min(...vertexCounts)})`);

// --- boards ------------------------------------------------------------------
const pool = sizeUpPool();
check(pool.every((c) => sovereign.has(c.iso3)), "the pool is inside the current game pool");
check(pool.every((c) => c.called === calledName(c.iso3, c.name) && keysOf(c) === "area,called,iso2,iso3,name,outline,slug" && keysOf(c.outline) === "d,h,w"), "a dealt country is its codes, names, area and outline, and nothing else");
// The stated size in words: a relation, and the country it is measured by. The board prints the two as a block each.
check(guessRelation(0) === "about the size of" && guessRelation(2) === "about the size of" && guessRelation(-2) === "about the size of" && guessRelation(3) === "about 1.1 times" && guessRelation(-3) === "about 95% of"
  && guessRelation(40) === "about 2 times" && guessRelation(-40) === "about 50% of" && guessRelation(SLIDER_STEPS) === "about 5.7 times" && guessRelation(-SLIDER_STEPS) === "about 18% of",
  "the relation a slider step states reads as the size of, a number of times or a share");
for (let step = -SLIDER_STEPS; step <= SLIDER_STEPS; step += 1) {
  check(guessLine("Germany", step) === `${guessRelation(step)} Germany` && /^about (the size of|\d+(\.\d)? times|\d+% of)$/.test(guessRelation(step)), `step ${step}: the stated size is its relation and the country (${guessLine("Germany", step)})`);
}
// An article stays with the word after it wherever a sentence is printed: every article of a name, and nothing else of it.
check(heldName("the Republic of the Congo") === "the\u00a0Republic of the\u00a0Congo" && heldName("The United Kingdom") === "The\u00a0United Kingdom" && heldName("Netherlands") === "Netherlands" && heldName("Lesotho") === "Lesotho",
  "a held name has a no-break space after each article and is otherwise the name");
check(pool.every((c) => heldName(c.called).replace(/\u00a0/g, " ") === c.called && !/\bthe /i.test(heldName(c.called))), "every name of the pool keeps its letters when its articles are held");

/** Where a box of `w` x `h` units drawn at `area` km² lies on the stage. */
function boxAt(layout: ReturnType<typeof stageLayout>, x: number, outline: { w: number; h: number }, area: number): { left: number; right: number; top: number } {
  const k = layout.scale * unitKm(area);
  return { left: x - (outline.w * k) / 2, right: x + (outline.w * k) / 2, top: layout.ground - outline.h * k };
}
const EPS = 0.01;
/** Both boxes inside the stage, the reference left of the target. */
function fits(layout: ReturnType<typeof stageLayout>, r: SizeUpRound, targetAreas: readonly number[]): boolean {
  const ref = boxAt(layout, layout.refX, r.reference.outline, r.reference.area);
  if (ref.left < -EPS || ref.top < -EPS || layout.ground > STAGE_H) return false;
  return targetAreas.every((area) => {
    const target = boxAt(layout, layout.targetX, r.target.outline, area);
    return target.right <= STAGE_W + EPS && target.top >= -EPS && ref.right <= target.left + EPS;
  });
}

const seen = new Map<string, number>();
const SEEDS = 4000;
let nearestTruth = Infinity;
let farthestTruth = 0;
let stageLayouts = 0;
for (let seed = 1; seed <= SEEDS; seed += 1) {
  const a = createSizeUp(mulberry32(seed));
  const b = createSizeUp(mulberry32(seed));
  check(JSON.stringify(a) === JSON.stringify(b), `seed ${seed}: deterministic`);
  check(a.rounds.length === ROUNDS && a.current === 0 && a.phase === "sizing" && a.total === 0, `seed ${seed}: five rounds, none played`);
  const isos = a.rounds.flatMap((r) => [r.reference.iso3, r.target.iso3]);
  check(new Set(isos).size === isos.length, `seed ${seed}: no country twice`);
  for (const r of a.rounds) {
    seen.set(r.target.iso3, (seen.get(r.target.iso3) ?? 0) + 1);
    const ratio = r.target.area / r.reference.area;
    check(REFERENCE_ISO3.includes(r.reference.iso3), `seed ${seed}: reference from the list`);
    check(ratio <= MAX_RATIO && ratio >= 1 / MAX_RATIO && (ratio >= MIN_RATIO || ratio <= 1 / MIN_RATIO), `seed ${seed}: ratio ${ratio.toFixed(2)} in range`);
    const truth = truthStep(r.reference.area, r.target.area);
    nearestTruth = Math.min(nearestTruth, Math.abs(truth - START_STEP));
    farthestTruth = Math.max(farthestTruth, Math.abs(truth));
    // The opening is never the answer and the slider's ends say nothing: the truth keeps 12 steps from the opening and 20 from either end.
    check(Math.abs(truth - START_STEP) >= 12 && Math.abs(truth) <= 80 + 1e-9, `seed ${seed}: the truth is at least 12 steps from the opening and at most 80 (${truth.toFixed(1)})`);
    check(keysOf(r) === "guess,points,reference,target" && r.guess === null && r.points === null, `seed ${seed}: a dealt round holds its two countries and no opening position`);
    check(pointsFor(areaForStep(r.reference.area, Math.round(truth)), r.target.area) === 100, `seed ${seed}: the best step scores 100`);
    for (const country of [r.reference, r.target]) {
      const shape = shapes[country.iso3];
      check(!!shape && country.outline.d === shape.d && country.outline.w === shape.w && country.outline.h === shape.h, `seed ${seed}: ${country.iso3} carries the outline of the shapes file`);
    }

    // The stage while sizing: at every slider position both outlines fit, side by side.
    const envelope = stageLayout(r.reference.area, r.reference.outline, r.target.outline, START_STEP);
    let sizing = true;
    let constant = true;
    let pullsBack = true;
    let before = envelope.scale;
    for (let step = -SLIDER_STEPS; step <= SLIDER_STEPS; step += 1) {
      const layout = stageLayout(r.reference.area, r.reference.outline, r.target.outline, step);
      stageLayouts += 1;
      if (!fits(layout, r, [areaForStep(r.reference.area, step)])) sizing = false;
      if (step <= STAGE_ENVELOPE_STEP) {
        if (layout.scale !== envelope.scale || layout.refX !== envelope.refX || layout.targetX !== envelope.targetX || layout.refShare !== envelope.refShare) constant = false;
      } else {
        if (!(layout.scale < before)) pullsBack = false;
        before = layout.scale;
      }
    }
    check(sizing, `seed ${seed}: at every step from -100 to 100 both outlines lie inside the stage, side by side`);
    check(constant, `seed ${seed}: up to step ${STAGE_ENVELOPE_STEP} the stage keeps one scale and one place for both outlines`);
    check(pullsBack, `seed ${seed}: beyond step ${STAGE_ENVELOPE_STEP} the view pulls back with every step`);
    // The stage in a reveal: whatever the guess and the truth, both fit. The dealt truth, and the two extremes the pairing rule allows.
    let reveal = true;
    for (const trueArea of [r.target.area, r.reference.area * MAX_RATIO, r.reference.area / MAX_RATIO]) {
      for (const guess of [-100, -37, 0, 50, 63, 100]) {
        const layout = stageLayout(r.reference.area, r.reference.outline, r.target.outline, Math.max(guess, truthStep(r.reference.area, trueArea)));
        if (!fits(layout, r, [areaForStep(r.reference.area, guess), trueArea])) reveal = false;
      }
    }
    check(reveal, `seed ${seed}: the reveal layout holds the guess and the truth`);
    check(!/[—!]/.test(factLine(r.reference, r.target)) && !/[—!]/.test(guessLine(r.reference.called, START_STEP)), `seed ${seed}: copy without em dash or exclamation mark`);
    // A unit stays with its number and an article with its noun: no line of the fact starts with "km²" or "times" or ends with "the".
    check(!/\d (million|km²|times)|million km²|\bthe /i.test(factLine(r.reference, r.target)), `seed ${seed}: the fact holds its numbers to their units and its articles to their nouns (${factLine(r.reference, r.target)})`);
  }
}
const targets = [...seen.keys()];
check(targets.length === pool.length, `every pool country is dealt as a target (${targets.length} of ${pool.length})`);
const counts = [...seen.values()].sort((x, y) => x - y);
console.log(`check-size-up: ${pool.length} countries; over ${SEEDS} boards each target appears ${counts[0]} to ${counts[counts.length - 1]} times; the truth lies ${nearestTruth.toFixed(1)} to ${farthestTruth.toFixed(1)} steps from equal area; ${stageLayouts} stage layouts`);

const excluded = createSizeUp(mulberry32(7), { exclude: ["DEU", "FRA", "BRA"] });
check(excluded.rounds.every((r) => !["DEU", "FRA", "BRA"].includes(r.reference.iso3) && !["DEU", "FRA", "BRA"].includes(r.target.iso3)), "the exclude list keeps countries off the board");

// --- the view ----------------------------------------------------------------
// Section 11.4 of the design, field by field: before the lock nothing of the target's size, after it the truth.
const digits = (text: string, value: string): boolean => new RegExp(`(?<![\\d.])${value.replace(".", "\\.")}(?![\\d.])`).test(text);
/** The same board with another size for the round on the table. */
const twinOf = (state: SizeUpState): SizeUpState => ({ ...state, rounds: state.rounds.map((r, i) => (i === state.current ? { ...r, target: { ...r.target, area: Math.round(r.target.area * 1.7) } } : r)) });
for (let seed = 1; seed <= 400; seed += 1) {
  let state = gameModule.create(seed, "daily", "2026-12-22");
  for (let round = 0; round < ROUNDS; round += 1) {
    const what = `view, seed ${seed} round ${round + 1}`;
    const dealt = state.rounds[round];
    const open = sizeUpView(state);
    const shown = open.round;
    if (!shown) { check(false, `${what}: an open view has a round`); break; }
    check(keysOf(open) === "history,phase,round,total" && open.phase === "sizing" && open.history.length === round, `${what}: the open view is its phase, total, round and locked rounds`);
    check(keysOf(shown) === "doubled,guess,index,points,reference,target,total,truth" && shown.index === round && shown.total === ROUNDS && shown.doubled === (round === ROUNDS - 1), `${what}: the round is its place, its two countries and three fields for the lock`);
    check(shown.truth === null && shown.guess === null && shown.points === null, `${what}: truth, guess and points are null before the lock`);
    check(keysOf(shown.target) === "called,iso2,name,outline" && keysOf(shown.target.outline) === "d,h,w", `${what}: the target is its names, its flag code and its outline`);
    check(keysOf(shown.reference) === "area,called,iso2,name,outline" && keysOf(shown.reference.outline) === "d,h,w" && shown.reference.area === dealt.reference.area, `${what}: the reference adds its area`);
    const sent = JSON.stringify(open);
    const ratio = dealt.target.area / dealt.reference.area;
    check(!digits(sent, String(dealt.target.area)), `${what}: the open view does not hold the target's area`);
    // The rows of earlier rounds hold their own facts ("2.3 times"), so the short spelling of a ratio is looked for in the round on the
    // table only: its areas, boxes and path steps are whole numbers, so it holds no decimal point at all and a ratio has nowhere to hide.
    check(![ratio, 1 / ratio].some((value) => digits(sent, value.toPrecision(4))) && !/\d\.\d/.test(JSON.stringify(shown)), `${what}: nor the ratio of the two areas to four significant digits, and the round on the table holds no number that is not whole`);
    check(!sent.includes(dealt.target.iso3) && !sent.includes(dealt.reference.iso3) && !sent.includes(`"${dealt.target.slug}"`) && !sent.includes('"u"') && !sent.includes('"start"'), `${what}: nor a country code, the target's page, a unit or an opening position`);
    // Two boards that differ only in the size to find send the same open view, and so draw the same stage at every slider position.
    const twin = twinOf(state);
    check(twin.rounds[round].target.area !== dealt.target.area && JSON.stringify(sizeUpView(twin)) === sent, `${what}: the open view is the same whatever the target's area`);
    const locked = lock(state, START_STEP + round * 9 - 20);
    const reveal = sizeUpView(locked);
    const told = reveal.round;
    check(reveal.phase === "reveal" && !!told && told.guess === START_STEP + round * 9 - 20 && told.points === locked.rounds[round].points, `${what}: the reveal holds the locked step and the points of the rules`);
    check(!!told?.truth && keysOf(told.truth) === "area,fact,slug" && told.truth.area === dealt.target.area && told.truth.slug === dealt.target.slug && told.truth.fact === factLine(dealt.reference, dealt.target), `${what}: and the truth: area, page and fact`);
    const row = reveal.history[round];
    check(reveal.history.length === round + 1 && !!row && keysOf(row) === "fact,guess,points,reference,target,weight" && keysOf(row.reference) === "area,called,iso2,name" && keysOf(row.target) === "area,called,iso2,name,slug" && row.weight === ROUND_WEIGHTS[round] && row.points === told?.points, `${what}: the locked round is a history row with both areas`);
    check(JSON.stringify(sizeUpView(twinOf(locked))) !== JSON.stringify(reveal), `${what}: the reveal does depend on the target's area, so the comparison above has teeth`);
    state = next(locked);
  }
  const done = sizeUpView(state);
  check(done.phase === "results" && done.round === null && done.history.length === ROUNDS && done.total === state.total && done.total === done.history.reduce((sum, row) => sum + row.points * row.weight, 0), `view, seed ${seed}: a finished board is its five rows and their weighted sum`);
}

// --- lazy play ----------------------------------------------------------------
// An untouched lock scores what equal area is worth: the opening must not be a good day by itself.
// Measured on these 3,000 boards: median 388 of 600, at or above the Daily target on 24.5 % of them.
const PAR = 420;
const lazy: number[] = [];
for (let seed = 1; seed <= 3000; seed += 1) {
  let state = createSizeUp(mulberry32(seed));
  while (state.phase !== "results") state = state.phase === "sizing" ? lock(state, START_STEP) : next(state);
  lazy.push(state.total);
}
const lazyShare = lazy.filter((total) => total >= PAR).length / lazy.length;
check(median(lazy) < PAR, `locking every round untouched has a median under the Daily target (${median(lazy)} of ${PAR})`);
check(lazyShare < 0.3, `and reaches it on fewer than 30 % of boards (${(lazyShare * 100).toFixed(1)} %)`);
check(Math.min(...lazy) >= 5 * 40 && Math.max(...lazy) <= 540, `an untouched board scores between 200 and 540 (${Math.min(...lazy)} to ${Math.max(...lazy)})`);

// --- sizes on the wire and in the snapshot ---------------------------------------
// Every dealable pair, heaviest first: a board's worst cases are computed, not sampled.
const references = pool.filter((c) => REFERENCE_ISO3.includes(c.iso3));
const dealable = (r: SizeUpCountry, t: SizeUpCountry): boolean => {
  const ratio = t.area / r.area;
  return r.iso3 !== t.iso3 && ratio <= MAX_RATIO && ratio >= 1 / MAX_RATIO && (ratio >= MIN_RATIO || ratio <= 1 / MIN_RATIO);
};
const pairs = references.flatMap((r) => pool.filter((t) => dealable(r, t)).map((t) => ({ r, t, weight: r.outline.d.length + t.outline.d.length }))).sort((x, y) => y.weight - x.weight);
const boardOf = (chosen: readonly { r: SizeUpCountry; t: SizeUpCountry }[]): SizeUpState => ({ rounds: chosen.map((p) => ({ reference: p.r, target: p.t, guess: null, points: null })), current: 0, phase: "sizing", total: 0 });
/** The heaviest set of `n` dealable pairs that share no country, by branch and bound over the sorted list. */
function heaviest(n: number): typeof pairs {
  let best: { weight: number; chosen: typeof pairs } = { weight: 0, chosen: [] };
  const walk = (from: number, used: Set<string>, chosen: typeof pairs, weight: number): void => {
    if (chosen.length === n) { if (weight > best.weight) best = { weight, chosen: [...chosen] }; return; }
    for (let i = from; i < pairs.length; i += 1) {
      const p = pairs[i];
      // Nothing from here on can beat the best: every later pair is lighter.
      if (weight + p.weight * (n - chosen.length) <= best.weight) return;
      if (used.has(p.r.iso3) || used.has(p.t.iso3)) continue;
      used.add(p.r.iso3); used.add(p.t.iso3); chosen.push(p);
      walk(i + 1, used, chosen, weight + p.weight);
      chosen.pop(); used.delete(p.r.iso3); used.delete(p.t.iso3);
    }
  };
  walk(0, new Set(), [], 0);
  return best.chosen;
}
const worstOpen = bytes(sizeUpView(boardOf(heaviest(1))));
// The heaviest reply is a reveal with its nextView: rounds four and five are the two heaviest pairs, three light rounds give the history.
const two = heaviest(2);
const taken = new Set(two.flatMap((p) => [p.r.iso3, p.t.iso3]));
const filler: typeof pairs = [];
for (const p of pairs) {
  if (filler.length === 3) break;
  if (taken.has(p.r.iso3) || taken.has(p.t.iso3)) continue;
  taken.add(p.r.iso3); taken.add(p.t.iso3); filler.push(p);
}
let heavy = boardOf([...filler, ...two]);
for (let i = 0; i < 3; i += 1) heavy = next(lock(heavy, START_STEP));
heavy = lock(heavy, START_STEP);
const worstReveal = bytes({ ...sizeUpView(heavy), nextView: sizeUpView(next(heavy)) });
const worstBoard = boardOf(heaviest(5));
const worstSolution = bytes(worstBoard);
const worstSnapshot = worstSolution + bytes(sizeUpView(worstBoard));
check(pairs.length >= 500 && two.length === 2 && filler.length === 3 && worstBoard.rounds.length === ROUNDS, `the dealer has pairs to choose from (${pairs.length})`);
// Budgets with a little room over the 1:10m outlines (7,287 B, 16,494 B, 29,710 B and 36,997 B): a rebuild that makes boards heavier shows up here.
check(worstOpen <= 8 * 1024, `the heaviest open round is at most 8 KB on the wire (${worstOpen} B)`);
check(worstReveal <= 18 * 1024, `the heaviest reveal with its next round is at most 18 KB (${worstReveal} B)`);
check(worstSolution <= 32 * 1024 && worstSnapshot <= 40 * 1024, `the heaviest dealt board is at most 32 KB, and 40 KB with its first view beside it in the snapshot (${worstSolution} B, ${worstSnapshot} B)`);

// --- play, codec, payload -------------------------------------------------------
function play(seed: number, offset: (round: number) => number): { state: SizeUpState; log: SizeUpAction[] } {
  let state = gameModule.create(seed, "practice", "2026-12-22");
  const log: SizeUpAction[] = [];
  while (!gameModule.done(state)) {
    const r = state.rounds[state.current];
    const a = state.phase === "sizing" ? { t: "lock" as const, s: Math.max(-SLIDER_STEPS, Math.min(SLIDER_STEPS, Math.round(truthStep(r.reference.area, r.target.area)) + offset(state.current))) } : { t: "next" as const };
    log.push(a);
    state = gameModule.reduce(state, a);
  }
  return { state, log };
}
const perfect = play(11, () => 0);
check(perfect.state.total === 600, `perfect play scores 600 (got ${perfect.state.total})`);
const twice = play(12, () => 40);
// One step of rounding the truth moves the area by under 1 %, so "twice" lands on 69 to 71.
const unclamped = (s: SizeUpState, off: number) => s.rounds.filter((r) => Math.abs(Math.round(truthStep(r.reference.area, r.target.area)) + off) <= SLIDER_STEPS);
check(unclamped(twice.state, 40).every((r) => r.points !== null && r.points >= 69 && r.points <= 71), `twice the area scores about 70 a round (got ${twice.state.total})`);
const half = play(13, () => -40);
check(unclamped(half.state, -40).every((r) => r.points !== null && r.points >= 69 && r.points <= 71), "half the area scores about 70 a round");
const enc = codec.enc(twice.log);
check(enc.length === 27 && JSON.stringify(codec.dec(enc)) === JSON.stringify(twice.log), `codec round trip (${enc})`);
let refused = 0;
for (const bad of ["x1", "z1l999", "z1q", "z1l20", `z1${"n".repeat(60)}`]) { try { codec.dec(bad); } catch { refused += 1; } }
check(refused === 5, "codec refuses malformed logs");
// The codec is the session layer's validator: what cannot be written is not a move. The first three were written before the guard
// (an unknown tag was skipped, `true` became step 1, a fraction a text the decoder then refused).
const junk: unknown[] = [{ t: "skip" }, { t: "lock", s: true }, { t: "lock", s: 1.5 }, { t: "lock", s: 101 }, { t: "lock", s: -101 }, { t: "lock", s: "40" }, { t: "lock", s: Number.NaN }, { t: "lock" }, null, undefined, "lock", 40, [{ t: "next" }], {}];
let unwritten = 0;
for (const action of junk) { try { codec.enc([action as SizeUpAction]); } catch { unwritten += 1; } }
check(unwritten === junk.length, `the encoder refuses everything that is not a next or a lock of a whole step in range (${unwritten} of ${junk.length})`);
check(codec.enc([{ t: "lock", s: -100 }, { t: "next" }, { t: "lock", s: 100 }]) === "z1l000nl200" && codec.dec("").length === 0, "the slider's ends are written, and an empty log is no move");
const extra: unknown = { t: "lock", s: 12, points: 100, area: 1 };
check(JSON.stringify(codec.dec(codec.enc([extra as SizeUpAction]))) === JSON.stringify([{ t: "lock", s: 12 }]), "keys a token has no place for are not stored");
const payload = gameModule.payload(twice.state, { mode: "practice", dateKey: "2026-12-22", startedAt: "2026-12-22T10:00:00.000Z" });
check(sizeUpShapeError(payload.scoreRaw, payload.scoreMax, payload.resultJson) === null, "the payload passes the shape check");
check(sizeUpShapeError(payload.scoreRaw + 1, payload.scoreMax, payload.resultJson) === "score_mismatch", "a tampered score is refused");
check(sizeUpShapeError(payload.scoreRaw, payload.scoreMax, { ...payload.resultJson, points: [101, 0, 0, 0, 0] }) === "invalid_result", "points over 100 are refused");
check(keysOf(payload.resultJson) === "areas,guesses,points,referenceAreas,references,targets,total,v,weights"
  && JSON.stringify(payload.resultJson.referenceAreas) === JSON.stringify(twice.state.rounds.map((r) => r.reference.area))
  && JSON.stringify(payload.resultJson.areas) === JSON.stringify(twice.state.rounds.map((r) => r.target.area)), "the payload carries both areas of every round, from the board that was dealt");
const version = gameModule.contentVersion;
check(typeof version === "number" && Number.isSafeInteger(version) && version >= 1, `the module's content version is a whole number a ticket accepts (${version})`);
const fresh = gameModule.create(5, "practice", "");
const locked = lock(fresh, 0);
check(lock(locked, 0) === locked && next(fresh) === fresh && lock(fresh, 101) === fresh && lock(fresh, 1.5) === fresh, "out-of-turn and out-of-range actions change nothing");
check(gameModule.reduce(fresh, { t: "lock", s: 0 }).rounds[0].points === pointsFor(fresh.rounds[0].reference.area, fresh.rounds[0].target.area), "a lock at the opening scores what equal area is worth");

// --- no d3 in app code ---------------------------------------------------------
function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name)) : /\.(ts|tsx)$/.test(d.name) ? [path.join(dir, d.name)] : []));
}
const d3Users = walk(path.join(root, "src")).filter((file) => /from ["']d3-|from ["']topojson/.test(readFileSync(file, "utf8")));
check(d3Users.length === 0, `no d3 or topojson import in src (${d3Users.join(", ")})`);

// --- the detail report -----------------------------------------------------------
// The residual the design names (section 11.4): a longer path is a more detailed coastline, and large countries tend to have
// one. It is printed, and held to the level the design accepted (0.59 on the 1:50m outlines; 0.26 on these).
function correlation(xs: readonly number[], ys: readonly number[]): number {
  const mx = xs.reduce((sum, x) => sum + x, 0) / xs.length;
  const my = ys.reduce((sum, y) => sum + y, 0) / ys.length;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < xs.length; i += 1) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  return sxy / Math.sqrt(sxx * syy);
}
const logAreas = sizeUpEntries.map((entry) => Math.log(entry.area));
const pathLengths = sizeUpEntries.map((entry) => shapes[entry.iso3]?.d.length ?? 0);
const byLength = correlation(logAreas, pathLengths);
const byPoints = correlation(logAreas, vertexCounts);
check(Math.abs(byLength) <= 0.6 && Math.abs(byPoints) <= 0.6, `the length of a path says no more about the area than the design accepted (correlation ${byLength.toFixed(2)} by characters, ${byPoints.toFixed(2)} by points)`);
console.log(`check-size-up: outlines ${Math.min(...vertexCounts)} to ${Math.max(...vertexCounts)} points, median ${median(vertexCounts)}, ${vertexCounts.filter((n) => n < 40).length} under 40; ${Math.min(...unitAreas)} to ${Math.max(...unitAreas)} square units against ${OUTLINE_UNITS ** 2}; correlation of the logarithm of the area with the path length ${byLength.toFixed(2)}, with the points ${byPoints.toFixed(2)}`);
console.log(`check-size-up: untouched boards median ${median(lazy)}, ${(lazyShare * 100).toFixed(1)} % at or above ${PAR}; heaviest open round ${worstOpen} B, reveal with its next round ${worstReveal} B, dealt board ${worstSolution} B (${worstSnapshot} B in the snapshot)`);

console.log(`check-size-up: ${checks} assertions, ${failures} failure(s)`);
if (failures) process.exit(1);
console.log("check-size-up: clean");
