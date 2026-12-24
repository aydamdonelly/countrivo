/** Run: npx tsx scripts/check-geo-wordle.ts */
import assert from "node:assert/strict";
import { countries, sovereignIso3 } from "../src/lib/data/loader";
import { mulberry32 } from "../src/lib/seeded-random";
import {
  answerPool,
  centroidFor,
  createGeoWordle,
  guessableCountries,
  guessesUsed,
  MAX_GUESSES,
  revealOutlineClue,
  rowsUsed,
  geoWordleView,
  resolveGuess,
  submitGuess,
  type GeoWordleState,
} from "../src/lib/game-logic/geo-wordle/engine";
import { normalizeCountryInput, suggestCountries } from "../src/lib/game-logic/geo-wordle/input";
import { gameModule, REJECTED } from "../src/games/geo-wordle/module";
import { codec } from "../src/games/geo-wordle/codec";

const aliases: ReadonlyArray<readonly [string, string]> = [
  ["USA", "USA"], ["U.S.", "USA"], ["u.s.a.", "USA"], ["U S A", "USA"],
  ["United States of America", "USA"], ["UK", "GBR"], ["U.K.", "GBR"],
  ["Czech Republic", "CZE"], ["Czechia", "CZE"], ["Ivory Coast", "CIV"],
  ["Côte d’Ivoire", "CIV"], ["cote d'ivoire", "CIV"], ["cote d ivoire", "CIV"],
  ["curacao", "CUW"], ["  SAO   TOME & PRINCIPE  ", "STP"], ["reunion", "REU"],
  ["Cabo Verde", "CPV"], ["Türkiye", "TUR"], ["turkiye", "TUR"],
  ["East Timor", "TLS"], ["Burma", "MMR"], ["Swaziland", "SWZ"],
  ["UAE", "ARE"], ["D.R.C.", "COD"], ["Democratic Republic of the Congo", "COD"],
  ["Congo-Kinshasa", "COD"], ["Congo-Brazzaville", "COG"],
  ["Republic of Korea", "KOR"], ["DPRK", "PRK"], ["St. Lucia", "LCA"],
];

for (const [input, iso3] of aliases) {
  assert.equal(resolveGuess(input)?.iso3, iso3, `alias resolves: ${input}`);
  assert.equal(suggestCountries(input)[0]?.iso3, iso3, `alias ranks first: ${input}`);
}

const pool = guessableCountries();
assert.equal(pool.length, 237, "countries with centroids are accepted as guesses");
for (const country of pool) {
  for (const input of [country.name, country.displayName, country.iso2, country.iso3]) {
    const normalized = normalizeCountryInput(input);
    assert.equal(resolveGuess(normalized)?.iso3, country.iso3, `exact match: ${input}`);
    assert.equal(suggestCountries(normalized)[0]?.iso3, country.iso3, `exact before partial: ${input}`);
  }
  assert(!suggestCountries(country.displayName, new Set([country.iso3])).some((c) => c.iso3 === country.iso3));
}
for (const country of countries.filter((c) => !centroidFor(c.iso3))) {
  assert.equal(resolveGuess(country.name), null, "a country without a centroid cannot consume a guess");
}

for (const input of ["", "  ", "Congo", "Korea", "United", "guin", "germa", "Atlantis", "America"]) {
  assert.equal(resolveGuess(input), null, `partial or ambiguous input never guesses automatically: ${input}`);
}
assert.deepEqual(suggestCountries("Congo").map((c) => c.iso3).sort(), ["COD", "COG"]);
assert.deepEqual(suggestCountries("Korea").map((c) => c.iso3).sort(), ["KOR", "PRK"]);
assert.equal(suggestCountries("Guinea")[0]?.iso3, "GIN");
assert.equal(suggestCountries("Niger")[0]?.iso3, "NER");
assert.equal(suggestCountries("guin").length, 4, "word-start matches include Equatorial and Papua New Guinea");
assert.equal(suggestCountries("stan").length, 5, "inside-word matches still fill the list");

