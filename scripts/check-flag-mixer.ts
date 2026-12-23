/*
 * The Flag Mixer gate. Pure: reads the generated data file and the engine, opens no network
 * and writes nothing. Asserts:
 *   1. every flag and every candidate colour in src/data/flag-mixer.json is valid: a sovereign
 *      state under its own name, a template that is nothing but allow-listed drawing markup,
 *      a clearly chromatic colour of its family that covers enough of the flag, and the file
 *      inside its size budget and free of hex literals,
 *   2. the score curve: whole points, never rising with distance, 100 for an invisible
 *      difference, 70 at 0.08, 35 at 0.19, 0 from 0.30 on, and 100 within reach of the sliders for every
 *      candidate,
 *   3. a seed deals the same board twice and its neighbours deal another; a board is five
 *      distinct countries from the round's tiers, no colour name three times or twice in a row,
 *      three random numbers per round, and `exclude` keeps countries off the board,
 *   4. every opening colour, for every candidate and every hue, scores nothing and cannot be
 *      taken for another colour of the same flag,
 *   5. lock, next and the total behave, and the view never carries a later round or a target
 *      that is not locked,
 *   6. the difference sentence is one of the documented forms, with fixed examples,
 *   7. the codec round-trips a run and refuses everything else,
 *   8. the server replay of a finished log lands on the payload the board produced, the
 *      validator accepts it and refuses tampered copies, and the share names no country,
 *   9. the landing copy survives the landing's question filter and states the real number of flags.
 *
 * Run: npx tsx scripts/check-flag-mixer.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { countries, sovereignIso3 } from "../src/lib/data/public";
import { mixFlag, mixFlags } from "../src/lib/data/flag-mixer";
import { mulberry32 } from "../src/lib/seeded-random";
import { ART_HEIGHT, ART_WIDTH, MAX_ART, MIN_SHARE, artProblems, paintArt } from "../src/lib/game-logic/flag-mixer/art";
import {
  FULL_WITHIN,
  SEVENTY_AT,
  MAX_LIGHTNESS,
  MIN_CHROMA,
  MIN_LIGHTNESS,
  MIX_FAMILIES,
  ZERO_FROM,
  chromaOf,
  cssRgb,
  distance,
  familyOfHue,
  hslToRgb,
  hueName,
  hueOf,
  isHsl,
  oklab,
  packRgb,
  pointsFor,
  rgbToHsl,
  unpackRgb,
  type Hsl,
  type Rgb,
} from "../src/lib/game-logic/flag-mixer/colour";
import {
  CANDIDATES,
  MAX_SCORE,
  PAR,
  ROUNDS,
  ROUND_TIERS,
  ROUND_WEIGHTS,
  START_CLEAR,
  START_L,
  START_MAX_POINTS,
  START_S,
  createFlagMixer,
  differenceOf,
  lockMix,
  mixerView,
  nextRound,
  startFor,
  targetOf,
  totalOf,
  type FlagMixerState,
} from "../src/lib/game-logic/flag-mixer/engine";
import { checkFlagMixerShape } from "../src/lib/game-logic/flag-mixer/server-validate";
import { gameModule, type MixerAction } from "../src/games/flag-mixer/module";
import { codec } from "../src/games/flag-mixer/codec";
import { gradeWord, pointsTone } from "../src/games/flag-mixer/format";
import { replay } from "../src/features/play/replay";
import { getGameCopy } from "../src/lib/seo/game-copy";

let checks = 0;
function ok(value: unknown, what: string): void {
  checks += 1;
  assert.ok(value, what);
}
function same<T>(actual: T, expected: T, what: string): void {
  checks += 1;
  assert.deepStrictEqual(actual, expected, what);
}
function throws(run: () => unknown, what: string): void {
  checks += 1;
  assert.throws(run, Error, what);
}

// --- 1. the data file --------------------------------------------------------------

const file = path.join(process.cwd(), "src", "data", "flag-mixer.json");
const text = readFileSync(file, "utf8");
ok(Buffer.byteLength(text) <= 128_000, `flag-mixer.json is ${Buffer.byteLength(text)} bytes, budget 128 000`);
ok(gzipSync(text).length <= 36_000, `flag-mixer.json is ${gzipSync(text).length} bytes gzipped, budget 36 000`);
ok(!/#[0-9a-fA-F]{3}/.test(text), "no hex literal in the data file (the theme guard scans it)");
ok(mixFlags.length >= 140 && CANDIDATES.length >= 250, `the pool did not shrink: ${mixFlags.length} flags, ${CANDIDATES.length} colours`);

const BY_ISO3 = new Map(countries.map((c) => [c.iso3, c]));
const SOVEREIGN = new Set(sovereignIso3);
same(new Set(mixFlags.map((f) => f.iso3)).size, mixFlags.length, "every flag appears once");
for (const flag of mixFlags) {
  const country = BY_ISO3.get(flag.iso3);
  ok(country && SOVEREIGN.has(flag.iso3), `${flag.iso3} is a sovereign state`);
  ok(country?.displayName === flag.name && country.iso2.toLowerCase() === flag.iso2, `${flag.iso3} carries the name and code of its country record`);
  same(artProblems(flag.art, flag.palette.length), [], `${flag.iso3}: the template is plain drawing markup`);
  ok(flag.art.length <= MAX_ART, `${flag.iso3}: the template is within ${MAX_ART} characters`);
  ok(flag.palette.every((n) => Number.isInteger(n) && n >= 0 && n <= 0xffffff) && new Set(flag.palette).size === flag.palette.length, `${flag.iso3}: the palette is distinct packed colours`);
  ok(flag.slots.length > 0 && new Set(flag.slots.map((s) => s.i)).size === flag.slots.length, `${flag.iso3}: one candidate per colour`);
  const painted = paintArt(flag.art, flag.palette, flag.slots[0].i, "x-");
  ok(!/\{c\d+\}|\{p\}/.test(painted) && painted.includes("currentColor"), `${flag.iso3}: painting fills every slot and marks the mixed one`);
  for (const slot of flag.slots) {
    const packed = flag.palette[slot.i];
    ok(packed !== undefined, `${flag.iso3}: slot ${slot.i} is in the palette`);
    const lab = oklab(unpackRgb(packed ?? 0));
    ok(chromaOf(lab) >= MIN_CHROMA && lab[0] >= MIN_LIGHTNESS && lab[0] <= MAX_LIGHTNESS, `${flag.iso3} slot ${slot.i}: clearly a colour`);
    same(familyOfHue(hueOf(lab)), slot.family, `${flag.iso3} slot ${slot.i}: the colour name matches its hue`);
    ok(Number.isInteger(slot.share) && slot.share >= MIN_SHARE && slot.share <= 100, `${flag.iso3} slot ${slot.i}: covers ${slot.share} percent`);
    ok(Number.isInteger(slot.tier) && slot.tier >= 1 && slot.tier <= 5, `${flag.iso3} slot ${slot.i}: tier ${slot.tier}`);
  }
}
same(ART_WIDTH / ART_HEIGHT, 4 / 3, "templates are drawn for a 4:3 box");
ROUND_TIERS.forEach((tiers, r) => {
  const pool = new Set(CANDIDATES.filter((c) => tiers.includes(c.tier)).map((c) => c.iso3));
  // Four earlier rounds and five excluded countries (a daily board) can never empty a pool.
  ok(pool.size >= 12, `round ${r + 1} draws from ${pool.size} countries`);
});

// --- 2. colour and the score curve ---------------------------------------------------

same(hslToRgb({ h: 0, s: 100, l: 50 }), [255, 0, 0], "hsl red");
same(hslToRgb({ h: 120, s: 100, l: 25 }), [0, 128, 0], "hsl green");
same(hslToRgb({ h: 240, s: 100, l: 50 }), [0, 0, 255], "hsl blue");
same(hslToRgb({ h: 200, s: 0, l: 100 }), [255, 255, 255], "hsl white");
same(unpackRgb(packRgb([220, 20, 60])), [220, 20, 60], "packing round-trips");
same(cssRgb([220, 20, 60]), "rgb(220, 20, 60)", "colours are written as rgb()");
ok(Math.abs(distance([255, 255, 255], [0, 0, 0]) - 1) < 0.001 && distance([12, 34, 56], [12, 34, 56]) === 0, "distance runs from 0 to 1");
ok(isHsl({ h: 359, s: 100, l: 0 }) && !isHsl({ h: 360, s: 50, l: 50 }) && !isHsl({ h: 10.5, s: 50, l: 50 }) && !isHsl({ h: 10, s: -1, l: 50 }) && !isHsl({ h: 10, s: 50, l: 101 }), "a mix is three whole numbers in range");
same([pointsFor(0), pointsFor(FULL_WITHIN), pointsFor(SEVENTY_AT), pointsFor(0.19), pointsFor(ZERO_FROM), pointsFor(1)], [100, 100, 70, 35, 0, 0], "the curve's fixed points");
let previous = 100;
for (let d = 0; d <= 0.3; d += 0.0005) {
  const p = pointsFor(d);
  ok(Number.isInteger(p) && p >= 0 && p <= 100 && p <= previous, `the curve never rises (at ${d.toFixed(4)})`);
  previous = p;
}
same(MIX_FAMILIES.map((family) => hueName({ red: 0, orange: 30, yellow: 55, green: 120, blue: 220 }[family])), [...MIX_FAMILIES], "slider hues are named like the colour families");
/** The slider position nearest a colour: the rounded HSL triple or one of its neighbours. */
function bestMix(target: Rgb): Hsl {
  const centre = rgbToHsl(target);
  let best = centre;
  let bestDistance = Infinity;
  for (let dh = -1; dh <= 1; dh += 1) for (let ds = -1; ds <= 1; ds += 1) for (let dl = -1; dl <= 1; dl += 1) {
    const mix = { h: (centre.h + dh + 360) % 360, s: Math.max(0, Math.min(100, centre.s + ds)), l: Math.max(0, Math.min(100, centre.l + dl)) };
    const d = distance(hslToRgb(mix), target);
    if (d < bestDistance) {
      best = mix;
      bestDistance = d;
    }
  }
  return best;
}
for (const c of CANDIDATES) {
  const target = targetOf(c);
  same(pointsFor(distance(hslToRgb(bestMix(target)), target)), 100, `${c.iso3} slot ${c.slot}: the sliders can reach 100`);
  same(pointsFor(distance(hslToRgb(rgbToHsl(target)), target)), 100, `${c.iso3} slot ${c.slot}: the rounded slider position scores 100`);
}

