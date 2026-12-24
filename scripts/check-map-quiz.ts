/**
 * Map quiz: the engine and the maps it is played on. Run: node_modules/.bin/tsx scripts/check-map-quiz.ts
 *
 * - a run is ten different countries of its set, the same for the same seed;
 * - a right tap scores, a wrong one never does, and what was missed is asked exactly once more;
 * - a tap while an answer is shown changes nothing;
 * - every sovereign state of a continent is on its map, inside its window, and a state too small to
 *   tap has a ring; the world map asks only for outlines a finger can find.
 */
import assert from "node:assert/strict";
import { QUIZ_REGIONS } from "../src/content/quiz-regions";
import { ALL_QUIZ_TOPICS } from "../src/content/quiz-topics";
import { RING_DISC, RING_REACH, TIGHT, mapPool, pickLand, regionMap, type MapLand } from "../src/features/quiz/map-geometry";
import { scopeCountries } from "../src/lib/data/quiz";
import { MAP_ROUNDS, createMapQuiz, mapNextStep, mapScore, mapTarget, reduceMapQuiz, type MapQuizState } from "../src/lib/game-logic/map-quiz/engine";
import { mulberry32 } from "../src/lib/seeded-random";

let checks = 0;
const ok = (value: unknown, message: string) => { checks += 1; assert.ok(value, message); };

/** Plays a run; `right(index)` says whether the answer at that step is right. */
function play(state: MapQuizState, pool: readonly string[], right: (step: number) => boolean): MapQuizState {
  let step = 0;
  for (let guard = 0; guard < 100 && state.phase !== "done"; guard += 1) {
    const target = mapTarget(state);
    ok(target !== null, "a running board asks for a country");
    if (state.phase === "ask") {
      const wrong = pool.find(iso3 => iso3 !== target) ?? "";
      const tapped = reduceMapQuiz(state, { t: "tap", iso3: right(step) ? target ?? "" : wrong });
      ok(tapped.phase === (right(step) ? "right" : "wrong"), "a tap is right or wrong at once");
      ok(reduceMapQuiz(tapped, { t: "tap", iso3: target ?? "" }) === tapped, "a tap while the answer shows changes nothing");
      state = tapped; step += 1;
    } else state = reduceMapQuiz(state, { t: "next" });
  }
  ok(state.phase === "done", "a run ends");
  return state;
}

for (const region of QUIZ_REGIONS) {
  const countries = scopeCountries(region).map(country => country.iso3);
  const map = regionMap(region, countries);
  const pool = mapPool(region, countries);
  ok(pool.length >= MAP_ROUNDS, `${region}: the map holds a full run (${pool.length})`);
  ok(new Set(pool).size === pool.length, `${region}: no country twice`);
  if (region === "world") ok(map.lands.every(land => !land.small && land.d), "the world map asks only for outlines a finger can find");
  else ok(pool.length === countries.length, `${region}: every sovereign state is on the map (${pool.length} of ${countries.length})`);
  const [x, y, width, height] = map.box;
  for (const land of map.lands) {
    ok(land.cx >= x && land.cx <= x + width && land.cy >= y && land.cy <= y + height, `${region}: ${land.iso3} lies inside the window (${land.cx}, ${land.cy})`);
    ok(land.d || land.small, `${region}: ${land.iso3} has an outline or a ring`);
  }
  // No two rings on one spot: a tap could not tell them apart.
  const rings = map.lands.filter(land => land.small);
  for (const a of rings) for (const b of rings) if (a.iso3 < b.iso3) ok(Math.hypot(a.cx - b.cx, a.cy - b.cy) > 0.05, `${region}: the rings of ${a.iso3} and ${b.iso3} stand apart`);

  for (let seed = 1; seed <= 200; seed += 1) {
    const fresh = createMapQuiz(pool, mulberry32(seed));
    ok(fresh.targets.length === MAP_ROUNDS && new Set(fresh.targets).size === MAP_ROUNDS, `${region}: ten different countries`);
    ok(fresh.targets.every(iso3 => pool.includes(iso3)), `${region}: every country is of the set`);
    ok(createMapQuiz([...pool].reverse(), mulberry32(seed)).targets.join() === fresh.targets.join(), `${region}: the same seed deals the same ten, whatever the order of the set`);

    const perfect = play(fresh, pool, () => true);
    ok(mapScore(perfect) === MAP_ROUNDS && perfect.missed.length === 0 && perfect.pass === 1, "a clean run scores ten and has no second try");

    const none = play(fresh, pool, () => false);
    ok(mapScore(none) === 0 && none.missed.length === MAP_ROUNDS && none.fixed.length === 0 && none.pass === 2, "a run of misses scores nothing, and the second try is asked once");

    const mixed = play(fresh, pool, step => step % 3 !== 0 || step >= MAP_ROUNDS);
    ok(mapScore(mixed) + mixed.missed.length === MAP_ROUNDS, "every country is found or missed at the first try");
    ok(mixed.fixed.length === mixed.missed.length && mixed.fixed.every(iso3 => mixed.missed.includes(iso3)), "what is found at the second try was missed before and never scores");
    ok(mixed.hits.every(iso3 => !mixed.missed.includes(iso3)), "no country is both found and missed");
  }
  const last = createMapQuiz(pool.slice(0, 1), mulberry32(1));
  ok(last.targets.length === 1 && mapNextStep(reduceMapQuiz(last, { t: "tap", iso3: "XXX" })) === "retry", "a miss on the last country leads to the second try");
}

