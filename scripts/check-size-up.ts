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
import { REFERENCE_ISO3, createSizeUp, pairable, sizeUpPool, trueSide } from "../src/lib/game-logic/size-up/engine";
import {
  DOUBLED_MIN_SHARE,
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
  STEPS_PER_DOUBLING,
  TRUE_MIN_SIDE,
  areaForStep,
  formatArea,
  lock,
  next,
  openingShare,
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
import { NEAR_POINTS, doubledMark, guessLook, pointsTone } from "../src/games/size-up/format";
import { SIZE_WORDS, areaText, factText, gapHeadline, gapOf, gapText, guessAreaText, held, placeWords, sizeAnswer, sizeLine } from "../src/lib/game-logic/size-up/words";
import { countryName } from "../src/i18n/countries";
import { englishCountry } from "../src/i18n/english";

/** A line as it is read: its no-break spaces as plain ones. */
const plain = (text: string): string => text.replace(/\u00a0/g, " ").replace(/\u2060/g, "");
/** What a slider step says, in English and read plainly: the live line of the board. */
const guessRelation = (step: number): string => plain(sizeAnswer(step, "en"));
const formatGuess = (km2: number): string => guessAreaText(km2, "en");
const heldName = held;
/** The fact of a dealt pair as the view of one language writes it. */
const factOf = (reference: SizeUpCountry, target: SizeUpCountry, locale: "en" | "de" = "en"): string => {
  const words = (c: SizeUpCountry) => ({ ...placeWords(locale, c.iso3, countryName(locale, c.iso3, c.name)), area: c.area });
  return factText(words(reference), words(target), locale);
};
const factLine = (reference: SizeUpCountry, target: SizeUpCountry): string => factOf(reference, target, "en");
import { replay } from "../src/features/play/replay";
import { getGameCopy } from "../src/lib/seo/game-copy";

const root = process.cwd();
let checks = 0;
let failures = 0;
/** Failures by the assertion they belong to: the message without its numbers and country codes. */
const families = new Map<string, number>();
let printed = 0;
function check(ok: boolean, what: string): void {
  checks += 1;
  if (!ok) {
    failures += 1;
    // An assertion that fails on every seed must not hide the others: three lines of each, 120 in all, and a count at the end.
    const family = what.replace(/\([^)]*\)/g, "()").replace(/\b[A-Z]{3}\b/g, "XXX").replace(/-?\d+(\.\d+)?/g, "#");
    const seen = (families.get(family) ?? 0) + 1;
    families.set(family, seen);
    if (seen <= 3 && printed < 120) {
      printed += 1;
      console.error(`FAIL ${what}`);
    }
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
// What the landing page says about the pool and the score has to follow the pool and the score.
const landing = getGameCopy("size-up");
check(Boolean(landing?.faq.some((item) => item.a.includes(`That leaves ${pool.length} countries.`))), `the landing copy states the real number of countries (${pool.length})`);
check(Boolean(landing?.faq.some((item) => item.a.includes(`${MAX_SCORE} is the maximum`))), `the landing copy states the real maximum (${MAX_SCORE})`);
check(pool.every((c) => sovereign.has(c.iso3)), "the pool is inside the current game pool");
check(pool.every((c) => c.called === englishCountry(c.iso3, c.name) && keysOf(c) === "area,called,iso2,iso3,name,outline,slug" && keysOf(c.outline) === "d,h,w"), "a dealt country is its codes, names, area and outline, and nothing else");
// The stated size in words: a relation, and the country it is measured by. The board prints the two as a block each.
check(guessRelation(0) === "about the same size" && guessRelation(2) === "about the same size" && guessRelation(-2) === "about the same size" && guessRelation(3) === "about 1.1 times as big" && guessRelation(-3) === "about 95% as big"
  && guessRelation(40) === "about 2 times as big" && guessRelation(-40) === "about 50% as big" && guessRelation(100) === "about 5.7 times as big" && guessRelation(-100) === "about 18% as big",
  "the relation a slider step states reads as the same size, a number of times or a share");
check(plain(sizeAnswer(0, "de")) === "etwa gleich groß" && plain(sizeAnswer(3, "de")) === "etwa 1,1-mal so groß" && plain(sizeAnswer(-3, "de")) === "etwa 95 % so groß" && plain(sizeAnswer(100, "de")) === "etwa 5,7-mal so groß" && plain(sizeAnswer(-134, "de")) === "etwa 9,8 % so groß",
  "and in German with a comma, a hyphen before mal and a space before the percent sign");
// The slider: 401 positions, five doublings either way, 40 steps a doubling. Its ends read "about 32 times" and "about 3.1% of".
check(SLIDER_STEPS === 200 && STEPS_PER_DOUBLING === 40 && MAX_RATIO === 16 && MIN_RATIO === 1.25, `the slider has ${SLIDER_STEPS} steps either way at ${STEPS_PER_DOUBLING} a doubling, and a pair is ${MIN_RATIO} to ${MAX_RATIO} times apart`);
check(guessRelation(SLIDER_STEPS) === "about 32 times as big" && guessRelation(-SLIDER_STEPS) === "about 3.1% as big" && guessRelation(160) === "about 16 times as big" && guessRelation(-160) === "about 6.3% as big",
  `the ends of the slider and the farthest pair read as a number of times and as a share (${guessRelation(-SLIDER_STEPS)}, ${guessRelation(-160)}, ${guessRelation(160)}, ${guessRelation(SLIDER_STEPS)})`);
// A share is written with two digits that count, like a number of times: whole from ten percent, one decimal under it.
check(guessRelation(-133) === "about 10% as big" && guessRelation(-134) === "about 9.8% as big" && guessRelation(-120) === "about 13% as big" && guessRelation(133) === "about 10 times as big" && guessRelation(132) === "about 9.8 times as big",
  `a share under a tenth keeps one decimal, as a number of times under ten does (${guessRelation(-134)}, ${guessRelation(-133)}, ${guessRelation(132)}, ${guessRelation(133)})`);
/** The size a stated relation stands for, as a factor of the first country. */
const statedFactor = (relation: string): number => {
  const share = /^about (\d+(?:\.\d)?)% as big$/.exec(relation);
  const times = /^about (\d+(?:\.\d)?) times as big$/.exec(relation);
  return share ? Number(share[1]) / 100 : times ? Number(times[1]) : relation === "about the same size" ? 1 : Number.NaN;
};
let longestRun = 0, run = 0;
for (let step = -SLIDER_STEPS; step <= SLIDER_STEPS; step += 1) {
  const relation = guessRelation(step);
  check(/^about (the same size|\d+(\.\d)? times as big|\d+(\.\d)?% as big)$/.test(relation), `step ${step}: the stated size is one of three wordings (${relation})`);
  // The same step with the country, for a screen reader and the form without JavaScript, and both in German: one figure in all four.
  const figure = /\d+(\.\d)?/.exec(relation)?.[0] ?? "", named = plain(sizeLine({ called: "the Netherlands" }, step, "en"));
  const german = plain(sizeAnswer(step, "de")), germanNamed = plain(sizeLine({ called: "die Niederlande" }, step, "de"));
  check(named === (figure === "" ? "about the size of the Netherlands" : relation.endsWith("times as big") ? `about ${figure} times the Netherlands` : `about ${figure}% of the Netherlands`), `step ${step}: with its country the line reads "${named}"`);
  const comma = figure.replace(".", ",");
  check(german === (figure === "" ? "etwa gleich groß" : relation.endsWith("times as big") ? `etwa ${comma}-mal so groß` : `etwa ${comma} % so groß`) && germanNamed === (figure === "" ? "etwa so groß wie die Niederlande" : `${german} wie die Niederlande`), `step ${step}: in German the line reads "${german}" and "${germanNamed}"`);
  check(sizeAnswer(step, "en").length <= 26 && sizeAnswer(step, "de").length <= 26, `step ${step}: the live line stays short enough for its place between the two buttons`);
  // The words follow the slider: never a smaller size for a larger step, and within a twentieth of the size the step stands for.
  const factor = statedFactor(relation), exact = 2 ** (step / STEPS_PER_DOUBLING);
  check(Math.abs(factor / exact - 1) <= 0.055 && (step === -SLIDER_STEPS || factor >= statedFactor(guessRelation(step - 1))), `step ${step}: "${relation}" stands for the size of the step (${exact.toFixed(4)}) and is no smaller than the step before`);
  run = step > -SLIDER_STEPS && relation === guessRelation(step - 1) ? run + 1 : 1;
  // "about the same size" is a band of its own (five steps); every other wording is held to six.
  if (relation !== "about the same size") longestRun = Math.max(longestRun, run);
}
// One press of "Smaller" or "Larger" is five steps, an arrow key one. The words may stand still for a few steps, not for
// a dozen: written as whole percents, the last doubling of the slider read "about 4% of" for fifteen steps in a row.
check(longestRun <= 6, `no wording of a size stands for more than six steps in a row (${longestRun})`);
// The form without JavaScript offers every tenth step: no two of its sizes read the same.
const tenths = Array.from({ length: (2 * SLIDER_STEPS) / 10 + 1 }, (_, i) => guessRelation(-SLIDER_STEPS + i * 10));
check(tenths.length === 41 && new Set(tenths).size === tenths.length, `every tenth step of the slider has words of its own (${tenths.length} sizes, ${new Set(tenths).size} wordings)`);
// An area is written with three digits that count from a million on, and to the kilometre under it. The sizes a slider
// states run to 32 times Russia: every zero of a round number stays ("540 million", never "54 million").
const spacedArea = (km2: number) => formatArea(km2).replace(/\u00a0/g, " ");
check([[357_114, "357,114 km²"], [2_381_741, "2.38 million km²"], [9_600_000, "9.6 million km²"], [9_999_999, "10 million km²"], [17_098_246, "17.1 million km²"], [32_054_000, "32.1 million km²"], [40_000_000, "40 million km²"], [99_970_000, "100 million km²"], [100_000_000, "100 million km²"], [540_000_000, "540 million km²"], [547_143_872, "547 million km²"]].every(([km2, words]) => spacedArea(Number(km2)) === words),
  `areas are written with three digits that count (${[9_999_999, 17_098_246, 99_970_000, 540_000_000, 547_143_872].map(spacedArea).join(", ")})`);
// What a player reads is the same digits per language: a comma and "million" in English, a point, a comma and "Mio." in German.
const germanDigits = (text: string) => plain(text).replace(/[.,]/g, (mark) => (mark === "." ? "," : ".")).replace("million", "Mio.");
check([357_114, 2_381_741, 9_600_000, 17_098_246, 547_143_872, 959].every((km2) => areaText(km2, "en") === formatArea(km2) && plain(areaText(km2, "de")) === germanDigits(formatArea(km2))) && plain(areaText(2_381_741, "de")) === "2,38 Mio. km²" && plain(areaText(357_114, "de")) === "357.114 km²",
  `an area reads the same digits in both languages (${plain(areaText(2_381_741, "de"))}, ${plain(areaText(357_114, "de"))})`);
for (const country of pool) for (let step = -SLIDER_STEPS; step <= SLIDER_STEPS; step += 8) {
  const stated = areaForStep(country.area, step), words = spacedArea(stated);
  const read = Number(words.replace(/ million km²| km²|,/g, "")) * (words.includes("million") ? 1_000_000 : 1);
  check(/^\d{1,3}(\.\d{1,2})? million km²$|^\d{1,3}(,\d{3})* km²$/.test(words) && Math.abs(read / stated - 1) <= 0.0051 && words.length <= 16, `${country.iso3} at step ${step}: "${words}" says ${stated} within half a percent`);
}
// A size the slider states is a guess and is written with three digits that count, an official area with all of its own.
const spacedGuess = (km2: number) => formatGuess(km2).replace(/\u00a0/g, " ");
check([[755_087, "755,000 km²"], [999_499, "999,000 km²"], [999_600, "1 million km²"], [41_850, "41,900 km²"], [1_307, "1,310 km²"], [959, "959 km²"], [2_381_741, "2.38 million km²"], [547_143_872, "547 million km²"]].every(([km2, words]) => spacedGuess(Number(km2)) === words),
  `a stated size has three digits that count (${[755_087, 999_600, 41_850, 1_307, 959].map(spacedGuess).join(", ")})`);
for (const country of pool) for (let step = -SLIDER_STEPS; step <= SLIDER_STEPS; step += 5) {
  const stated = areaForStep(country.area, step), words = spacedGuess(stated);
  check(plain(guessAreaText(stated, "de")) === germanDigits(words), `${country.iso3} at step ${step}: the German guess has the same digits (${plain(guessAreaText(stated, "de"))})`);
  const read = Number(words.replace(/ million km²| km²|,/g, "")) * (words.includes("million") ? 1_000_000 : 1);
  check(/^\d{1,3}(\.\d{1,2})? million km²$|^\d{1,3}(,\d{3})* km²$/.test(words) && Math.abs(read / stated - 1) <= 0.0051 && words.length <= 16, `${country.iso3} at step ${step}: the guess "${words}" says ${stated} within half a percent`);
}
// The mark of the doubled round names points where both names leave it the room; beside two long names it is the short mark.
check(doubledMark("Belgium", "the Netherlands") === "long" && doubledMark("the Central African Republic", "the United States") === "short" && doubledMark("a".repeat(13), "b".repeat(12)) === "long" && doubledMark("a".repeat(13), "b".repeat(13)) === "short"
  && SIZE_WORDS.en.doubledLong === "2× points" && SIZE_WORDS.en.doubledShort === "×2" && SIZE_WORDS.de.doubledLong === "2× Punkte" && SIZE_WORDS.de.doubledShort === "×2",
  "the mark of the round that counts double names points up to 25 letters of both names");
// A reveal draws a guess by its size against the true one: a pale shape under the solid one, or upon it where the guess
// was too small, and the dashes alone from 90 points on, where the two outlines all but meet. Over real pairs, whose
// truths lie between two steps.
for (const [reference, target] of [["DEU", "FRA"], ["ARG", "AFG"], ["CAN", "CHL"], ["ZAF", "RUS"], ["NLD", "MDG"]] as const) {
  const r = pool.find((c) => c.iso3 === reference), t = pool.find((c) => c.iso3 === target);
  if (!r || !t) { check(false, `${target} beside ${reference}: both are in the pool`); continue; }
  const looks: string[] = [];
  for (let step = -SLIDER_STEPS; step <= SLIDER_STEPS; step += 1) {
    const guess = areaForStep(r.area, step), points = pointsFor(guess, t.area), look = guessLook(guess, t.area, points);
    check(look === (points >= NEAR_POINTS ? "near" : guess > t.area ? "over" : "under") && (look !== "near" || gapOf(guess, t.area).kind !== "times"), `${target} beside ${reference}, step ${step}: ${points} points are drawn "${look}"`);
    if (look !== looks[looks.length - 1]) looks.push(look);
  }
  check(looks.join() === "under,near,over", `${target} beside ${reference}: from the slider's low end to its high one a guess is too small, near and too big, each once (${looks.join()})`);
}
// An article stays with the word after it wherever a sentence is printed: every article of a name, and nothing else of it.
check(heldName("the Republic of the Congo") === "the\u00a0Republic of the\u00a0Congo" && heldName("The United Kingdom") === "The\u00a0United Kingdom" && heldName("Netherlands") === "Netherlands" && heldName("Lesotho") === "Lesotho"
  && heldName("die Demokratische Republik Kongo") === "die\u00a0Demokratische Republik Kongo" && heldName("den Vereinigten Staaten") === "den\u00a0Vereinigten Staaten" && heldName("Niederlande") === "Niederlande",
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
const seenBeside = new Map<string, number>();
/** Boards with a pair that the stage draws small, and where on the board such pairs stand. */
let boardsWithSmall = 0;
const smallAt = [0, 0, 0, 0, 0];
const SEEDS = 4000;
/** The farthest a truth can lie from equal area: sixteen times is four doublings. */
const FARTHEST = STEPS_PER_DOUBLING * Math.log2(MAX_RATIO);
check(FARTHEST === 160 && SLIDER_STEPS - FARTHEST === 40, `the farthest pair lies at step ${FARTHEST}, 40 steps short of either end of the slider`);
let nearestTruth = Infinity;
let farthestTruth = 0;
let stageLayouts = 0;
/** Rounds whose country to size is the smaller one of the pair, rounds beyond four times, and the smallest a pair is drawn at its true sizes. */
let smallerTargets = 0, beyondFour = 0, smallestTrue = Infinity;
/** Every dealt board as its pairs of areas, for the scores of play without a look further down. */
const dealtBoards: { reference: number; target: number }[][] = [];
/** Pairs whose stage keeps its scale for some steps beyond the envelope, and the most steps it does. */
const heldPairs = new Set<string>();
let longestHold = 0;
for (let seed = 1; seed <= SEEDS; seed += 1) {
  const a = createSizeUp(mulberry32(seed));
  const b = createSizeUp(mulberry32(seed));
  check(JSON.stringify(a) === JSON.stringify(b), `seed ${seed}: deterministic`);
  check(a.rounds.length === ROUNDS && a.current === 0 && a.phase === "sizing" && a.total === 0, `seed ${seed}: five rounds, none played`);
  const isos = a.rounds.flatMap((r) => [r.reference.iso3, r.target.iso3]);
  check(new Set(isos).size === isos.length, `seed ${seed}: no country twice`);
  // The round that counts double is not the pair that is hardest to see: a pair drawn small stands there only when all five are.
  const shares = a.rounds.map((r) => openingShare(r.reference, r.target));
  const smallOnes = shares.map((share) => share < DOUBLED_MIN_SHARE);
  if (smallOnes.some(Boolean)) boardsWithSmall += 1;
  smallOnes.forEach((isSmall, i) => { if (isSmall) smallAt[i] += 1; });
  check(!smallOnes[ROUNDS - 1] || smallOnes.every(Boolean), `seed ${seed}: the doubled round is no pair drawn small while another pair of the board is drawn larger (${shares.map((share) => (share * 100).toFixed(1)).join(", ")} percent of the stage)`);
  check(shares.every((share) => share > 0.05 && share < 0.9), `seed ${seed}: every pair covers a plausible share of the stage (${shares.map((share) => (share * 100).toFixed(1)).join(", ")})`);
  dealtBoards.push(a.rounds.map((r) => ({ reference: r.reference.area, target: r.target.area })));
  for (const r of a.rounds) {
    seen.set(r.target.iso3, (seen.get(r.target.iso3) ?? 0) + 1);
    seenBeside.set(r.reference.iso3, (seenBeside.get(r.reference.iso3) ?? 0) + 1);
    const ratio = r.target.area / r.reference.area;
    check(REFERENCE_ISO3.includes(r.reference.iso3), `seed ${seed}: reference from the list`);
    check(ratio <= MAX_RATIO && ratio >= 1 / MAX_RATIO && (ratio >= MIN_RATIO || ratio <= 1 / MIN_RATIO), `seed ${seed}: ratio ${ratio.toFixed(2)} in range`);
    const truth = truthStep(r.reference.area, r.target.area);
    nearestTruth = Math.min(nearestTruth, Math.abs(truth - START_STEP));
    farthestTruth = Math.max(farthestTruth, Math.abs(truth));
    if (ratio < 1) smallerTargets += 1;
    if (Math.abs(truth) > 2 * STEPS_PER_DOUBLING) beyondFour += 1;
    // The opening is never the answer and the slider's ends say nothing: the truth keeps 12 steps from the opening and 40 from either end.
    check(Math.abs(truth - START_STEP) >= 12 && Math.abs(truth) <= FARTHEST + 1e-9, `seed ${seed}: the truth is at least 12 steps from the opening and at most ${FARTHEST} (${truth.toFixed(1)})`);
    check(keysOf(r) === "guess,points,reference,target" && r.guess === null && r.points === null, `seed ${seed}: a dealt round holds its two countries and no opening position`);
    // A perfect 100 is within reach in every round: the step nearest to the truth is on the slider and scores it.
    check(Math.abs(Math.round(truth)) <= SLIDER_STEPS && pointsFor(areaForStep(r.reference.area, Math.round(truth)), r.target.area) === 100, `seed ${seed}: the step nearest to the truth (${Math.round(truth)}) is on the slider and scores 100`);
    // Neither country is a speck when both stand at their true sizes (the dealer's floor), and the dealer says so itself.
    const drawnTrue = trueSide(r.reference, r.target);
    smallestTrue = Math.min(smallestTrue, drawnTrue);
    check(drawnTrue >= TRUE_MIN_SIDE && pairable(r.reference, r.target), `seed ${seed}: ${r.target.iso3} beside ${r.reference.iso3} keeps the smaller country at ${TRUE_MIN_SIDE} stage units or more at the true sizes (${drawnTrue.toFixed(1)})`);
    for (const country of [r.reference, r.target]) {
      const shape = shapes[country.iso3];
      check(!!shape && country.outline.d === shape.d && country.outline.w === shape.w && country.outline.h === shape.h, `seed ${seed}: ${country.iso3} carries the outline of the shapes file`);
    }

    // The stage while sizing: at every slider position both outlines fit, side by side.
    const envelope = stageLayout(r.reference.area, r.reference.outline, r.target.outline, START_STEP);
    let sizing = true;
    let constant = true;
    let pullsBack = true;
    let movesIn = true;
    let before = Infinity;
    /** Steps beyond the envelope at which the stage keeps its scale. */
    let stays = 0;
    for (let step = -SLIDER_STEPS; step <= SLIDER_STEPS; step += 1) {
      const layout = stageLayout(r.reference.area, r.reference.outline, r.target.outline, step);
      stageLayouts += 1;
      if (!fits(layout, r, [areaForStep(r.reference.area, step)])) sizing = false;
      if (step < -STAGE_ENVELOPE_STEP) {
        // Under the envelope the view moves in as the slider goes down, and never the other way: on its way up from the
        // low end each step's scale is at most the one before, and at least the one every round opens in.
        if (layout.scale > before || layout.scale < envelope.scale) movesIn = false;
        before = layout.scale;
      } else if (step <= STAGE_ENVELOPE_STEP) {
        if (layout.scale !== envelope.scale || layout.refX !== envelope.refX || layout.targetX !== envelope.targetX || layout.refShare !== envelope.refShare) constant = false;
        before = envelope.scale;
      } else {
        // The view pulls back with every step. The one case in which it stays: the reference itself stands as tall as the
        // stage allows (its top at the stage's padding), so a wider target still has room beside it. It never comes closer.
        const refTop = boxAt(layout, layout.refX, r.reference.outline, r.reference.area).top;
        const refFills = Math.abs(refTop - (STAGE_H - layout.ground)) < EPS;
        if (layout.scale === before && refFills) stays += 1;
        else if (!(layout.scale < before)) pullsBack = false;
        before = layout.scale;
      }
    }
    if (stays) { heldPairs.add(`${r.reference.iso3}:${r.target.iso3}`); longestHold = Math.max(longestHold, stays); }
    check(sizing, `seed ${seed}: at every step from -${SLIDER_STEPS} to ${SLIDER_STEPS} both outlines lie inside the stage, side by side`);
    check(constant, `seed ${seed}: from step -${STAGE_ENVELOPE_STEP} to ${STAGE_ENVELOPE_STEP} the stage keeps one scale and one place for both outlines`);
    check(movesIn, `seed ${seed}: under step -${STAGE_ENVELOPE_STEP} the view moves in with the slider`);
    check(pullsBack, `seed ${seed}: beyond step ${STAGE_ENVELOPE_STEP} the view pulls back with every step, or stays while the reference fills the height of the stage`);
    // The stage in a reveal: whatever the guess and the truth, both fit. The dealt truth, and the two extremes the pairing rule allows.
    let reveal = true;
    for (const trueArea of [r.target.area, r.reference.area * MAX_RATIO, r.reference.area / MAX_RATIO]) {
      for (const guess of [-SLIDER_STEPS, -160, -100, -37, 0, 50, 63, 100, 160, SLIDER_STEPS]) {
        const truth = truthStep(r.reference.area, trueArea);
        const layout = stageLayout(r.reference.area, r.reference.outline, r.target.outline, Math.min(guess, truth), Math.max(guess, truth));
        if (!fits(layout, r, [areaForStep(r.reference.area, guess), trueArea])) reveal = false;
      }
    }
    check(reveal, `seed ${seed}: the reveal layout holds the guess and the truth`);
    for (const locale of ["en", "de"] as const) {
      const fact = factOf(r.reference, r.target, locale);
      // "2,4-mal" stays whole: a word joiner after the hyphen, so no line of a German sentence starts with "mal".
      check(!/-mal/.test(fact) && !/-mal/.test(sizeAnswer(SLIDER_STEPS, locale)) && !/-mal/.test(gapText(gapOf(3, 1), locale)), `seed ${seed}: no "-mal" that a line could break in (${locale})`);
      check(!/[—!]/.test(fact) && !/[—!]/.test(sizeAnswer(START_STEP, locale)), `seed ${seed}: copy without em dash or exclamation mark (${locale})`);
      // A unit stays with its number and an article with its noun: no line of the fact starts with "km²" or "times" or ends with "the".
      check(!/\d (million|Mio\.|km²|times)|(million|Mio\.) km²|\b(the|der|die|das|den|dem) /i.test(fact), `seed ${seed}: the fact holds its numbers to their units and its articles to their nouns (${fact})`);
      check(locale === "en" ? /^[A-Z].* is \d[\d,.]*\u00a0(million\u00a0)?km²(, \d+(\.\d)?\u00a0times .+|\. .+ is \d+(\.\d)?\u00a0times as big)\.$/.test(fact) : /^[A-ZÄÖÜ].* (ist|sind) \d[\d,.]*\u00a0(Mio\.\u00a0)?km² groß(, \d+(,\d)?-\u2060mal so groß wie .+|\. .+ (ist|sind) \d+(,\d)?-\u2060mal so groß)\.$/.test(fact), `seed ${seed}: the fact is one of the two sentences of its language (${fact})`);
    }
  }
}
const targets = [...seen.keys()];
check(targets.length === pool.length, `every pool country is dealt as a target (${targets.length} of ${pool.length})`);
// Up to four times every dealt pair pulled back from step 51 on. Sixteen times puts a compact country beside a tall
// reference many times its size: there the reference fills the height for a few steps more. Rare, and short.
check(heldPairs.size <= 5 && longestHold <= 10, `the stage keeps its scale beyond step ${STAGE_ENVELOPE_STEP} for ${heldPairs.size} dealt pair(s), ${longestHold} steps at most (${[...heldPairs].join(", ")})`);
check(seenBeside.size === REFERENCE_ISO3.length, `every reference is dealt beside a target (${seenBeside.size} of ${REFERENCE_ISO3.length})`);
// No reference is on every second board. With 23 references the Netherlands stood on 43 % of the boards and Switzerland on 42 %.
const besides = [...seenBeside].map(([iso3, n]) => ({ iso3, share: n / SEEDS })).sort((x, y) => y.share - x.share);
check(besides[0].share <= 0.36 && besides[1].share <= 0.28, `the reference seen most, ${besides[0].iso3}, stands on ${(besides[0].share * 100).toFixed(1)} % of boards, the next, ${besides[1].iso3}, on ${(besides[1].share * 100).toFixed(1)} %`);
check(REFERENCE_ISO3.every((iso3, i) => i === 0 || (pool.find((c) => c.iso3 === iso3)?.area ?? 0) >= (pool.find((c) => c.iso3 === REFERENCE_ISO3[i - 1])?.area ?? Infinity)), "the references are listed from the smallest to the largest, so a gap between two of them is easy to see");
// The direction of a pair is dealt: one draw a round says which of the two should be the bigger one. Left to the pool,
// the country to size was the smaller one in 68 % of rounds; with the draw it is in three of five, and stays there.
const smallerShare = smallerTargets / (SEEDS * ROUNDS);
check(smallerShare >= 0.52 && smallerShare <= 0.62, `the country to size is the smaller one of its pair in 52 to 62 % of rounds (${(smallerShare * 100).toFixed(1)} %)`);
// The spread the soft curve needs is dealt, to its end: nearly half the rounds lie beyond four times, and some near sixteen.
const beyondShare = beyondFour / (SEEDS * ROUNDS);
check(beyondShare > 0.35 && farthestTruth > FARTHEST - 5 && farthestTruth <= FARTHEST + 1e-9, `pairs beyond four times are ${(beyondShare * 100).toFixed(1)} % of rounds, the farthest at step ${farthestTruth.toFixed(1)} of ${FARTHEST}`);

// --- the floor at the true sizes ---------------------------------------------------
// Counted over every pair the ratio rule allows, not sampled: which pairs the floor takes out, and what it leaves.
const everyReference = pool.filter((c) => REFERENCE_ISO3.includes(c.iso3));
const inRatio = (r: SizeUpCountry, t: SizeUpCountry): boolean => {
  const ratio = t.area / r.area;
  return r.iso3 !== t.iso3 && ratio <= MAX_RATIO && ratio >= 1 / MAX_RATIO && (ratio >= MIN_RATIO || ratio <= 1 / MIN_RATIO);
};
const byRatio = everyReference.flatMap((r) => pool.filter((t) => inRatio(r, t)).map((t) => ({ r, t, side: trueSide(r, t) })));
const underFloor = byRatio.filter((pair) => pair.side < TRUE_MIN_SIDE);
check(byRatio.every((pair) => pairable(pair.r, pair.t) === (pair.side >= TRUE_MIN_SIDE)) && pool.every((c) => !pairable(c, c)), "the dealer pairs exactly the countries the ratio rule allows and the floor keeps, and no country with itself");
// The floor has work to do, and does not empty the range: under a twentieth of the pairs go.
check(underFloor.length > 0 && underFloor.length / byRatio.length < 0.05, `the floor takes ${underFloor.length} of ${byRatio.length} pairs out (${((underFloor.length / byRatio.length) * 100).toFixed(1)} %)`);
check(smallestTrue >= TRUE_MIN_SIDE && smallestTrue < TRUE_MIN_SIDE * 1.2, `over ${SEEDS} boards the smallest country at the true sizes is drawn ${smallestTrue.toFixed(1)} stage units on its longer side, pairs near the floor of ${TRUE_MIN_SIDE} included`);
// What it measures: in the layout that holds both true sizes, the longer side of the smaller country's box.
{
  const unfit = underFloor.concat(byRatio.filter((pair) => pair.side >= TRUE_MIN_SIDE).slice(0, 400)).filter(({ r, t, side }) => {
    const layout = stageLayout(r.area, r.outline, t.outline, truthStep(r.area, t.area));
    const longer = (c: SizeUpCountry) => Math.max(c.outline.w, c.outline.h) * layout.scale * unitKm(c.area);
    return Math.abs(side - Math.min(longer(r), longer(t))) > 1e-9 || !fits(layout, { reference: r, target: t, guess: null, points: null }, [t.area]);
  });
  check(unfit.length === 0, `the measure is the longer side of the smaller country in the layout that holds both true sizes (${unfit.length} pairs differ)`);
}
// Every country can still be the one to size, and every reference still has countries to stand beside.
const orphans = pool.filter((t) => !everyReference.some((r) => pairable(r, t)));
const idle = everyReference.filter((r) => !pool.some((t) => pairable(r, t)));
check(orphans.length === 0 && idle.length === 0, `every country of the pool keeps a reference and every reference a country to size (${orphans.map((c) => c.iso3).join(", ")}; ${idle.map((c) => c.iso3).join(", ")})`);
const fewest = Math.min(...pool.map((t) => everyReference.filter((r) => pairable(r, t)).length));
check(fewest >= 3, `every country has at least three references to stand beside (the fewest has ${fewest})`);
// Not an empty promise: such pairs are dealt, on more than a tenth of the boards, and stand in the four single rounds.
check(DOUBLED_MIN_SHARE === 0.15 && boardsWithSmall > SEEDS / 10 && smallAt[ROUNDS - 1] === 0 && smallAt.slice(0, ROUNDS - 1).every((n) => n > 0),
  `pairs drawn under ${DOUBLED_MIN_SHARE * 100} percent of the stage are dealt on ${boardsWithSmall} of ${SEEDS} boards, by round ${smallAt.join(", ")}: never in the last`);
const chile = pool.find((c) => c.iso3 === "CHL"), egypt = pool.find((c) => c.iso3 === "EGY"), france = pool.find((c) => c.iso3 === "FRA"), spain = pool.find((c) => c.iso3 === "ESP");
check(!!chile && !!egypt && !!france && !!spain && openingShare(egypt, chile) < 0.08 && openingShare(france, spain) > 0.25,
  `the measure tells a long, thin country beside a compact one from two compact ones (Chile next to Egypt ${chile && egypt ? (openingShare(egypt, chile) * 100).toFixed(1) : "?"}, Spain next to France ${france && spain ? (openingShare(france, spain) * 100).toFixed(1) : "?"} percent)`);
const counts = [...seen.values()].sort((x, y) => x - y);
console.log(`check-size-up: pairs drawn under ${DOUBLED_MIN_SHARE * 100} % of the stage on ${boardsWithSmall} of ${SEEDS} boards, by round ${smallAt.join(", ")}`);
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
    check(keysOf(shown.target) === "beside,called,iso2,many,name,outline" && keysOf(shown.target.outline) === "d,h,w", `${what}: the target is its names, its flag code and its outline`);
    check(keysOf(shown.reference) === "area,beside,called,iso2,many,name,outline" && keysOf(shown.reference.outline) === "d,h,w" && shown.reference.area === dealt.reference.area, `${what}: the reference adds its area`);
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
    check(reveal.history.length === round + 1 && !!row && keysOf(row) === "fact,guess,points,reference,target,weight" && keysOf(row.reference) === "area,beside,called,iso2,many,name" && keysOf(row.target) === "area,beside,called,iso2,many,name,slug" && row.weight === ROUND_WEIGHTS[round] && row.points === told?.points, `${what}: the locked round is a history row with both areas`);
    check(JSON.stringify(sizeUpView(twinOf(locked))) !== JSON.stringify(reveal), `${what}: the reveal does depend on the target's area, so the comparison above has teeth`);
    state = next(locked);
  }
  const done = sizeUpView(state);
  check(done.phase === "results" && done.round === null && done.history.length === ROUNDS && done.total === state.total && done.total === done.history.reduce((sum, row) => sum + row.points * row.weight, 0), `view, seed ${seed}: a finished board is its five rows and their weighted sum`);
}

// --- lazy play ----------------------------------------------------------------
// An untouched lock scores what equal area is worth, and no size set without a look at the pair scores much more:
// the opening is no good day by itself, and neither is one position of the slider locked five times.
// With pairs of at most four times the untouched board had a median of 388 of 600 and reached the Daily target on
// 23.4 % of boards, the best single size on 49.3 %. These bounds are why pairs go up to sixteen times.
const PAR = 420;
const lazy: number[] = [];
/** The points of every round that was locked untouched. */
const lazyRounds: number[] = [];
/** How each of them stood to the truth: the guessed area over the true one. */
const lazyRatios: number[] = [];
for (let seed = 1; seed <= SEEDS; seed += 1) {
  let state = createSizeUp(mulberry32(seed));
  while (state.phase !== "results") state = state.phase === "sizing" ? lock(state, START_STEP) : next(state);
  lazy.push(state.total);
  for (const round of state.rounds) { lazyRounds.push(round.points ?? -1); lazyRatios.push(areaForStep(round.reference.area, START_STEP) / round.target.area); }
}
const lazyShare = lazy.filter((total) => total >= PAR).length / lazy.length;
check(median(lazy) < 300, `locking every round untouched has a median far under the Daily target (${median(lazy)} of ${PAR})`);
check(lazyShare < 0.03, `and reaches it on fewer than 3 % of boards (${(lazyShare * 100).toFixed(1)} %)`);
// Equal area is worth nothing from ten times on, so a board can score 0 untouched; five pairs a quarter apart would score 540.
check(Math.min(...lazy) >= 0 && Math.max(...lazy) <= 540, `an untouched board scores between 0 and 540 (${Math.min(...lazy)} to ${Math.max(...lazy)})`);
/** What a board scores when the same step is locked in every round, from the dealt areas and the rules alone. */
const totalAt = (board: readonly { reference: number; target: number }[], step: number): number =>
  board.reduce((sum, pair, i) => sum + ROUND_WEIGHTS[i] * pointsFor(areaForStep(pair.reference, step), pair.target), 0);
check(dealtBoards.length === SEEDS && dealtBoards.every((board, i) => totalAt(board, START_STEP) === lazy[i]), `the untouched totals of the ${SEEDS} dealt boards are those the rules give for step ${START_STEP} in every round`);
// The best constant guess: one position of the slider, locked in every round of every board. Every step is tried, the
// positions a quarter doubling apart among them.
let bestShare = { step: 0, share: -1 }, bestQuarter = { step: 0, share: -1 }, bestMedian = { step: 0, median: -1, share: 0 };
for (let step = -SLIDER_STEPS; step <= SLIDER_STEPS; step += 1) {
  const totals = dealtBoards.map((board) => totalAt(board, step));
  const share = totals.filter((total) => total >= PAR).length / totals.length;
  const mid = median(totals);
  if (share > bestShare.share) bestShare = { step, share };
  if (step % (STEPS_PER_DOUBLING / 4) === 0 && share > bestQuarter.share) bestQuarter = { step, share };
  if (mid > bestMedian.median) bestMedian = { step, median: mid, share };
}
check(bestQuarter.share < 0.1 && bestShare.share < 0.1, `no single size locked in every round reaches the Daily target on a tenth of the boards: the best a quarter doubling apart is step ${bestQuarter.step} on ${(bestQuarter.share * 100).toFixed(1)} %, the best of all 401 step ${bestShare.step} on ${(bestShare.share * 100).toFixed(1)} %`);
// A size for each reference, chosen without a look at the country to size: what the first country alone gives away. Beside
// Russia everything is smaller, beside Belgium nearly everything is bigger. Its best guess is learnt on one half of the
// boards and played on the other.
const learnt = SEEDS / 2;
const truthsBeside = new Map<number, number[]>();
for (const board of dealtBoards.slice(0, learnt)) for (const pair of board) truthsBeside.set(pair.reference, [...(truthsBeside.get(pair.reference) ?? []), truthStep(pair.reference, pair.target)]);
const usualStep = new Map([...truthsBeside].map(([reference, steps]) => [reference, Math.round(median(steps))]));
/** What a board scores when the step of a round is a function of its pair. */
const totalBy = (board: readonly { reference: number; target: number }[], stepOf: (pair: { reference: number; target: number }) => number): number =>
  board.reduce((sum, pair, i) => sum + ROUND_WEIGHTS[i] * pointsFor(areaForStep(pair.reference, stepOf(pair)), pair.target), 0);
const byReference = dealtBoards.slice(learnt).map((board) => totalBy(board, (pair) => usualStep.get(pair.reference) ?? 0));
const byReferenceShare = byReference.filter((total) => total >= PAR).length / byReference.length;
check(byReferenceShare < 0.25 && median(byReference) < PAR - 50, `the usual size beside each reference, with no look at the second country, reaches the target on ${(byReferenceShare * 100).toFixed(1)} % of boards (median ${median(byReference)})`);
// Whoever knows of every pair which country is the bigger one, and always answers with the same factor, is no lazy
// player: that is half of what the game asks. The target is a par, not a wall, and such a player may reach it. What
// has to stay out of reach is a good board without a feeling for how much.
let direction = { step: 0, median: -1, share: 0, sharp: 0 };
for (let step = 40; step <= 120; step += 10) {
  const totals = dealtBoards.map((board) => totalBy(board, (pair) => (pair.target > pair.reference ? step : -step)));
  if (median(totals) > direction.median) direction = { step, median: median(totals), share: totals.filter((total) => total >= PAR).length / totals.length, sharp: totals.filter((total) => total >= 540).length / totals.length };
}
check(direction.share < 0.75 && direction.sharp < 0.01, `right about the bigger country in every round and always ${guessRelation(direction.step)}: median ${direction.median}, the target on ${(direction.share * 100).toFixed(1)} % of boards, 540 on ${(direction.sharp * 100).toFixed(2)} %`);
check(bestMedian.median < PAR - 100, `and the single size with the best median stays a hundred points under the target (step ${bestMedian.step}, ${guessRelation(bestMedian.step)}: median ${bestMedian.median}, ${(bestMedian.share * 100).toFixed(1)} % at or above ${PAR})`);

// --- the verdict of a round -------------------------------------------------------
// One figure in the display face, then the points (23 December 2026): "12% too big", "3 times too small". The words
// "Close" and "Off" are gone: the curve is generous on purpose (twice or half the true area still scores 70), and a word
// on top of it praised rounds that were locked without a look. The figure says how far off the size was and cannot
// praise. A percentage up to twice off, a number of times from there, and nothing to tell apart within 1.5 %.
const gapAt = (guess: number, truth: number, locale: "en" | "de" = "en") => plain(gapText(gapOf(guess, truth), locale));
check(gapAt(112, 100) === "12% too big" && gapAt(88, 100) === "12% too small" && gapAt(300, 100) === "3 times too big" && gapAt(100, 300) === "3 times too small" && gapAt(100, 100) === "Spot on" && gapAt(101.4, 100) === "Spot on" && gapAt(101.6, 100) === "2% too big" && gapAt(98.4, 100) === "2% too small",
  `a verdict is a percentage, a number of times or "Spot on" (${[gapAt(112, 100), gapAt(100, 300), gapAt(101.6, 100)].join(", ")})`);
check(gapAt(112, 100, "de") === "12 % zu groß" && gapAt(88, 100, "de") === "12 % zu klein" && gapAt(300, 100, "de") === "3-mal zu groß" && gapAt(100, 250, "de") === "2,5-mal zu klein" && gapAt(100, 100, "de") === "Auf den Punkt",
  `and in German (${[gapAt(112, 100, "de"), gapAt(100, 250, "de"), gapAt(100, 100, "de")].join(", ")})`);
check(gapAt(199, 100) === "99% too big" && gapAt(200, 100) === "2 times too big" && gapAt(50, 100) === "2 times too small" && gapAt(50.6, 100) === "49% too small" && gapAt(1600, 100) === "16 times too big" && gapAt(100, 3200) === "32 times too small",
  `twice off is where the percentage ends and the number of times begins (${[gapAt(199, 100), gapAt(200, 100), gapAt(50.6, 100), gapAt(50, 100)].join(", ")})`);
check(plain(gapHeadline("Belgium", gapOf(112, 100), "en")) === "Belgium, 12% too big" && plain(gapHeadline("Belgien", gapOf(100, 100), "de")) === "Belgien, auf den Punkt" && plain(gapHeadline("Belgium", gapOf(100, 100), "en")) === "Belgium, spot on",
  "the headline of a result is the name and the verdict, in lower case after the comma");
// Over real pairs and every position of the slider: the verdict follows the points and never reads better than they are.
for (const [reference, target] of [["DEU", "FRA"], ["ARG", "AFG"], ["CAN", "CHL"], ["ZAF", "RUS"], ["NLD", "MDG"]] as const) {
  const r = pool.find((c) => c.iso3 === reference), t = pool.find((c) => c.iso3 === target);
  if (!r || !t) { check(false, `${target} beside ${reference}: both are in the pool`); continue; }
  for (let step = -SLIDER_STEPS; step <= SLIDER_STEPS; step += 1) {
    const guess = areaForStep(r.area, step), points = pointsFor(guess, t.area), gap = gapOf(guess, t.area), ratio = guess / t.area;
    const what = `${target} beside ${reference}, step ${step}`;
    check(gap.kind === "exact" ? points >= 99 : gap.kind === "times" ? points <= 70 && gap.over === ratio > 1 && Math.abs(gap.times - (ratio > 1 ? ratio : 1 / ratio)) < 1e-9 : points >= 70 && points <= 99 && gap.over === ratio > 1 && gap.percent === Math.min(99, Math.max(1, Math.round(Math.abs(ratio - 1) * 100))),
      `${what}: the verdict "${plain(gapText(gap, "en"))}" is the size of the miss and fits ${points} points`);
    check(/^(Spot on|\d{1,2}% too (big|small)|\d+(\.\d)? times too (big|small))$/.test(plain(gapText(gap, "en"))) && /^(Auf den Punkt|\d{1,2} % zu (groß|klein)|\d+(,\d)?-mal zu (groß|klein))$/.test(plain(gapText(gap, "de"))) && gapText(gap, "en").length <= 22 && gapText(gap, "de").length <= 22,
      `${what}: it is one short figure in both languages (${plain(gapText(gap, "en"))}, ${plain(gapText(gap, "de"))})`);
  }
}
check(pointsFor(2_000_000, 1_000_000) === 70 && gapAt(2_000_000, 1_000_000) === "2 times too big", `a size twice the true one scores 70 and reads "2 times too big" (${pointsFor(2_000_000, 1_000_000)})`);
check([pointsTone(80), pointsTone(79), pointsTone(50), pointsTone(49)].join() === "good,neutral,neutral,bad", "the tone bands of the points stay at 80 and 50");
check(NEAR_POINTS === 90, "from 90 points the stage draws the guess as its dashes alone");
// A round locked untouched says the country is as big as its neighbour. No pair is closer than 1.25 times, so such a
// round never reads "Spot on" and never a miss under a fifth: nothing on the screen praises a round nobody looked at.
const lazyGaps = lazyRatios.map((ratio) => gapOf(ratio, 1));
check(lazyRounds.length === SEEDS * ROUNDS && lazyRatios.length === lazyRounds.length && lazyRounds.every((points) => points >= 0), `every untouched round of the ${SEEDS} boards was counted (${lazyRounds.length})`);
check(lazyGaps.every((gap) => gap.kind === "times" || (gap.kind === "percent" && gap.percent >= 20)), `a round locked untouched reads a fifth off at the least (${lazyGaps.filter((gap) => gap.kind === "percent").reduce((least, gap) => Math.min(least, gap.kind === "percent" ? gap.percent : 100), 100)} % is the least)`);
const lazyTimes = lazyGaps.filter((gap) => gap.kind === "times").length / lazyGaps.length;
check(lazyTimes > 0.7, `and a number of times, twice off or more, on seven of ten such rounds (${(lazyTimes * 100).toFixed(1)} %)`);

// --- sizes on the wire and in the snapshot ---------------------------------------
// Every dealable pair, heaviest first: a board's worst cases are computed, not sampled.
// The dealer's own rule says which pairs those are, some three thousand of them.
const pairs = everyReference.flatMap((r) => pool.filter((t) => pairable(r, t)).map((t) => ({ r, t, weight: r.outline.d.length + t.outline.d.length }))).sort((x, y) => y.weight - x.weight);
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
const heaviestPair = heaviest(1);
const worstOpen = bytes(sizeUpView(boardOf(heaviestPair)));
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
// Budgets with a little room over the 1:10m outlines: a rebuild that makes boards heavier shows up here. The outlines
// are the ones they were. What grew is the choice: up to four times the heaviest pair, reveal, board and snapshot were
// 7,287 B, 16,494 B, 29,710 B and 36,997 B; up to sixteen times two heavier outlines may share a round, and they are
// 8,212 B, 17,747 B, 30,745 B and 38,957 B. Three budgets hold as they were. The open round's moves from 8 to 9 KB.
check(worstOpen <= 9 * 1024, `the heaviest open round is at most 9 KB on the wire (${worstOpen} B)`);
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
for (const bad of ["x1", "z2l999", "z2l401", "z2q", "z2l20", `z2${"n".repeat(60)}`]) { try { codec.dec(bad); } catch { refused += 1; } }
check(refused === 6, "codec refuses malformed logs");
// A log of the slider that ran from -100 to 100 is refused whole. Its tokens fit today's pattern, and read with today's
// offset a lock at +40 (`l140`) would be a lock at -60: so the tag changed with the range, and no token of it is read.
const oldLogs = ["z1", "z1l140", "z1l000nl200", "z1l140nl060nl100nl120nl089n", enc.replace(/^z2/, "z1")];
const misread = oldLogs.filter((log) => { try { codec.dec(log); return true; } catch (error) { return !(error instanceof Error) || !/another version/.test(error.message); } });
check(enc.startsWith("z2") && misread.length === 0, `a log written under the old range is refused as a log of another version, never read (${misread.join(", ")})`);
// What the session layer makes of such a log: the board as it was dealt, with no move on it.
{
  const dealt = JSON.stringify(gameModule.create(12, "practice", "2026-12-22"));
  const resumed = oldLogs.map((log) => replay(gameModule, 12, "practice", "2026-12-22", log));
  check(resumed.every((r) => r.actions.length === 0 && JSON.stringify(r.state) === dealt), "a board resumed from a log of the old range is the board as it was dealt, with no lock on it");
  const today = replay(gameModule, 12, "practice", "2026-12-22", enc);
  check(today.actions.length === twice.log.length && JSON.stringify(today.state) === JSON.stringify(twice.state), "and a log of today's range resumes to the board it was played to");
}
// The codec is the session layer's validator: what cannot be written is not a move. The first three were written before the guard
// (an unknown tag was skipped, `true` became step 1, a fraction a text the decoder then refused).
const junk: unknown[] = [{ t: "skip" }, { t: "lock", s: true }, { t: "lock", s: 1.5 }, { t: "lock", s: SLIDER_STEPS + 1 }, { t: "lock", s: -SLIDER_STEPS - 1 }, { t: "lock", s: "40" }, { t: "lock", s: Number.NaN }, { t: "lock" }, null, undefined, "lock", 40, [{ t: "next" }], {}];
let unwritten = 0;
for (const action of junk) { try { codec.enc([action as SizeUpAction]); } catch { unwritten += 1; } }
check(unwritten === junk.length, `the encoder refuses everything that is not a next or a lock of a whole step in range (${unwritten} of ${junk.length})`);
const written = (actions: SizeUpAction[]): string | null => { try { return codec.enc(actions); } catch { return null; } };
check(written([{ t: "lock", s: -SLIDER_STEPS }, { t: "next" }, { t: "lock", s: SLIDER_STEPS }]) === "z2l000nl400" && codec.dec("").length === 0, `the slider's ends are written as l000 and l400, and an empty log is no move (${written([{ t: "lock", s: -SLIDER_STEPS }, { t: "next" }, { t: "lock", s: SLIDER_STEPS }])})`);
// The codec spells the range out instead of importing it: it is held to the rules here, step by step.
{
  let wrong = 0;
  for (let step = -SLIDER_STEPS - 3; step <= SLIDER_STEPS + 3; step += 1) {
    const inRange = step >= -SLIDER_STEPS && step <= SLIDER_STEPS;
    let written: string | null = null;
    try { written = codec.enc([{ t: "lock", s: step }]); } catch { written = null; }
    const token = `z2l${String(step + SLIDER_STEPS).padStart(3, "0")}`;
    let back: SizeUpAction[] | null = null;
    try { back = codec.dec(token); } catch { back = null; }
    if (inRange ? written !== token || JSON.stringify(back) !== JSON.stringify([{ t: "lock", s: step }]) : written !== null || (step > SLIDER_STEPS && back !== null)) wrong += 1;
  }
  check(wrong === 0, `the codec writes and reads exactly the steps of the slider, -${SLIDER_STEPS} to ${SLIDER_STEPS} (${wrong} differ)`);
}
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
check(lock(locked, 0) === locked && next(fresh) === fresh && lock(fresh, SLIDER_STEPS + 1) === fresh && lock(fresh, -SLIDER_STEPS - 1) === fresh && lock(fresh, 1.5) === fresh, "out-of-turn and out-of-range actions change nothing");
check(lock(fresh, SLIDER_STEPS).rounds[0].guess === SLIDER_STEPS && lock(fresh, -SLIDER_STEPS).rounds[0].guess === -SLIDER_STEPS, "a lock at either end of the slider is a move");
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
console.log(`check-size-up: an untouched round reads a number of times in ${(lazyTimes * 100).toFixed(1)} % of cases and never less than a fifth off`);
console.log(`check-size-up: untouched boards median ${median(lazy)}, ${(lazyShare * 100).toFixed(1)} % at or above ${PAR}; heaviest open round ${worstOpen} B (${heaviestPair.map((p) => `${p.t.iso3} beside ${p.r.iso3}`).join()}), reveal with its next round ${worstReveal} B, dealt board ${worstSolution} B (${worstSnapshot} B in the snapshot); ${pairs.length} dealable pairs`);
console.log(`check-size-up: the country to size is the smaller one in ${(smallerShare * 100).toFixed(1)} % of rounds; ${(beyondShare * 100).toFixed(1)} % of rounds lie beyond four times; best single size a quarter doubling apart step ${bestQuarter.step} (${guessRelation(bestQuarter.step)}) on ${(bestQuarter.share * 100).toFixed(1)} % of boards, of all steps ${bestShare.step} on ${(bestShare.share * 100).toFixed(1)} %, best median ${bestMedian.median} at step ${bestMedian.step} (${(bestMedian.share * 100).toFixed(1)} %)`);
console.log(`check-size-up: seen most as reference ${besides.slice(0, 4).map((x) => `${x.iso3} ${(x.share * 100).toFixed(0)} %`).join(", ")} of boards; the usual size beside each reference reaches ${PAR} on ${(byReferenceShare * 100).toFixed(1)} % (median ${median(byReference)}); always right about the bigger one and always ${guessRelation(direction.step)} on ${(direction.share * 100).toFixed(1)} % (median ${direction.median})`);
console.log(`check-size-up: the floor of ${TRUE_MIN_SIDE} stage units takes ${underFloor.length} of ${byRatio.length} pairs out (${underFloor.filter((pair) => pair.t.area < pair.r.area).length} with the country to size the smaller one, ${underFloor.filter((pair) => pair.t.area > pair.r.area).length} with the reference); smallest dealt ${smallestTrue.toFixed(1)} units; every country keeps ${fewest} references or more; stage held beyond the envelope for ${[...heldPairs].join(", ") || "no pair"} (${longestHold} steps)`);

for (const [family, count] of families) if (count > 3) console.error(`FAIL ${count} times: ${family}`);
console.log(`check-size-up: ${checks} assertions, ${failures} failure(s)`);
if (failures) process.exit(1);
console.log("check-size-up: clean");