// --- 3. dealing ----------------------------------------------------------------------

const BOARDS = 20_000;
let fallbacks = 0;
for (let seed = 1; seed <= BOARDS; seed += 1) {
  let calls = 0;
  const base = mulberry32(seed);
  const state = createFlagMixer(() => {
    calls += 1;
    return base();
  });
  same(calls, ROUNDS * 3, `seed ${seed}: three random numbers per round`);
  same(state.rounds.length, ROUNDS, `seed ${seed}: five rounds`);
  same(new Set(state.rounds.map((r) => r.iso3)).size, ROUNDS, `seed ${seed}: five distinct countries`);
  const families = new Map<string, number>();
  state.rounds.forEach((round, r) => {
    const candidate = CANDIDATES.find((c) => c.iso3 === round.iso3 && c.slot === round.slot);
    ok(candidate && candidate.family === round.family && ROUND_TIERS[r].includes(candidate.tier), `seed ${seed} round ${r + 1}: a candidate from the round's tiers`);
    families.set(round.family, (families.get(round.family) ?? 0) + 1);
    if (r > 0 && state.rounds[r - 1].family === round.family) fallbacks += 1;
    const target = targetOf(round);
    ok(round.start.s === START_S && round.start.l === START_L && pointsFor(distance(hslToRgb(round.start), target)) <= START_MAX_POINTS, `seed ${seed} round ${r + 1}: the opening colour scores (nearly) nothing`);
  });
  ok([...families.values()].every((n) => n <= 2), `seed ${seed}: no colour name three times`);
  if (seed <= 2000) {
    same(createFlagMixer(mulberry32(seed)), state, `seed ${seed}: the same board twice`);
    ok(JSON.stringify(createFlagMixer(mulberry32(seed + 1)).rounds) !== JSON.stringify(state.rounds), `seed ${seed}: the next seed deals another board`);
    const taken = new Set(state.rounds.map((r) => r.iso3));
    ok(createFlagMixer(mulberry32(seed), taken).rounds.every((r) => !taken.has(r.iso3)), `seed ${seed}: excluded countries stay off the board`);
  }
}
same(fallbacks, 0, "no colour name twice in a row");
same(totalOf([100, 100, 100, 100, 100]), MAX_SCORE, "five perfect flags are 600");
same(ROUND_WEIGHTS.reduce((sum, w) => sum + 100 * w, 0), MAX_SCORE, "the weights add up to the maximum");
ok(PAR === 400 && gradeWord(PAR) === "Beat par." && gradeWord(PAR - 1) === "Short of par." && gradeWord(500) === "Sharp eye.", "the read against par");
same([pointsTone(80), pointsTone(79), pointsTone(50), pointsTone(49)], ["good", "neutral", "neutral", "bad"], "the tone bands");