for (const seed of [0,1,42,20260904,4294967295]) {
 const state=createGeoWordle(mulberry32(seed));
 assert.deepEqual(state,createGeoWordle(mulberry32(seed)), "daily draw is deterministic");
 assert(sovereignIso3.includes(state.answerIso3), "only sovereign states can be the hidden answer");
 assert.equal(geoWordleView(state).answer,null,"answer stays server-side before reveal");
 assert.equal(geoWordleView(state).answerPath,null,"target path stays server-side before reveal");
}

function fresh(answerIso3 = "FRA"): GeoWordleState {
  return { answerIso3, guesses: [], clueAt: null, phase: "playing" };
}

function guess(state: GeoWordleState, input: string): GeoWordleState {
  const country = resolveGuess(input);
  assert(country, `test country is guessable: ${input}`);
  // The field resolves a name to a brief (what the browser holds); the engine measures with the whole record.
  const whole = guessableCountries().find(c => c.iso3 === country.iso3);
  assert(whole, `the brief of ${input} is a country of the pool`);
  return submitGuess(state, whole);
}

const initial = fresh();
assert.equal(gameModule.reduce(initial, REJECTED), initial, "rejected text does not change a run");
assert.equal(gameModule.reduce(initial, { t: "guess", iso3: "ZZZ" }), initial);
const first = guess(initial, "U.S.");
assert.equal(guess(first, "United States of America"), first, "a second alias of the same country is a duplicate");
assert.equal(initial.guesses.length, 0, "submitting a guess does not mutate the previous state");

let five = first;
for (const input of ["CAN", "MEX", "BRA", "ARG"]) five = guess(five, input);
assert.equal(five.phase, "playing", "five misses leave the final guess playable");
const won = guess(five, "France");
assert.equal(won.phase, "won", "the sixth guess can still win");
assert.equal(won.guesses.length, MAX_GUESSES);
assert.equal(guessesUsed(won), 6);
assert.equal(gameModule.scoreLabel(won), "6/6");
assert.equal(won.guesses[5].distanceKm, 0);
assert.equal(won.guesses[5].proximityPct, 100);
assert.equal(won.guesses[5].band, "hit");
assert.equal(guess(won, "Germany"), won, "a won board ignores later guesses");

const lost = guess(five, "Japan");
assert.equal(lost.phase, "lost", "the sixth miss ends the run");
assert.equal(guessesUsed(lost), 6);
assert.equal(gameModule.scoreLabel(lost), "X/6");
assert.equal(guess(lost, "France"), lost, "a lost board cannot be solved with a seventh guess");
const actions = won.guesses.map(({ iso3 }) => ({ t: "guess" as const, iso3 }));
assert.deepEqual(codec.dec(codec.enc(actions)).reduce(gameModule.reduce, fresh()), won, "saved runs still replay exactly");

const northEast = guess(fresh("DEU"), "France").guesses[0];
const southWest = guess(fresh("FRA"), "Germany").guesses[0];
assert.equal(northEast.direction, "north-east", "bearing points from the guessed country toward the answer");
assert.equal(southWest.direction, "south-west", "reversing the countries reverses the direction");
assert.equal(northEast.distanceKm, southWest.distanceKm, "distance is symmetric");
assert.equal(northEast.distanceKm,0,"land neighbours have zero border distance");
assert.equal(northEast.sharedBorder,true,"neighbours are distinguished from rounded-zero distances");
assert.equal(northEast.correct,false,"a shared border is not a solved country");
assert.equal(won.guesses[5].sharedBorder,false,"the exact country uses the solved state, not neighbour feedback");
assert(northEast.bearingDeg >= 0 && northEast.bearingDeg < 360);
assert(guess(fresh("DEU"), "Poland").guesses[0].proximityPct > guess(fresh("DEU"), "Japan").guesses[0].proximityPct);

