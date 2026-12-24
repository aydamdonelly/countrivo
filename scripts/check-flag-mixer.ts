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
 *      three random numbers per round, and `exclude` keeps countries off the board; every dealt
 *      round is self-contained (name, code, template and palette of the data file's flag), and
 *      its opening colour is the pure function of the colour name, the colours that stay on
 *      screen and the seeded hue,
 *   4. every opening colour, for every candidate and every hue: it never looks at the colour
 *      to mix, keeps START_MARGIN degrees from the asked family, is worth at most
 *      START_MAX_POINTS and under 3 points on average, and cannot be taken for another colour
 *      of the same flag wherever a clear turn exists; no other colour of a flag is worth more
 *      than 40 points against the colour asked for,
 *   5. lock, next and the total behave, and the view carries nothing of a round that is not
 *      locked: no target in any spelling, no country code, no later round,
 *   6. the difference sentence is one of the documented forms, with fixed examples,
 *   7. the codec round-trips a run and refuses everything else, in both directions,
 *   8. the replay of a finished log lands on the payload the board produced, the validator
 *      accepts it and refuses tampered copies, and the share names no country under either head,
 *   9. the landing copy survives the landing's question filter and states the real number of flags,
 *  10. the colour picker of the form without JavaScript: only `#rrggbb` is taken, and the mix
 *      it locks is the colour that was picked.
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
import { ART_HEIGHT, ART_WIDTH, MAX_ART, MIN_SHARE, artProblems, paintArt, paintMask } from "../src/lib/game-logic/flag-mixer/art";
import {
  FULL_WITHIN,
  SEVENTY_AT,
  MAX_LIGHTNESS,
  MIN_CHROMA,
  MIN_LIGHTNESS,
  MIX_FAMILIES,
  ZERO_FROM,
  chromaOf,
  cssHex,
  cssRgb,
  distance,
  familyOfHue,
  hslToRgb,
  hueName,
  hueOf,
  isHsl,
  mixFromHex,
  oklab,
  packRgb,
  pointsFor,
  rgbToHsl,
  unpackRgb,
  type Hsl,
  type Rgb,
} from "../src/lib/game-logic/flag-mixer/colour";
import { CANDIDATES, ROUND_TIERS, createFlagMixer, type MixerCandidate } from "../src/lib/game-logic/flag-mixer/engine";
import {
  FAMILY_CENTRE,
  MAX_SCORE,
  PAR,
  ROUNDS,
  ROUND_WEIGHTS,
  START_CLEAR,
  START_L,
  START_MARGIN,
  START_MAX_POINTS,
  START_S,
  differenceParts,
  lockMix,
  nextRound,
  startFor,
  targetOf,
  totalOf,
  type FlagMixerState,
} from "../src/lib/game-logic/flag-mixer/rules";
import { mixerView } from "../src/lib/game-logic/flag-mixer/view";
import { checkFlagMixerShape } from "../src/lib/game-logic/flag-mixer/server-validate";
import { gameModule } from "../src/games/flag-mixer/module";
import { codec, type MixerAction } from "../src/games/flag-mixer/codec";
import { pointsTone } from "../src/games/flag-mixer/format";
import { MIX_WORDS, differenceText, familyNoun, familyWord, flagOwner, hueWord, lightWord, ownerText, verdictText, vividWord } from "../src/lib/game-logic/flag-mixer/words";
import { countryName } from "../src/i18n/countries";
import { getCountryByIso3 } from "../src/lib/data/countries";

/** A line as it is read: its no-break spaces as plain ones. */
const plain = (text: string): string => text.replace(/\u00a0/g, " ");
/** The sentence on a mix as the review prints it, in English and read plainly. */
const differenceOf = (guess: Rgb, target: Rgb, family: (typeof MIX_FAMILIES)[number], points: number): string => plain(differenceText(differenceParts(guess, target, family, points), "en"));
import { replay } from "../src/features/play/replay";
import { getGameCopy } from "../src/lib/seo/game-copy";
import { buildFlagMixerShare } from "../src/lib/share/flag-mixer";
import { shortDate } from "../src/lib/share/short-date";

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

/** The colour a candidate asks for, read from the data file (a dealt round carries its own palette). */
function colourOf(candidate: Pick<MixerCandidate, "iso3" | "slot">): Rgb {
  const packed = mixFlag(candidate.iso3)?.palette[candidate.slot];
  if (packed === undefined) throw new Error(`no colour ${candidate.slot} in ${candidate.iso3}`);
  return unpackRgb(packed);
}
/** The colours of a candidate's flag that stay on screen. */
function othersOf(candidate: Pick<MixerCandidate, "iso3" | "slot">): Rgb[] {
  return (mixFlag(candidate.iso3)?.palette ?? []).filter((_, i) => i !== candidate.slot).map(unpackRgb);
}
function hueGap(a: number, b: number): number {
  return Math.abs(((a - b + 540) % 360) - 180);
}

// --- 1. the data file --------------------------------------------------------------

const file = path.join(process.cwd(), "src", "data", "flag-mixer.json");
const text = readFileSync(file, "utf8");
ok(Buffer.byteLength(text) <= 128_000, `flag-mixer.json is ${Buffer.byteLength(text)} bytes, budget 128 000`);
ok(gzipSync(text).length <= 36_000, `flag-mixer.json is ${gzipSync(text).length} bytes gzipped, budget 36 000`);
ok(!/#[0-9a-fA-F]{3}/.test(text), "no hex literal in the data file (the theme guard scans it)");
ok(mixFlags.length >= 140 && CANDIDATES.length >= 250, `the pool did not shrink: ${mixFlags.length} flags, ${CANDIDATES.length} colours`);
// The state of Honduras flies navy blue again since January 2026, its law says turquoise. While the site's drawing keeps the
// turquoise of 2022, that is no colour to ask for; once the drawing is replaced the country belongs back in (OUTDATED in the builder).
const hondurasIsTurquoise = readFileSync(path.join(process.cwd(), "public", "flags", "hn.svg"), "utf8").includes("#18c3df");
same(mixFlag("HND") === undefined, hondurasIsTurquoise, "Honduras is asked for exactly when its drawing no longer shows the turquoise of 2022");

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
  // The stripes mask: the part to mix in one paint, everything else in another, and no colour of the flag in it.
  const mask = paintMask(flag.art, flag.palette.length, flag.slots[0].i, "x-", "white", "black");
  ok(!/\{c\d+\}|\{p\}|rgb\(|currentColor/.test(mask) && mask.includes('"white"') && (flag.palette.length === 1 || mask.includes('"black"')), `${flag.iso3}: the mask paints the part and holds no colour`);
  ok(!paintMask(flag.art, flag.palette.length, flag.slots[0].i, "x-", "white").includes('"black"'), `${flag.iso3}: by default the rest of the mask is not painted`);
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
  const target = colourOf(c);
  same(pointsFor(distance(hslToRgb(bestMix(target)), target)), 100, `${c.iso3} slot ${c.slot}: the sliders can reach 100`);
  same(pointsFor(distance(hslToRgb(rgbToHsl(target)), target)), 100, `${c.iso3} slot ${c.slot}: the rounded slider position scores 100`);
}

// --- 3. dealing ----------------------------------------------------------------------

const BOARDS = 20_000;
let fallbacks = 0;
let untouchedSum = 0;
for (let seed = 1; seed <= BOARDS; seed += 1) {
  const drawn: number[] = [];
  const base = mulberry32(seed);
  const state = createFlagMixer(() => {
    const value = base();
    drawn.push(value);
    return value;
  });
  same(drawn.length, ROUNDS * 3, `seed ${seed}: three random numbers per round`);
  same(state.rounds.length, ROUNDS, `seed ${seed}: five rounds`);
  same(new Set(state.rounds.map((r) => r.iso3)).size, ROUNDS, `seed ${seed}: five distinct countries`);
  const families = new Map<string, number>();
  state.rounds.forEach((round, r) => {
    const candidate = CANDIDATES.find((c) => c.iso3 === round.iso3 && c.slot === round.slot);
    ok(candidate && candidate.family === round.family && ROUND_TIERS[r].includes(candidate.tier), `seed ${seed} round ${r + 1}: a candidate from the round's tiers`);
    families.set(round.family, (families.get(round.family) ?? 0) + 1);
    if (r > 0 && state.rounds[r - 1].family === round.family) fallbacks += 1;
    const target = targetOf(round);
    const opening = pointsFor(distance(hslToRgb(round.start), target));
    ok(round.start.s === START_S && round.start.l === START_L && opening <= START_MAX_POINTS, `seed ${seed} round ${r + 1}: the opening colour scores (nearly) nothing`);
    untouchedSum += opening * (ROUND_WEIGHTS[r] ?? 1);
    // A dealt round is self-contained: what the data file says about its flag, and nothing to look up later.
    const flag = mixFlag(round.iso3);
    ok(flag && round.name === flag.name && round.iso2 === flag.iso2 && round.art === flag.art, `seed ${seed} round ${r + 1}: the round carries its flag's name, code and template`);
    same([...round.palette], [...(flag?.palette ?? [])], `seed ${seed} round ${r + 1}: the round carries its flag's palette`);
    same(target, colourOf(round), `seed ${seed} round ${r + 1}: the round's target is the data file's colour`);
    // The opening colour is the rule of rules.ts on the colour name, the colours that stay on
    // screen and the third random number of the round: nothing of the colour to mix goes in.
    const onScreen = round.palette.filter((_, i) => i !== round.slot).map(unpackRgb);
    same(round.start, startFor(round.family, onScreen, Math.floor((drawn[r * 3 + 2] ?? 0) * 360)), `seed ${seed} round ${r + 1}: the opening colour comes from public inputs and the seeded hue`);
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
ok(untouchedSum / BOARDS < 15, `an untouched board is worth under 15 points on average (${(untouchedSum / BOARDS).toFixed(2)})`);
same(totalOf([100, 100, 100, 100, 100]), MAX_SCORE, "five perfect flags are 600");
same(ROUND_WEIGHTS.reduce((sum, w) => sum + 100 * w, 0), MAX_SCORE, "the weights add up to the maximum");
same(PAR, 400, "the Daily target is 400");
same([pointsTone(80), pointsTone(79), pointsTone(50), pointsTone(49)], ["good", "neutral", "neutral", "bad"], "the tone bands");
// The sliders speak in words, never in percent (23 December 2026): five for how vivid a mix is, seven for how light.
same([0, 7, 8, 29, 30, 54, 55, 79, 80, 100].map((v) => vividWord(v, "en")), ["grey", "grey", "dull", "dull", "soft", "soft", "strong", "strong", "vivid", "vivid"], "the five words of vividness");
same([0, 20, 40, 70, 100].map((v) => vividWord(v, "de")), ["grau", "matt", "gedeckt", "kräftig", "leuchtend"], "and in German");
same([0, 5, 6, 24, 25, 41, 42, 58, 59, 75, 76, 93, 94, 100].map((v) => lightWord(v, "en")), ["black", "black", "very dark", "very dark", "dark", "dark", "medium", "medium", "light", "light", "pale", "pale", "white", "white"], "the seven words of lightness");
same([0, 10, 30, 50, 70, 90, 100].map((v) => lightWord(v, "de")), ["schwarz", "sehr dunkel", "dunkel", "mittel", "hell", "blass", "weiß"], "and in German");
for (let v = 0; v <= 100; v += 1) ok(!/\d|%/.test(vividWord(v, "en") + vividWord(v, "de") + lightWord(v, "en") + lightWord(v, "de")), `at ${v} a slider says a word and no number`);
for (let h = 0; h < 360; h += 1) ok(/^(red|orange|yellow|green|turquoise|blue|violet|pink)$/.test(hueWord(hueName(h), "en")) && /^(rot|orange|gelb|grün|türkis|blau|violett|pink)$/.test(hueWord(hueName(h), "de")), `hue ${h} has a colour word in both languages`);

// --- 4. every opening colour -----------------------------------------------------------

let starts = 0;
let scoring = 0;
let overTwenty = 0;
let maxStart = 0;
let startSum = 0;
let unclear = 0;
const unclearFlags = new Set<string>();
for (const c of CANDIDATES) {
  const target = colourOf(c);
  const others = othersOf(c);
  const centre = FAMILY_CENTRE[c.family];
  // No other colour of the flag is an answer: copying a neighbour scores little.
  for (const other of others) {
    const copied = pointsFor(distance(other, target));
    if (copied > 40) assert.fail(`${c.iso3} slot ${c.slot}: another colour of the flag scores ${copied} against the colour asked for`);
  }
  checks += 1;
  for (let hue = 0; hue < 360; hue += 1) {
    const start = startFor(c.family, others, hue);
    const rgb = hslToRgb(start);
    starts += 1;
    const points = pointsFor(distance(rgb, target));
    startSum += points;
    if (points > 0) { scoring += 1; maxStart = Math.max(maxStart, points); }
    if (points > 20) overTwenty += 1;
    if (points > START_MAX_POINTS) assert.fail(`${c.iso3} slot ${c.slot}, hue ${hue}: the opening colour is worth ${points} points`);
    if (start.s !== START_S || start.l !== START_L || !isHsl(start)) assert.fail(`${c.iso3} slot ${c.slot}, hue ${hue}: the opening colour is not a mid-tone the sliders can hold`);
    // The asked family's arc is never entered, whatever the flag.
    if (hueGap(start.h, centre) < START_MARGIN) assert.fail(`${c.iso3} slot ${c.slot}, hue ${hue}: the opening hue ${start.h} is within ${START_MARGIN} degrees of ${c.family}`);
    // Clear of every colour that stays on screen wherever a turn outside the arc is clear; else the clearest such turn.
    const clearOf = (h: number): number => (others.length ? Math.min(...others.map((other) => distance(hslToRgb({ h, s: START_S, l: START_L }), other))) : 1);
    const turns = Array.from({ length: 12 }, (_, i) => (hue + i * 30) % 360).filter((h) => hueGap(h, centre) >= START_MARGIN);
    if (turns.length < 4) assert.fail(`${c.iso3} slot ${c.slot}, hue ${hue}: fewer than four turns lie outside the arc`);
    const clearest = Math.max(...turns.map(clearOf));
    const clear = clearOf(start.h);
    if (clearest >= START_CLEAR) {
      if (clear < START_CLEAR) assert.fail(`${c.iso3} slot ${c.slot}, hue ${hue}: the opening colour is too close to a colour of the flag`);
      // The first clear turn, in the order the seeded hue is turned.
      if (start.h !== turns.find((h) => clearOf(h) >= START_CLEAR)) assert.fail(`${c.iso3} slot ${c.slot}, hue ${hue}: not the first clear turn`);
    } else {
      unclear += 1;
      unclearFlags.add(c.iso3);
      if (clear !== clearest) assert.fail(`${c.iso3} slot ${c.slot}, hue ${hue}: without a clear turn the clearest one opens the round`);
    }
    // Non-interference: the rule has no argument for the colour to mix, and the colours it is
    // given are the same whatever that colour is. Pair the slot with other targets and nothing moves.
    if (hue % 45 === 0) {
      const flag = mixFlag(c.iso3);
      for (const stand of [0x000000, 0xffffff, packRgb(hslToRgb({ h: (hue + 77) % 360, s: 90, l: 40 }))]) {
        const paired = (flag?.palette ?? []).map((colour, i) => (i === c.slot ? stand : colour));
        const again = startFor(c.family, paired.filter((_, i) => i !== c.slot).map(unpackRgb), hue);
        if (again.h !== start.h || again.s !== start.s || again.l !== start.l) assert.fail(`${c.iso3} slot ${c.slot}, hue ${hue}: the opening colour moved with the target`);
      }
    }
  }
}
checks += 1;
ok(startSum / starts < 3, `an opening colour is worth under 3 points on average (${(startSum / starts).toFixed(2)}, highest ${maxStart})`);
ok(scoring * 100 <= starts * 16, `at most 16 percent of the opening colours score at all (${scoring} of ${starts})`);
ok(overTwenty * 100 <= starts * 3, `at most 3 percent of the opening colours are worth more than 20 points (${overTwenty} of ${starts})`);
// One flag's blue has no clear turn outside its arc for some hues (measured: 132 deals, one flag).
ok(unclear <= 150 && unclearFlags.size <= 1, `the clearest-turn fallback stays rare: ${unclear} deals of ${unclearFlags.size} flag(s)`);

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
  const truth = targetOf(fresh.rounds[0]);
  ok(first.round && first.round.target === null && first.round.points === null && first.round.guess === null && first.round.difference === null && first.round.iso2 === null, "an open round shows no target, no outcome and no country code");
  ok(first.round && first.round.palette[first.round.mixSlot] === -1 && !first.round.palette.includes(packRgb(truth)), "the view's palette leaves the target out");
  same(Object.keys(first.round ?? {}).sort(), ["art", "difference", "doubled", "family", "guess", "index", "iso2", "mixSlot", "name", "owner", "palette", "points", "start", "target", "total", "verdict"], "a round view has the listed fields and no other");
  ok(first.history.length === 0 && first.total === 0 && first.nextView === undefined && first.phase === "mixing", "a fresh board has no history and the projector adds no next round");
  // No spelling of the colour to mix: as a number among the view's numbers, as rgb() or as hex in any of its strings.
  const strings: string[] = [];
  JSON.stringify(first, (_key, value: unknown) => {
    if (typeof value === "string") strings.push(value);
    return value;
  });
  // The numbers of a fresh open view are the colours that stay on screen and the board's own small numbers
  // (a position, 5, the opening hue and its two percentages). A dark blue packs to a small number too
  // (rgb(0, 0, 139) is 139), so the opening hue may equal it by chance; no other number may.
  const round1 = first.round;
  ok(round1 && !round1.palette.includes(packRgb(truth)) && [first.total, round1.index, round1.total, round1.mixSlot, round1.start.s, round1.start.l].every((n) => n !== packRgb(truth) || n <= 100), "no number of an open view is the packed target");
  const spelled = [cssRgb(truth), `rgb(${truth[0]},${truth[1]},${truth[2]})`, cssHex(truth), cssHex(truth).toUpperCase(), `[${truth[0]},${truth[1]},${truth[2]}]`];
  ok(strings.every((text) => spelled.every((spelling) => !text.includes(spelling))) && !/rgb\(|#[0-9a-f]{6}/i.test(first.round?.art ?? ""), "no string of an open view spells the target, and the template holds no colour at all");
  const openJson = JSON.stringify(first);
  ok(!openJson.includes('"iso3"') && fresh.rounds.every((round) => !openJson.includes(`"${round.iso3}"`)), "the view carries no country code of any round");
  ok(!openJson.includes(`/${fresh.rounds[0].iso2}.`) && !openJson.includes(`"${fresh.rounds[0].iso2}"`), "nothing in an open view addresses the flag picture");
  ok(fresh.rounds.slice(1).every((round) => !openJson.includes(JSON.stringify(round.name))), "the view names no later round");
  // The same open view for a board that differs only in the colour to mix: the view cannot depend on it.
  const twin: FlagMixerState = { ...fresh, rounds: fresh.rounds.map((round, i) => (i === 0 ? { ...round, palette: round.palette.map((colour, slot) => (slot === round.slot ? colour ^ 0x3f3f3f : colour)) } : round)) };
  same(mixerView(twin), first, "the open view does not move with the colour to mix");
  const locked = lockMix(fresh, fresh.rounds[0].start);
  const openingWorth = pointsFor(distance(hslToRgb(fresh.rounds[0].start), truth));
  ok(locked.phase === "reveal" && locked.points[0] === openingWorth && openingWorth <= START_MAX_POINTS && lockMix(locked, { h: 0, s: 0, l: 0 }) === locked, "a lock opens the reveal, an untouched lock scores what the opening is worth, and a second lock is ignored");
  const shown = mixerView(locked);
  ok(shown.round && shown.round.target === packRgb(truth) && typeof shown.round.difference === "string" && shown.round.iso2 === fresh.rounds[0].iso2 && shown.round.palette[shown.round.mixSlot] === -1, "a locked round shows its target, its sentence and its country code, and the palette still leaves the target out");
  same(shown.history, [{ iso2: fresh.rounds[0].iso2, name: fresh.rounds[0].name, family: fresh.rounds[0].family, guess: fresh.rounds[0].start, target: packRgb(truth), points: openingWorth, weight: 1, difference: shown.round?.difference ?? "", owner: shown.round?.owner ?? { lead: "", name: "" }, verdict: shown.round?.verdict ?? "" }], "the reveal's history holds the round just locked, with its sentence");
  ok(fresh.rounds.slice(1).every((round) => !JSON.stringify(shown).includes(JSON.stringify(round.name)) && !JSON.stringify(shown).includes(`"${round.iso3}"`)), "the reveal names no later round");
  const second = mixerView(nextRound(locked));
  ok(second.round && second.round.index === 1 && second.round.target === null && second.round.iso2 === null && second.round.palette[second.round.mixSlot] === -1 && second.history.length === 1, "the next round opens unlocked, with the first in its history");

  const perfect = play(seed, (state) => bestMix(targetOf(state.rounds[state.current])));
  same(totalOf(perfect.state.points), MAX_SCORE, `seed ${seed}: five matched flags are 600`);
  const idle = play(seed, (state) => state.rounds[state.current].start);
  ok(idle.state.points.every((p) => p !== null && p <= START_MAX_POINTS) && totalOf(idle.state.points) <= 5 * START_MAX_POINTS + START_MAX_POINTS, `seed ${seed}: five untouched flags score (nearly) nothing`);
  const done = mixerView(perfect.state);
  ok(done.round === null && done.history.length === ROUNDS && done.total === MAX_SCORE && done.history[4].weight === 2, "a finished board is five history rows");
  ok(done.history.every((row, i) => row.name === perfect.state.rounds[i].name && row.difference === "No visible difference." && row.verdict === "Spot on" && plain(row.owner.lead + row.owner.name).startsWith("of ") && row.points === 100), "every history row carries its flag and its sentence");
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
same(said(polandRed, "red", { h: 0, s: 100, l: 50 }), "Your mix is a little too light and a little too orange.", "pure red against Poland's red");
same(pointsFor(distance(hslToRgb({ h: 0, s: 100, l: 50 }), polandRed)), 71, "pure red against Poland's red is 71 points");
same(said(polandRed, "red", { h: 350, s: 80, l: 45 }), "Your mix is a touch too dark.", "a near miss names one thing");
same(said(polandRed, "red", { h: 0, s: 0, l: 50 }), "Your mix is much too dull and a touch too light.", "grey has no hue to be off");
same(said(polandRed, "red", { h: 120, s: 60, l: 50 }), "Your mix is a different colour.", "green is a different colour");
same(said(polandRed, "red", bestMix(polandRed)), "No visible difference.", "a match says so");
// By eye: the right colour in the wrong shade keeps about half, a neighbouring colour does not.
const japanRed = shade("JPN", "red");
const japan = (mix: Hsl): number => pointsFor(distance(hslToRgb(mix), japanRed));
ok(japan({ h: 0, s: 100, l: 50 }) >= 45 && japan({ h: 0, s: 100, l: 50 }) <= 60, `pure red against Japan's deep red keeps about half: ${japan({ h: 0, s: 100, l: 50 })}`);
ok(japan({ h: 350, s: 100, l: 40 }) >= 80, `a careful deep red for Japan scores high: ${japan({ h: 350, s: 100, l: 40 })}`);
ok(japan({ h: 30, s: 100, l: 50 }) <= 20, `orange for Japan's red scores low: ${japan({ h: 30, s: 100, l: 50 })}`);
ok(pointsFor(distance(hslToRgb({ h: 120, s: 60, l: 40 }), shade("SWE", "blue"))) === 0, "green for Sweden's blue scores nothing");
same(said(shade("FRA", "blue"), "blue", { h: 240, s: 100, l: 50 }), "Your mix is much too light and too vivid.", "pure blue against France's blue");
same(said(shade("FRA", "blue"), "blue", { h: 260, s: 100, l: 30 }), "Your mix is a little too violet and a little too light.", "the hue is named by its neighbour");
same(said(shade("UKR", "yellow"), "yellow", { h: 60, s: 100, l: 50 }), "Your mix is too light and a little too green.", "pure yellow against Ukraine's yellow");
const PART = "(a touch |a little |much )?too (light|dark|vivid|dull|red|pink|orange|yellow|green|blue|turquoise|violet)";
const TEIL = "(eine Spur |etwas |viel )?zu (hell|dunkel|kräftig|matt|rot|pink|orange|gelb|grün|blau|türkis|violett)";
const SATZ = new RegExp(`^(Deine Mischung ist (eine andere Farbe|${TEIL}( und ${TEIL})?)|Kein Unterschied zu sehen|Fast derselbe Ton)\\.$`);
const VERDICT = new RegExp(`^(A different colour|Spot on|Almost the same shade|${PART.replace("(a touch |a little |much )?too", "(A touch too|A little too|Much too|Too)")})$`);
const URTEIL = new RegExp(`^(Eine andere Farbe|Auf den Punkt|Fast derselbe Ton|${TEIL.replace("(eine Spur |etwas |viel )?zu", "(Eine Spur zu|Etwas zu|Viel zu|Zu)")})$`);
same(plain(verdictText(differenceParts(hslToRgb({ h: 0, s: 100, l: 50 }), polandRed, "red", 71), "en")), "A little too light", "the verdict of a round is its largest difference alone");
same(plain(verdictText(differenceParts(hslToRgb({ h: 0, s: 100, l: 50 }), polandRed, "red", 71), "de")), "Etwas zu hell", "and in German");
same(plain(differenceText(differenceParts(hslToRgb({ h: 0, s: 100, l: 50 }), polandRed, "red", 71), "de")), "Deine Mischung ist etwas zu hell und etwas zu orange.", "the German sentence names the same two differences");
let longestVerdict = 0;
let longestGerman = 0;
const SENTENCE = new RegExp(`^(Your mix is (a different colour|${PART}( and ${PART})?)|No visible difference|Almost the same shade)\\.$`);
let longest = 0;
for (const c of CANDIDATES) {
  const target = colourOf(c);
  for (let h = 0; h < 360; h += 24) for (const s of [0, 35, 70, 100]) for (const l of [15, 40, 60, 85]) {
    const guess = hslToRgb({ h, s, l });
    const points = pointsFor(distance(guess, target));
    const line = differenceOf(guess, target, c.family, points);
    longest = Math.max(longest, line.length);
    if (!SENTENCE.test(line)) assert.fail(`${c.iso3}: "${line}" is not one of the documented sentences`);
    const parts = differenceParts(guess, target, c.family, points);
    const satz = plain(differenceText(parts, "de")), verdict = plain(verdictText(parts, "en")), urteil = plain(verdictText(parts, "de"));
    if (!SATZ.test(satz)) assert.fail(`${c.iso3}: "${satz}" is not one of the documented German sentences`);
    if (!VERDICT.test(verdict) || !URTEIL.test(urteil)) assert.fail(`${c.iso3}: "${verdict}" or "${urteil}" is not a documented verdict`);
    // The verdict is the first thing the sentence names, so the two never disagree.
    if (parts.kind === "parts" && !line.toLowerCase().startsWith(`your mix is ${verdict.toLowerCase()}`)) assert.fail(`${c.iso3}: the verdict "${verdict}" is not the start of "${line}"`);
    if (points === 100 && parts.kind === "parts") assert.fail(`${c.iso3}: 100 points and "${verdict}"`);
    longestVerdict = Math.max(longestVerdict, verdict.length, urteil.length);
    longestGerman = Math.max(longestGerman, satz.length);
    if (line === "Your mix is a different colour." && points >= 30) assert.fail(`${c.iso3}: ${points} points called a different colour`);
  }
  const best = hslToRgb(bestMix(target));
  same(differenceOf(best, target, c.family, 100), "No visible difference.", `${c.iso3} slot ${c.slot}: a match has nothing to say`);
}
ok(longest <= 64, `the longest sentence is ${longest} characters`);
ok(longestGerman <= 66, `the longest German sentence is ${longestGerman} characters`);
ok(longestVerdict <= 24, `the longest verdict is ${longestVerdict} characters: one line of the display face on a small phone`);
// Every flag of the pool after "the flag", in both languages: the words that lead to the country and its article.
for (const iso3 of new Set(CANDIDATES.map((c) => c.iso3))) {
  const dealt = getCountryByIso3(iso3)?.displayName ?? iso3;
  const en = plain(ownerText(flagOwner("en", iso3, countryName("en", iso3, dealt)))), de = plain(ownerText(flagOwner("de", iso3, countryName("de", iso3, dealt))));
  ok(/^of (the )?[A-Z]/.test(en) && dealt !== iso3 && en.endsWith(dealt), `${iso3}: the English flag line names its country (${en})`);
  ok(/^(von [A-ZÄÖÜ]|der [A-ZÄÖÜ]|des [A-ZÄÖÜ])/.test(de) && dealt !== iso3, `${iso3}: the German flag line names its country in the right case (${de})`);
  for (const family of MIX_FAMILIES) ok(!/[!\u2014]/.test(MIX_WORDS.en.taskLine(family, en) + MIX_WORDS.de.taskLine(family, de)) && plain(MIX_WORDS.de.taskLine(family, de)) === `Misch das ${familyWord(family, "de")} in der Flagge ${de}` && plain(familyNoun(family, "en")) === `the ${familyWord(family, "en")}`, `${iso3}: the task reads as a sentence in both languages`);
}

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
// The session layer validates a move by writing it: the encoder refuses everything that is not
// exactly a next or a lock of three whole numbers in range. An unknown tag used to be written
// as a next, and numeric strings as numbers.
const JUNK: readonly unknown[] = [
  null, undefined, "n", "next", 7, [], [{ t: "next" }], {}, { t: "skip" }, { t: "" }, { t: "NEXT" }, { t: ["next"] }, { t: "lock" }, { t: "lock", h: 10, s: 50 },
  { t: "lock", h: "10", s: "50", l: "50" }, { t: "lock", h: 10.5, s: 50, l: 50 }, { t: "lock", h: Number.NaN, s: 50, l: 50 },
  { t: "lock", h: 360, s: 50, l: 50 }, { t: "lock", h: -1, s: 50, l: 50 }, { t: "lock", h: 10, s: 101, l: 50 }, { t: "lock", h: 10, s: 50, l: -1 },
  { t: "lock", h: true, s: 50, l: 50 }, { t: "lock", h: null, s: 50, l: 50 }, { t: "lock", h: Infinity, s: 50, l: 50 }, { t: "lock", h: [10], s: 50, l: 50 },
];
for (const junk of JUNK) {
  throws(() => Reflect.apply(codec.enc, codec, [[junk]]), `the encoder refuses ${JSON.stringify(junk) ?? String(junk)}`);
}
same(Reflect.apply(codec.enc, codec, [[{ t: "lock", h: 0, s: 0, l: 0 }, { t: "next" }]]), "m1l0.0.0;n", "and still writes the two real actions");
// Keys the log has no place for are not written, so a client cannot send its own points along.
same(Reflect.apply(codec.enc, codec, [[{ t: "lock", h: 10, s: 50, l: 50, points: 100, target: 255 }, { t: "next", points: 100 }]]), "m1l10.50.50;n", "extra keys of an action are dropped");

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
  const dailyShare = gameModule.share?.(run.state, { mode: "daily", dateKey: "2026-12-22", title: "Flag Mixer", rank: null }) ?? "";
  ok(dailyShare.startsWith("Countrivo Flag Mixer 22 Dec\n") && dailyShare.endsWith("\nhttps://countrivo.com/games/flag-mixer?via=share"), "a daily share carries the board's date");
  same(dailyShare.split("\n").slice(1), share.split("\n").slice(1), "the two heads differ in nothing else");
  same(share.split("\n").length, 4, "the share is four lines");
  ok(run.state.rounds.every((round) => round.name === mixFlag(round.iso3)?.name && !share.includes(round.name) && !dailyShare.includes(round.name) && !share.includes(round.iso3) && !dailyShare.includes(round.iso3)), "the share names no country");
  const progress = gameModule.progress(run.state);
  ok(progress.done === ROUNDS && progress.total === ROUNDS && progress.value === String(json.total), "progress counts the locked flags");
}

same(shortDate("2026-12-22"), "22 Dec", "the short date of a board");
same([shortDate("2026-01-05"), shortDate("practice"), shortDate("")], ["5 Jan", "", ""], "the short date drops a leading zero and refuses anything else");
const shareRounds = [{ family: "red", points: 71, weight: 1 }, { family: "blue", points: 40, weight: 2 }];
same(buildFlagMixerShare({ total: 151, max: 600, rounds: shareRounds }, "2026-12-22").split("\n").slice(0, 3), ["Countrivo Flag Mixer 22 Dec", "151 of 600", "\u{1F7E5}71 \u{1F7E6}40 x2"], "the daily share text");
same(buildFlagMixerShare({ total: 151, max: 600, practice: true, rounds: shareRounds }, "2026-12-22").split("\n")[0], "Countrivo Flag Mixer practice", "a practice board never carries a date");
same(buildFlagMixerShare({ total: 151, max: 600, rounds: shareRounds }).split("\n")[0], "Countrivo Flag Mixer practice", "nor does a share without a date");

// --- 9. the landing copy ------------------------------------------------------------------------

const copy = getGameCopy("flag-mixer");
ok(copy && copy.faq.length === 3, "three questions for the landing");
// src/features/seo/game-landing.tsx drops a question that mentions one of these words.
const dropped = /(account|sign.in|leaderboard|reset|streak|practice)/i;
ok(copy?.faq.every((item) => !dropped.test(`${item.q} ${item.a}`)), "the landing keeps all three questions");
ok(copy?.faq.some((item) => item.a.includes(`${mixFlags.length} countries`)), `the copy states the real number of flags (${mixFlags.length})`);
ok(copy?.faq.some((item) => item.a.includes(`${MIN_SHARE} percent`)), `the copy states the real share threshold (${MIN_SHARE})`);
ok([...(copy?.about ?? []), ...(copy?.faq ?? []).flatMap((item) => [item.q, item.a])].every((line) => !/[!\u2014]/.test(line) && !/pantone/i.test(line)), "no exclamation mark, no em dash, no colour-standard brand in the copy");

// --- 10. the colour picker of the form without JavaScript -------------------------------------------

for (const bad of ["red", "#fff", "#12345", "#1234567", "#12345g", "123456", " #123456", "#123456 ", "rgb(1, 2, 3)", "", null, undefined, 0x123456, 12, true, {}, [], ["#123456"], new Blob(["#123456"]), typeof File === "undefined" ? new Blob([]) : new File(["#123456"], "mix")]) {
  same(mixFromHex(bad), null, `the picker's value ${typeof bad === "string" ? JSON.stringify(bad) : Object.prototype.toString.call(bad)} is refused`);
}
same(mixFromHex("#ff0000"), { h: 0, s: 100, l: 50 }, "pure red from the picker");
same(mixFromHex("#FF0000"), { h: 0, s: 100, l: 50 }, "upper case too");
same(mixFromHex("#ffffff"), { h: 0, s: 0, l: 100 }, "white from the picker");
same(cssHex([220, 20, 60]), "#dc143c", "a colour as the picker spells it");
const pick = mulberry32(20261221);
let worstPick = 100;
for (let i = 0; i < 20_000; i += 1) {
  const picked: Rgb = [Math.floor(pick() * 256), Math.floor(pick() * 256), Math.floor(pick() * 256)];
  const mix = mixFromHex(cssHex(picked));
  if (!mix || !isHsl(mix)) assert.fail(`the picker's ${cssHex(picked)} is not a slider position`);
  worstPick = Math.min(worstPick, pointsFor(distance(hslToRgb(mix), picked)));
}
checks += 1;
ok(worstPick >= 97, `the mix locked for a picked colour is that colour (worst case ${worstPick} of 100)`);
for (const c of CANDIDATES) {
  const target = colourOf(c);
  const mix = mixFromHex(cssHex(target));
  ok(mix && pointsFor(distance(hslToRgb(mix), target)) === 100, `${c.iso3} slot ${c.slot}: the exact colour from the picker scores 100`);
}

console.log(`check-flag-mixer: ${mixFlags.length} flags, ${CANDIDATES.length} colours, ${BOARDS} boards, ${starts} opening colours, ${checks} assertions, clean`);