// --- 4. every opening colour -----------------------------------------------------------

let starts = 0;
let scoring = 0;
let maxStart = 0;
for (const c of CANDIDATES) {
  const flag = mixFlag(c.iso3);
  const target = targetOf(c);
  const others = (flag?.palette ?? []).filter((_, i) => i !== c.slot).map(unpackRgb);
  for (let hue = 0; hue < 360; hue += 1) {
    const rgb = hslToRgb(startFor(target, others, hue));
    starts += 1;
    const points = pointsFor(distance(rgb, target));
    if (points > 0) { scoring += 1; maxStart = Math.max(maxStart, points); }
    if (points > START_MAX_POINTS || others.some((other) => distance(rgb, other) < START_CLEAR)) {
      assert.fail(`${c.iso3} slot ${c.slot}, hue ${hue}: the opening colour is too close to a colour of the flag`);
    }
  }
}
checks += 1;
ok(scoring * 100 <= starts, `nearly every opening colour scores nothing (${scoring} of ${starts} score at most ${maxStart})`);

// --- 5. lock, next, total and the view ---------------------------------------------------

function play(seed: number, mixFor: (state: FlagMixerState) => Hsl): { state: FlagMixerState; log: MixerAction[] } {
  let state = gameModule.create(seed, "practice", "2026-12-21");
  const log: MixerAction[] = [];
  while (!gameModule.done(state)) {
    const mix = mixFor(state);
    const action: MixerAction = state.phase === "mixing" ? { t: "lock", h: mix.h, s: mix.s, l: mix.l } : { t: "next" };
    const next = gameModule.reduce(state, action);
    ok(next !== state, "every action of a run changes the state");
    log.push(action);
    state = next;
  }
  return { state, log };
}
for (let seed = 1; seed <= 300; seed += 1) {
  const fresh = gameModule.create(seed, "practice", "2026-12-21");
  ok(lockMix(fresh, { h: 400, s: 50, l: 50 }) === fresh && lockMix(fresh, { h: 1.5, s: 50, l: 50 }) === fresh, "a mix no slider can hold is ignored");
  ok(nextRound(fresh) === fresh, "next does nothing while mixing");
  const first = mixerView(fresh);
  ok(first.round && first.round.target === null && first.round.points === null && first.round.guess === null && first.round.difference === null, "an open round shows no target");
  ok(first.round && first.round.palette[first.round.mixSlot] === -1 && !first.round.palette.includes(packRgb(targetOf(fresh.rounds[0]))), "the view's palette leaves the target out");
  const openJson = JSON.stringify(first);
  ok(fresh.rounds.slice(1).every((round) => !openJson.includes(`"${round.iso3}"`)), "the view names no later round");
  const locked = lockMix(fresh, fresh.rounds[0].start);
  ok(locked.phase === "reveal" && locked.points[0] === 0 && lockMix(locked, { h: 0, s: 0, l: 0 }) === locked, "a lock opens the reveal and a second lock is ignored");
  const shown = mixerView(locked);
  ok(shown.round && shown.round.target === packRgb(targetOf(fresh.rounds[0])) && typeof shown.round.difference === "string", "a locked round shows its target and its sentence");
  ok(fresh.rounds.slice(1).every((round) => !JSON.stringify(shown).includes(`"${round.iso3}"`)), "the reveal names no later round");

  const perfect = play(seed, (state) => bestMix(targetOf(state.rounds[state.current])));
  same(totalOf(perfect.state.points), MAX_SCORE, `seed ${seed}: five matched flags are 600`);
  const idle = play(seed, (state) => state.rounds[state.current].start);
  ok(idle.state.points.every((p) => p !== null && p <= START_MAX_POINTS), `seed ${seed}: five untouched flags score (nearly) nothing`);
  const done = mixerView(perfect.state);
  ok(done.round === null && done.history.length === ROUNDS && done.total === MAX_SCORE && done.history[4].weight === 2, "a finished board is five history rows");
}