// Which country a tap means, on a map of one unit per pixel: a ring R at 50/50, a narrow outline N beside it, a wide one W.
const land = (iso3: string, cx: number, cy: number, small: boolean, span: number): MapLand => ({ iso3, d: small ? "" : "M0 0", cx, cy, small, span });
const lands = [land("RNG", 50, 50, true, 2), land("NAR", 62, 50, false, TIGHT - 30), land("WID", 150, 50, false, TIGHT + 60)];
ok(pickLand(lands, 50 + RING_DISC - 1, 50, 1, "NAR") === "RNG", "a tap on a ring's disc means the ring, whatever lies under it");
ok(pickLand(lands, 50 + RING_DISC + 2, 50, 1, "NAR") === "NAR", "a narrow outline that is hit itself beats the ring beside it");
ok(pickLand(lands, 50 + RING_REACH - 1, 50, 1, "WID") === "RNG", "a ring reaches a finger wide over a large neighbour");
ok(pickLand(lands, 50 - RING_REACH + 1, 50, 1, null) === "RNG", "a ring reaches a finger wide over the sea");
ok(pickLand(lands, 50 + RING_REACH + 1, 50, 1, "WID") === "WID", "past a finger's reach the outline under the finger counts");
ok(pickLand(lands, 62, 50 + RING_REACH - 2, 1, null) === "NAR", "a tap on the sea beside a narrow outline means that outline");
ok(pickLand(lands, 150, 50 + RING_REACH - 2, 1, null) === null, "a tap on the sea beside a wide outline means nothing");
ok(pickLand(lands, 52, 50, 4, "NAR") === "RNG" && pickLand(lands, 50 + RING_DISC + 2, 50, 4, "NAR") === "NAR", "zoomed in, the ring keeps its size on screen and the outline beside it gains room");
ok(pickLand(lands, 300, 300, 1, null) === null, "a tap far from everything means nothing");

ok(createMapQuiz([], mulberry32(1)).phase === "done", "an empty set is over before it starts");
const mapTopics = ALL_QUIZ_TOPICS.filter(topic => topic.kind === "map");
ok(QUIZ_REGIONS.every(region => mapTopics.some(topic => topic.scope === region)), "every set has its map quiz page");
ok(mapTopics.every(topic => topic.de.name && topic.de.metaTitle.endsWith("| Countrivo") && topic.metaTitle.endsWith("| Countrivo")), "every map quiz has its German twin and a full title");

console.log(`check-map-quiz: ${QUIZ_REGIONS.length} maps, ${checks} assertions, clean`);