// 26 November 2026: arrows follow the flat board map, and obscure microstates never hide.
{
  const palau = submitGuess(fresh("PLW"), countries.find(c => c.iso3 === "DEU")!).guesses[0];
  assert(palau.bearingDeg > 90 && palau.bearingDeg < 180, `Germany points south-east of itself towards Palau on the map, got ${palau.bearingDeg}`);
  const hidden = new Set(answerPool().map(c => c.iso3));
  for (const iso3 of ["PLW", "NRU", "TUV", "MHL", "KIR", "VAT", "MCO", "SMR", "LIE", "KNA"]) assert(!hidden.has(iso3), `${iso3} is never the hidden country`);
  for (const iso3 of ["DEU", "BRA", "ISL", "GUY", "SGP", "MNG"]) assert(hidden.has(iso3), `${iso3} can be the hidden country`);
  assert(hidden.size >= 150, `answer pool stays broad: ${hidden.size}`);
  for (let seed = 0; seed < 400; seed++) assert(hidden.has(createGeoWordle(mulberry32(seed)).answerIso3), "every daily draw comes from the answer pool");
}
// The table redesign (23 December 2026): German names, the search frame, the story.
for (const [input, iso3] of [["Deutschland", "DEU"], ["österreich", "AUT"], ["Oesterreich", "AUT"], ["Elfenbeinküste", "CIV"], ["Vereinigte Staaten", "USA"], ["Holland", "NLD"], ["Weißrussland", "BLR"], ["Südkorea", "KOR"]] as const)
  assert.equal(resolveGuess(input)?.iso3, iso3, `a German or common name is a guess: ${input}`);
assert.deepEqual(suggestCountries("öst", new Set(), 6, "de").map(c => c.iso3).slice(0, 1), ["AUT"], "German suggestions know umlauts");
{
  const offered = suggestCountries("s", new Set(), 40, "de").map(c => c.iso3);
  assert(offered.includes("CHE") && offered.includes("ESP") && offered.includes("SWE"), "a German letter offers Schweiz, Spanien and Schweden");
  let board = submitGuess(fresh("MAR"), countries.find(c => c.iso3 === "FRA")!);
  const open = geoWordleView(board, "de");
  assert.equal(open.answer, null, "a running board carries no answer"); assert.equal(open.answerPath, null, "nor its outline");
  assert.equal(open.guesses[0].name, "Frankreich", "a German view names its guesses in German");
  assert(open.near && open.near.maxX - open.near.minX < 60 && open.near.minX > 330, "the search is framed around mainland France, not French Guiana");
  assert(!JSON.stringify({ ...open, guessPaths: null }).includes("MAR"), "nothing in a running view names the answer");
  board = submitGuess(board, countries.find(c => c.iso3 === "MAR")!);
  const done = geoWordleView(board, "de");
  assert.equal(done.near, null, "a finished board frames no search");
  assert.equal(done.answer?.name, "Marokko"); assert(done.answer?.story && done.answer.story.text.length > 40 && done.answer.story.url.startsWith("http"), "the finished view carries the story with its source");
  assert.notEqual(done.answer?.story?.text, geoWordleView(board, "en").answer?.story?.text, "the story is told in the reader's language");
}
console.log(`check-geo-wordle: ${pool.length} countries, ${aliases.length} aliases, search, seeds, replay, six-guess outcomes and bearings passed`);

const missTwo=guess(guess(fresh("BTN"),"ITA"),"KAZ");
const clued=revealOutlineClue(missTwo);
assert.equal(rowsUsed(clued),3,"outline consumes a guess row");
assert(geoWordleView(clued).clue,"clue path is revealed only after committing the clue");
assert.equal(geoWordleView(clued).clue?.viewBox,"0 0 120 120","clue is normalized and cannot expose its original map coordinates");
assert.equal(revealOutlineClue(clued),clued,"clue is available only once");
const noClue=fresh(); assert.equal(revealOutlineClue(noClue),noClue,"outline cannot be taken before two misses");
const borderExample=guess(clued,"Bangladesh").guesses.at(-1)?.distanceKm;assert(borderExample!==undefined&&borderExample>=40&&borderExample<=60,"border distance stays near 50 km rather than hundreds between centres");
assert.deepEqual(codec.dec(codec.enc([{t:"guess",iso3:"ITA"},{t:"guess",iso3:"KAZ"},{t:"clue"},{t:"guess",iso3:"BTN"}])).reduce(gameModule.reduce,fresh("BTN")),guess(clued,"BTN"),"clue log replays exactly");