// --- 6. the difference in words -----------------------------------------------------------

function shade(iso3: string, family: string): Rgb {
  const flag = mixFlag(iso3);
  const slot = flag?.slots.find((s) => s.family === family);
  if (!flag || !slot) throw new Error(`no ${family} in ${iso3}`);
  return unpackRgb(flag.palette[slot.i] ?? 0);
}
function said(target: Rgb, family: (typeof MIX_FAMILIES)[number], mix: Hsl): string {
  const guess = hslToRgb(mix);
  return differenceOf(guess, target, family, pointsFor(distance(guess, target)));
}
const polandRed = shade("POL", "red");
same(said(polandRed, "red", { h: 0, s: 100, l: 50 }), "Your mix is a little lighter and a little more orange.", "pure red against Poland's red");
same(pointsFor(distance(hslToRgb({ h: 0, s: 100, l: 50 }), polandRed)), 71, "pure red against Poland's red is 71 points");
same(said(polandRed, "red", { h: 350, s: 80, l: 45 }), "Your mix is a touch darker.", "a near miss names one thing");
same(said(polandRed, "red", { h: 0, s: 0, l: 50 }), "Your mix is much duller and a touch lighter.", "grey has no hue to be off");
same(said(polandRed, "red", { h: 120, s: 60, l: 50 }), "Your mix is a different colour.", "green is a different colour");
same(said(polandRed, "red", bestMix(polandRed)), "No visible difference.", "a match says so");
// By eye: the right colour in the wrong shade keeps about half, a neighbouring colour does not.
const japanRed = shade("JPN", "red");
const japan = (mix: Hsl): number => pointsFor(distance(hslToRgb(mix), japanRed));
ok(japan({ h: 0, s: 100, l: 50 }) >= 45 && japan({ h: 0, s: 100, l: 50 }) <= 60, `pure red against Japan's deep red keeps about half: ${japan({ h: 0, s: 100, l: 50 })}`);
ok(japan({ h: 350, s: 100, l: 40 }) >= 80, `a careful deep red for Japan scores high: ${japan({ h: 350, s: 100, l: 40 })}`);
ok(japan({ h: 30, s: 100, l: 50 }) <= 20, `orange for Japan's red scores low: ${japan({ h: 30, s: 100, l: 50 })}`);
ok(pointsFor(distance(hslToRgb({ h: 120, s: 60, l: 40 }), shade("SWE", "blue"))) === 0, "green for Sweden's blue scores nothing");
same(said(shade("FRA", "blue"), "blue", { h: 240, s: 100, l: 50 }), "Your mix is much lighter and more vivid.", "pure blue against France's blue");
same(said(shade("FRA", "blue"), "blue", { h: 260, s: 100, l: 30 }), "Your mix is a little more violet and a little lighter.", "the hue is named by its neighbour");
same(said(shade("UKR", "yellow"), "yellow", { h: 60, s: 100, l: 50 }), "Your mix is lighter and a little more green.", "pure yellow against Ukraine's yellow");
const PART = "(a touch |a little |much )?(lighter|darker|more vivid|duller|more (red|pink|orange|yellow|green|blue|turquoise|violet))";
const SENTENCE = new RegExp(`^(Your mix is (a different colour|${PART}( and ${PART})?)|No visible difference|Almost the same shade)\\.$`);
let longest = 0;
for (const c of CANDIDATES) {
  const target = targetOf(c);
  for (let h = 0; h < 360; h += 24) for (const s of [0, 35, 70, 100]) for (const l of [15, 40, 60, 85]) {
    const guess = hslToRgb({ h, s, l });
    const points = pointsFor(distance(guess, target));
    const line = differenceOf(guess, target, c.family, points);
    longest = Math.max(longest, line.length);
    if (!SENTENCE.test(line)) assert.fail(`${c.iso3}: "${line}" is not one of the documented sentences`);
    if (line === "Your mix is a different colour." && points >= 30) assert.fail(`${c.iso3}: ${points} points called a different colour`);
  }
  const best = hslToRgb(bestMix(target));
  same(differenceOf(best, target, c.family, 100), "No visible difference.", `${c.iso3} slot ${c.slot}: a match has nothing to say`);
}
ok(longest <= 64, `the longest sentence is ${longest} characters`);

// --- 7. the codec ----------------------------------------------------------------------------

const sample: MixerAction[] = [{ t: "lock", h: 0, s: 100, l: 50 }, { t: "next" }, { t: "lock", h: 359, s: 0, l: 100 }, { t: "next" }];
same(codec.enc(sample), "m1l0.100.50;nl359.0.100;n", "the log reads at a glance");
same(codec.dec(codec.enc(sample)), sample, "the codec round-trips");
same(codec.dec(""), [], "an empty log is a fresh board");
same(codec.enc([]), "m1", "an empty run is the bare version tag");
for (const bad of ["~not-a-log~", "m2n", "m1x", "m1l360.50.50;", "m1l10.101.50;", "m1l10.50.101;", "m1l010.50.50;", "m1l10.50;", "m1l1.2.3", "m1l-1.2.3;", "m1l1.2.3;;", `m1${"n".repeat(79)}`]) {
  throws(() => codec.dec(bad), `the codec refuses ${bad.slice(0, 20)}`);
}
const longestLog: MixerAction[] = Array.from({ length: ROUNDS }, (): MixerAction[] => [{ t: "lock", h: 359, s: 100, l: 100 }, { t: "next" }]).flat();
same(codec.enc(longestLog).length, 72, "the longest finished log is 72 characters");
same(codec.dec(codec.enc(longestLog)), longestLog, "and it decodes");

// --- 8. replay, validator, share ----------------------------------------------------------------

for (let seed = 1; seed <= 200; seed += 1) {
  let turn = 0;
  const run = play(seed, (state) => {
    turn += 1;
    // A mixed bag: matched, untouched, and plain slider positions.
    const round = state.rounds[state.current];
    return turn % 3 === 0 ? round.start : turn % 3 === 1 ? bestMix(targetOf(round)) : { h: (seed * 37 + turn * 53) % 360, s: (seed * 7 + turn * 11) % 101, l: (seed * 13 + turn * 17) % 101 };
  });
  const log = codec.enc(run.log);
  ok(log.length <= 72, `seed ${seed}: the log is ${log.length} characters`);
  const again = replay(gameModule, seed, "practice", "2026-12-21", log);
  same(again.state, run.state, `seed ${seed}: the replay lands on the same board`);
  const ctx = { mode: "practice" as const, dateKey: "2026-12-21", startedAt: "2026-12-21T10:00:00.000Z" };
  const payload = gameModule.payload(run.state, ctx);
  same(gameModule.payload(again.state, ctx), payload, `seed ${seed}: and on the same payload`);
  same(checkFlagMixerShape(payload.scoreRaw, payload.scoreMax, payload.resultJson), null, `seed ${seed}: the validator accepts the run`);
  const json = payload.resultJson as { points: number[]; guesses: number[]; flags: string[]; total: number };
  const bumped = json.points.map((p, i) => (i === 0 ? (p + 1) % 101 : p));
  same(checkFlagMixerShape(payload.scoreRaw, payload.scoreMax, { ...json, points: bumped }), "score_mismatch", "changed points are refused");
  same(checkFlagMixerShape(payload.scoreRaw + 1, payload.scoreMax, json), "score_mismatch", "a changed score is refused");
  same(checkFlagMixerShape(payload.scoreRaw, 500, json), "invalid_result", "a changed maximum is refused");
  same(checkFlagMixerShape(payload.scoreRaw, payload.scoreMax, { ...json, flags: json.flags.map(() => json.flags[0]) }), "invalid_result", "a repeated flag is refused");
  same(checkFlagMixerShape(payload.scoreRaw, payload.scoreMax, { ...json, points: [...json.points, 0] }), "invalid_result", "a sixth round is refused");
  same(payload.scoreDisplay, `${json.total} of 600`, "the score reads N of 600");
  ok(gameModule.scoreLabel(run.state).length <= 20, "the score label fits the result card");
  const share = gameModule.share?.(run.state, { mode: "practice", dateKey: "2026-12-21", title: "Flag Mixer", rank: null }) ?? "";
  ok(share.startsWith("Countrivo Flag Mixer practice\n") && share.endsWith("\nhttps://countrivo.com/games/flag-mixer?via=share"), "the share opens with the game and ends with the link");
  ok(run.state.rounds.every((round) => !share.includes(mixFlag(round.iso3)?.name ?? "?")), "the share names no country");
  const progress = gameModule.progress(run.state);
  ok(progress.done === ROUNDS && progress.total === ROUNDS && progress.value === String(json.total), "progress counts the locked flags");
}

// --- 9. the landing copy ------------------------------------------------------------------------

const copy = getGameCopy("flag-mixer");
ok(copy && copy.faq.length === 3, "three questions for the landing");
// src/features/seo/game-landing.tsx drops a question that mentions one of these words.
const dropped = /(account|sign.in|leaderboard|reset|streak|practice)/i;
ok(copy?.faq.every((item) => !dropped.test(`${item.q} ${item.a}`)), "the landing keeps all three questions");
ok(copy?.faq.some((item) => item.a.includes(`${mixFlags.length} flags`)), `the copy states the real number of flags (${mixFlags.length})`);
ok(copy?.faq.some((item) => item.a.includes(`${MIN_SHARE} percent`)), `the copy states the real share threshold (${MIN_SHARE})`);
ok([...(copy?.about ?? []), ...(copy?.faq ?? []).flatMap((item) => [item.q, item.a])].every((line) => !/[!\u2014]/.test(line) && !/pantone/i.test(line)), "no exclamation mark, no em dash, no colour-standard brand in the copy");

console.log(`check-flag-mixer: ${mixFlags.length} flags, ${CANDIDATES.length} colours, ${BOARDS} boards, ${starts} opening colours, ${checks} assertions, clean`);
