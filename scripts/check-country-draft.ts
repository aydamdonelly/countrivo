import { dateSeed } from "../src/lib/daily-seed";
import { createGame, appoint, openCountry, nextRound, scoreState, appointmentsOf } from "../src/lib/game-logic/country-draft/engine";
import { draftReviewView, draftView } from "../src/lib/game-logic/country-draft/public-view";
import { whyLine, fameOf, figureFit } from "../src/lib/game-logic/country-draft/scoring";
import { validateCountryDraftResult } from "../src/lib/game-logic/country-draft/server-validate";
import { gameModule, type CountryDraftAction } from "../src/games/country-draft/module";
import { codec } from "../src/games/country-draft/codec";
import { poolIndex, seatIndex } from "../src/lib/game-logic/country-draft/types";
import { POOL, POOL_CUTOVER_DATE, POOL_5_CUTOVER_DATE, minimumCeilingFor, poolFor, poolVersionFor } from "../src/lib/game-logic/country-draft/roster";
import { MAX_SCORE } from "../src/lib/game-logic/country-draft/tables";
import { draftBiography, draftCareerRecord, draftPool, draftPoolV3, draftPoolV4, draftPortraitCredit } from "../src/lib/data/loader";
import { careerRatings, safeCareerLine, spokenCareerLine } from "../src/lib/game-logic/country-draft/career-ratings";
import { whyLineDe } from "../src/lib/game-logic/country-draft/german";
import { applyCareerEvidence } from "../src/lib/game-logic/country-draft/career-evidence";
import { draftGermanNote } from "../src/lib/data/draft-german";
import { personNote } from "../src/lib/game-logic/country-draft/german";

let checks = 0;
let failures = 0;
function check(condition: boolean, message: string) { checks += 1; if (!condition) { failures += 1; console.error(`FAIL ${message}`); } }
const ceilings: number[] = [];
const retiredCeilings: number[] = [];
for (let day = 0; day < 120; day += 1) {
  const dateKey = new Date(Date.UTC(2026, 9, 13 + day)).toISOString().slice(0, 10);
  const seed = dateSeed(dateKey);
  let state = createGame(seed, { dateKey });
  const board = state.board;
  const countries = board.rounds.flatMap((round) => round.countries);
  check(board.rounds.length === 5, `${dateKey} five rounds`);
  check(countries.length === 15 && new Set(countries.map((c) => c.iso3)).size === 15, `${dateKey} fifteen distinct countries`);
  for (const round of board.rounds) {
    check(round.countries.length === 3, `${dateKey} three countries per round`);
    check(new Set(round.countries.map((c) => c.region)).size >= 2, `${dateKey} countries cross world regions`);
    for (const country of round.countries) {
      check(country.pool.length === 3 && country.pool.every((p) => p.portrait), `${dateKey} three portrait-ready people`);
      check(new Set(country.pool.map((p) => p.archetype)).size === 3, `${dateKey} three different career types`);
    }
  }
  check(JSON.stringify(createGame(seed, { dateKey })) === JSON.stringify(state), `${dateKey} same seed, same full board`);
  const initial = draftView(state);
  check(initial.people.length === 0 && initial.countries.length === 3, `${dateKey} unopened people absent`);
  check(initial.nextView === undefined, `${dateKey} country selection does not expose later rounds`);
  check(!JSON.stringify(initial).includes('"ceiling"') && !JSON.stringify(initial).includes('"standing"') && !JSON.stringify(initial).includes('"archetype"'), `${dateKey} public state has no solution fields`);
  check(appoint(state, 0, 0) === state, `${dateKey} cannot seat before opening country`);
  const log: CountryDraftAction[] = [];
  for (const best of board.best) {
    state = openCountry(state, best.countryIdx); log.push({ t: "open", c: best.countryIdx });
    const opened = draftView(state);
    check(opened.people.length === 3 && opened.countries.length === 0, `${dateKey} opened country exposes only its own people`);
    check(opened.nextView === undefined, `${dateKey} uncommitted people do not expose the next country selection`);
    check(openCountry(state, poolIndex((best.countryIdx + 1) % 3) ?? 0) === state, `${dateKey} country cannot change after opening`);
    check(opened.people.every((person) => !('fit' in person) && !('standing' in person) && !('archetype' in person) && !('note' in person)), `${dateKey} candidates have no score hints`);
    // The brief of the redesign shows what somebody was in one or two words. It is the role of the table (scripts/build-draft-german.mjs), never a fit, a rating or the note.
    check(opened.people.every((person) => person.role === (draftGermanNote(person.slug)?.role ?? "") && person.role.length <= 24 && !/\d/.test(person.role)), `${dateKey} a candidate shows the role of the table and nothing that scores`);
    const openedDe = draftView(state, false, true, "de");
    check(openedDe.people.every((person, index) => person.slug === opened.people[index].slug && person.role === (draftGermanNote(person.slug)?.roleDe ?? "") && person.name === (draftGermanNote(person.slug)?.nameDe ?? opened.people[index].name)), `${dateKey} the German view names the same three people, in German`);
    check(JSON.stringify(Object.keys(openedDe.people[0]).sort()) === JSON.stringify(Object.keys(opened.people[0]).sort()), `${dateKey} the German view carries the same fields as the English one`);
    state = appoint(state, best.poolIdx, best.seat); log.push({ t: "appoint", i: best.poolIdx, s: best.seat });
    check(state.phase === "seated", `${dateKey} reveal waits for explicit next`);
    check(appoint(state, best.poolIdx, best.seat) === state, `${dateKey} cannot change an appointment after reveal`);
    check(draftView(state).seats[best.seat]?.points === best.points, `${dateKey} points revealed after seating`);
    const reveal = draftView(state);
    if (state.round < 4) {
      check(reveal.nextView?.phase === "country" && reveal.nextView.round === state.round + 1, `${dateKey} revealed appointment preloads exactly one next country choice`);
      check(reveal.nextView?.people.length === 0 && reveal.nextView.country === null && reveal.nextView.review === null && reveal.nextView.nextView === undefined, `${dateKey} preview contains no unopened people, review or later preview`);
      check(reveal.nextView?.score === reveal.score && JSON.stringify(reveal.nextView.seats) === JSON.stringify(reveal.seats), `${dateKey} preview changes no confirmed score or appointment`);
      check(JSON.stringify(reveal.nextView) === JSON.stringify(draftView(nextRound(state))), `${dateKey} preview exactly matches the canonical next public projection`);
    } else check(reveal.nextView === undefined, `${dateKey} final appointment cannot preview an unconfirmed result`);
    state = nextRound(state); log.push({ t: "next" });
  }
  check(state.phase === "done", `${dateKey} fifth manual next completes`);
  const todayReview = draftReviewView(state, { mode: "daily", dateKey, today: dateKey }).review;
  check(todayReview?.rounds.length === 5 && todayReview.optimal === null && !todayReview.unlocked, `${dateKey} today's review withholds the optimum`);
  check(todayReview?.rounds.every((round) => round.passedPeople.length === 2 && round.passedPeople.every((person) => person.best === null) && round.unopenedCountries.length === 2) === true, `${dateKey} today's review shows only two passed names and unopened countries per round`);
  const pastReview = draftReviewView(state, { mode: "daily", dateKey, today: "2099-01-01" }).review;
  check(pastReview?.optimal?.score === board.ceiling && pastReview.optimal.gap === 0, `${dateKey} expired optimum is recomputed exactly from the frozen board`);
  check(pastReview?.rounds.every((round) => round.passedPeople.every((person) => person.best && person.best.points === person.best.fit + person.best.fame && Boolean(person.best.why) && person.best.source.startsWith("https://"))) === true, `${dateKey} passed-on values carry arithmetic, evidence and sources after midnight`);
  check(draftReviewView(state, { mode: "practice", dateKey, today: dateKey }).review?.optimal?.score === board.ceiling, `${dateKey} practice unlocks its own complete review`);
  check(scoreState(state).score === board.ceiling, `${dateKey} computed optimum includes country paths and bonuses`);
  check(scoreState(state).score <= MAX_SCORE, `${dateKey} score capped at 195`);
  const scored = scoreState(state);
  const picks = appointmentsOf(state);
  const expectedBonus = (picks.every((p) => p.fit >= 12) ? 8 : 0) + (new Set(picks.map((p) => p.region)).size >= 3 ? 6 : 0) + (picks.some((p) => p.era === "early") && picks.some((p) => p.era === "recent") ? 6 : 0);
  check(expectedBonus === scored.bonusTotal, `${dateKey} independent bonus arithmetic`);
  check(scored.fitTotal + scored.standingTotal + scored.bonusTotal === scored.score, `${dateKey} visible tally sums exactly`);
  const payload = gameModule.payload(state, { mode: "daily", dateKey, startedAt: "2026-10-13T00:00:00.000Z" });
  check(validateCountryDraftResult(dateKey, payload.scoreRaw, payload.resultJson).valid, `${dateKey} real payload validates`);
  check(!validateCountryDraftResult(dateKey, payload.scoreRaw + 1, payload.resultJson).valid, `${dateKey} inflated score rejected`);
  const encoded = codec.enc(log);
  check(encoded.length <= 32 && JSON.stringify(codec.dec(encoded)) === JSON.stringify(log), `${dateKey} complete log round-trips under cookie budget`);
  check(!('best' in payload.resultJson) && !('ceiling' in payload.resultJson) && !('poolNames' in payload.resultJson), `${dateKey} completed payload contains only chosen people`);
  (dateKey < POOL_CUTOVER_DATE ? retiredCeilings : ceilings).push(board.ceiling);
  check(board.ceiling >= minimumCeilingFor(dateKey), `${dateKey} best possible score stays within the pool's floor`);
}

// Practice excludes today’s fifteen countries without seed rejection or private-pool clues.
for (let sample = 0; sample < 12; sample += 1) {
  const daily = createGame(dateSeed(`practice-sample-${sample}`));
  const excluded = daily.board.rounds.flatMap((round) => round.countries.map((country) => country.iso3));
  const first = POOL.find((country) => !excluded.includes(country.iso3) && country.groups.filter((group) => group.people.some((person) => person.portrait)).length >= 3);
  const practice = createGame(sample + 10, { excludeCountries: excluded, firstCountry: first?.iso3 });
  check(practice.board.rounds.every((round) => round.countries.every((country) => !excluded.includes(country.iso3))), "practice contains none of today's fifteen countries");
  check(practice.board.rounds[0].countries.some((country) => country.iso3 === first?.iso3), "requested eligible homeland is offered first");
}

const dateKey = "2026-10-13";
const portraits = POOL.flatMap((country) => country.groups.flatMap((group) => group.people)).filter((person) => person.portrait);
check(portraits.length >= 569 && portraits.every((person) => person.fits?.length === 5 && person.fitEvidence?.length === 5), "the portrait-backed roster never shrinks below the 569 people of pool 5 (pool 4 without Israel), and every person has five sourced ratings");
check(new Set(portraits.map((person) => person.fits?.join(","))).size > 30, "actual individual careers create diverse fit vectors");
for (const person of portraits) {
  check(person.fits?.every((value) => [0, 6, 12, 18, 25].includes(value)) === true, `${person.slug} five authored fit levels`);
  check(person.fitEvidence?.every((evidence) => evidence.line.length > 0 && evidence.source.startsWith("https://")) === true, `${person.slug} every rating has source-linked evidence or an explicit source limitation`);
  check(fameOf(person) >= 4 && fameOf(person) <= 10, `${person.slug} frozen fame bounded from 4 to 10`);
  check(figureFit({ ...person, archetype: 7 }, 4) === figureFit(person, 4), `${person.slug} changing a category does not change frozen individual fit`);
  check(fameOf({ ...person, standing: 0 }) === fameOf(person), `${person.slug} changing old standing does not change frozen sitelink fame`);
}
const siemens = portraits.find((person) => person.slug === "werner-von-siemens");
const churchill = portraits.find((person) => person.slug === "winston-churchill");
const blanchett = portraits.find((person) => person.slug === "cate-blanchett");
const newton = portraits.find((person) => person.slug === "isaac-newton");
check(Boolean(siemens) && siemens?.fits?.[4] === 25 && siemens.fits?.[2] === 25, "Siemens' inventor and industrialist careers count separately");
check(Boolean(churchill) && churchill?.fits?.[2] === 25 && churchill.fitEvidence?.[2].line.includes("Chancellor of the Exchequer") === true, "Churchill's documented finance office supplies its own Purse evidence");
check(Boolean(blanchett) && blanchett?.fits?.[0] !== 25, "a film jury president is not mistaken for a national president");
check(Boolean(newton) && newton?.fits?.[0] !== 25, "Royal Society presidency is not mistaken for a head of state");
const bySlug = (slug: string) => portraits.find((person) => person.slug === slug);
for (const slug of ["shaka", "leonidas-i", "joan-of-arc"]) {
  const person = bySlug(slug);
  check(person?.fits?.[1] === 25, `${slug} documented command is not lost to an incomplete occupation list`);
  check(person?.fitEvidence?.[1].source !== person?.source && !person?.fitEvidence?.[1].line.includes("Worked as a monarch"), `${slug} military rating cites the actual career evidence`);
}
const taytuRecord = draftCareerRecord("taytu-betul");
check(Boolean(taytuRecord), "Taytu's sourced record remains available even while her homeland lacks a complete portrait-backed pool");
if (taytuRecord) check(applyCareerEvidence("taytu-betul", careerRatings(taytuRecord, { archetype: 1, primaryNote: "empress who campaigned at Adwa" })).fits[1] === 18, "Taytu's documented Adwa involvement counts without inventing a formal rank");
check(bySlug("cristiano-ronaldo")?.fits?.[3] === 12 && bySlug("cristiano-ronaldo")?.fits?.[4] === 6, "a secondary acting credit does not turn Ronaldo into a professional communicator or inventor");
check(bySlug("cristiano-ronaldo")?.fitEvidence?.[3].line.includes("football player") === true, "equally strong primary career evidence takes precedence over an incidental acting credit");
check(bySlug("zinedine-zidane")?.fits?.[0] === 6 && bySlug("zinedine-zidane")?.fits?.[3] === 12, "a goodwill appointment is not a government office or a full diplomatic career");
for (const slug of ["sigmund-freud", "chris-hadfield"]) check(bySlug(slug)?.fits?.[4] === 25, `${slug} science career is recognised alongside writing or music credits`);
for (const slug of ["juan-sebastian-elcano", "ferdinand-magellan", "vasco-da-gama"]) check(bySlug(slug)?.fits?.[4] === 18, `${slug} exploration provides a plausible discovery connection`);
for (const slug of ["john-candy", "shakira", "catherine-deneuve", "david-bowie", "rowan-atkinson", "walt-disney"]) {
  const person = bySlug(slug);
  check(Boolean(person) && person?.fitEvidence?.every(evidence => !/worked as (?:a|an) manufacturer/i.test(evidence.line)) === true, `${slug} broad producer entry never becomes a factual industrial career`);
}
const broadProducer = bySlug("shakira");
if (broadProducer) {
  const frozenEvidence = broadProducer.fitEvidence?.map((evidence, seat) => seat === 2 ? { ...evidence, line: "Worked as a manufacturer. That experience connects to finance." } : evidence);
  const frozen = { ...broadProducer, fitEvidence: frozenEvidence };
  const originalFits = [...(frozen.fits ?? [])];
  check(whyLine(frozen, 2, figureFit(frozen, 2)).includes("editorial rating"), "a previously frozen manufacturer explanation is neutralised when projected");
  check(JSON.stringify(frozen.fits) === JSON.stringify(originalFits) && figureFit(frozen, 2) === 25, "correcting a historical explanation does not rewrite its fit or score");
  check(safeCareerLine("Worked as a manufacturer. That experience connects to leadership.", 0, 12).includes("does not establish"), "stored public-view explanations have the same safe render fallback");
}
check(safeCareerLine("Served as Chancellor of the Exchequer. That experience connects to finance.", 2, 25).includes("Chancellor of the Exchequer"), "specific documented career evidence stays specific");

// A reason line never claims a connection its fit does not support, on either pool.
const OVERCLAIM = /connects to|direct match|natural match|related experience|supporting experience|main part of/i;
const UNDERCLAIM = /far from|does not establish a career|rates the connection as thin|rates it as no fit|as no fit|does not match|only a thin connection/i;
const SYSTEM_COPY = /[—!]|\p{Extended_Pictographic}/u;
let reasonLines = 0;
for (const [label, pool] of [["pool 4", POOL], ["pool 3", poolFor("2026-11-26")]] as const) {
  for (const person of pool.flatMap((country) => country.groups.flatMap((group) => group.people))) {
    for (const seat of [0, 1, 2, 3, 4] as const) {
      const fit = figureFit(person, seat);
      const line = whyLine(person, seat, fit);
      const where = `${label} ${person.slug} seat ${seat} fit ${fit}: ${line}`;
      reasonLines += 1;
      check(!SYSTEM_COPY.test(line), `${where} has no em dash, exclamation mark or emoji`);
      if (fit < 12) {
        check(!OVERCLAIM.test(line), `${where} a thin or absent fit claims no connection`);
        check(UNDERCLAIM.test(line) || /ceremonial role/.test(line), `${where} a thin or absent fit says plainly the record is far from the job`);
        check(fit === 0 ? !/as thin/.test(line) : !/no fit/.test(line), `${where} the stated fit word matches the fit`);
      } else {
        check(!UNDERCLAIM.test(line), `${where} a plausible or stronger fit is not described as far from the job`);
      }
      if (fit < 18) check(!/connects to|direct match|natural match/i.test(line), `${where} only a strong fit is said to connect to the job`);
      if (/That (?:experience|record|is not a career)/.test(line)) {
        const expected = fit >= 25 ? "direct match" : fit >= 18 ? "connects to" : fit >= 12 ? "related experience" : "far from";
        check(line.includes(expected), `${where} the generic connection sentence follows the fit band`);
      }
    }
  }
}
check(reasonLines > 5000, `every person and job on both pools has a reason line (${reasonLines})`);
// What a reader sees is the same line said by a person (24 December 2026): no word of the scoring model in it,
// and still no more and no less than the fit supports. German makes its own sentence and melts its articles.
const MODEL_WORDS = /source record|this game|editorial rating|supporting experience|secondary credit|public communication|recorded career|rates the|connects to|direct match/i;
const SAYS_LITTLE = /does not fit|barely fits|barely counts|a long way from|Nothing on record|does not show|ceremonial role/;
const SAYS_MUCH = /a lot to do with|exactly what this job asks for|main part of|still counts well/;
let spokenLines = 0;
for (const [label, pool] of [["pool 4", POOL], ["pool 3", poolFor("2026-11-26")]] as const) {
  for (const person of pool.flatMap((country) => country.groups.flatMap((group) => group.people))) {
    for (const seat of [0, 1, 2, 3, 4] as const) {
      const fit = figureFit(person, seat);
      const said = spokenCareerLine(safeCareerLine(whyLine(person, seat, fit), seat, fit), seat, fit);
      const where = `${label} ${person.slug} seat ${seat} fit ${fit}: ${said}`;
      spokenLines += 1;
      check(!MODEL_WORDS.test(said), `${where} still speaks in the words of the scoring model`);
      check(!SYSTEM_COPY.test(said) && /\.$/.test(said), `${where} is not a clean sentence`);
      if (fit < 12) check(SAYS_LITTLE.test(said) && !SAYS_MUCH.test(said), `${where} a thin or absent fit is said to be more`);
      else check(!/does not fit|barely fits|a long way from|Nothing on record/.test(said), `${where} a plausible or stronger fit is said to be far from the job`);
      if (fit < 18) check(!/a lot to do with|exactly what this job/.test(said), `${where} only a strong fit has a lot to do with the job`);
      check(fit === 0 ? !/barely/.test(said) : !/does not fit/.test(said), `${where} the stated fit matches the fit`);
      const german = whyLineDe(person, seat, fit);
      check(!/ (von|zu) dem /.test(german) && !SYSTEM_COPY.test(german), `${label} ${person.slug} seat ${seat}: ${german} has an unmelted article`);
      check(fit === 0 ? /passt es hier nicht\.$/.test(german) : fit < 12 ? /passt es hier kaum\.$/.test(german) : !/passt es hier (nicht|kaum)/.test(german), `${label} ${person.slug} seat ${seat} fit ${fit}: ${german} does not follow the fit`);
    }
  }
}
check(spokenLines === reasonLines, `every reason line has its spoken form (${spokenLines})`);
check(spokenCareerLine("The source record does not establish a career in leadership. This game rates the connection as thin.", 0, 6) === "Nothing on record points to leading a country, so it barely fits here.", "the default line of a record without a matching career is said plainly");
// Lines already stored in a board snapshot or a saved result are reworded by their fit at render time.
const storedKadare = "Served as Member of the Parliament of Albania. That experience connects to military command.";
check(safeCareerLine(storedKadare, 1, 6) === "Served as Member of the Parliament of Albania. That record is far from military command, so this game rates the connection as thin.", "a stored parliament line no longer claims a link to military command at a thin fit");
check(safeCareerLine("Worked as a poet. That experience connects to science, invention and exploration.", 4, 12).includes("not a career in science"), "a stored plausible line is reworded as related experience");
check(safeCareerLine("Worked as a novelist. Their experience also connects to finance.", 2, 0).includes("rates it as no fit"), "a stored fallback line follows a fit of zero");
check(safeCareerLine(storedKadare, 1, 18) === "Served as Member of the Parliament of Albania. That experience connects to military command.", "a strong fit keeps citing its matching career");
const shaka = bySlug("shaka");
if (shaka) {
  const frozen = { ...shaka, fits: [25, 6, 12, 18, 6], fitEvidence: shaka.fitEvidence?.map(evidence => ({ ...evidence, line: "Old board evidence" })) };
  check(figureFit(frozen, 1) === 6, "a preserved board keeps the rating it was played with after current roster corrections");
}
let edge = openCountry(createGame(dateSeed(dateKey)), 0);
edge = nextRound(appoint(edge, 0, 0));
edge = openCountry(edge, 1);
check(appoint(edge, 0, 0) === edge, "an occupied job cannot be used twice");
for (const malformed of ["u", "a9z", "o4", "o", "a00u"]) {
  let rejected = false; try { codec.dec(malformed); } catch { rejected = true; }
  check(rejected, `malformed or retired undo log ${malformed} rejected`);
}
check(poolIndex(3) === null && seatIndex(5) === null, "invalid input indices rejected");

// Pool 4 cutover: today's and tomorrow's promised boards keep pool 3 exactly.
const retiredPool = poolFor("2026-11-26");
const retiredPeople = retiredPool.flatMap((country) => country.groups.flatMap((group) => group.people));
check(draftPoolV3.v === 3 && draftPoolV4.v === 4 && draftPool.v === 5 && POOL_CUTOVER_DATE === "2026-11-27" && POOL_5_CUTOVER_DATE === "2026-12-11", "pools 3 and 4 are frozen, pool 4 starts on 27 November and pool 5 on 11 December 2026, Berlin");
check(poolFor("2026-11-25") === retiredPool && poolFor("2026-11-26") === retiredPool && poolFor("2026-11-27") === poolFor("2026-12-10") && poolFor("2026-11-27") !== POOL && poolFor("2026-12-11") === POOL && poolFor() === POOL, "dates before each cutover keep their pool, later dates and undated boards use pool 5");
check(poolFor("2026-12-10").some((country) => country.iso3 === "ISR") && !POOL.some((country) => country.iso3 === "ISR"), "pool 4 keeps the boards it promised; pool 5 leaves Israel out");
check(minimumCeilingFor("2026-11-26") === 165 && minimumCeilingFor("2026-11-27") === 170 && minimumCeilingFor("2026-12-11") === 170, "each pool keeps its ceiling bar");
check(retiredPool.length === 41 && retiredPeople.length === 482, "pool 3 keeps its 41 countries and 482 people");
check(retiredPeople.every((person) => draftCareerRecord(person.slug)?.since === undefined && draftBiography(person.slug)?.since === undefined), "pool 3 people are rated only from records that pool 3 had");
check(poolVersionFor("2026-11-26") === 6 && poolVersionFor("2026-11-27") === 7 && poolVersionFor("2026-12-10") === 7 && poolVersionFor("2026-12-11") === 8, "saved results carry the version of the pool their board came from");
for (const [dateKey, other] of [["2026-11-26", 7], ["2026-11-27", 6], ["2026-12-10", 8], ["2026-12-11", 7]] as const) {
  let run = createGame(dateSeed(dateKey), { dateKey });
  for (const best of run.board.best) run = nextRound(appoint(openCountry(run, best.countryIdx), best.poolIdx, best.seat));
  const payload = gameModule.payload(run, { mode: "daily", dateKey, startedAt: "2026-11-25T00:00:00.000Z" });
  check(validateCountryDraftResult(dateKey, payload.scoreRaw, payload.resultJson).valid, `${dateKey} result validates against its own pool`);
  check(validateCountryDraftResult(dateKey, payload.scoreRaw, { ...payload.resultJson, poolVersion: other }).reason === "outdated_board", `${dateKey} result from the other pool is rejected`);
}
for (const country of POOL) {
  check(country.groups.filter((group) => group.people.some((person) => person.portrait)).length >= 3, `${country.iso3} offers at least three dealable career types`);
  for (const person of country.groups.flatMap((group) => group.people)) {
    check(person.portrait, `${person.slug} has a portrait, biography and career record`);
    check((person.born === null || person.born <= 2008) && (person.born === null || person.died === null || person.born <= person.died), `${person.slug} plausible life years and no minors`);
    const credit = draftPortraitCredit(person.slug);
    check(Boolean(credit?.licence && credit.author && credit.url.startsWith("https://commons.wikimedia.org/wiki/File:")), `${person.slug} portrait credits a Commons file, author and licence`);
  }
}
check(!POOL.some((country) => country.groups.some((group) => group.people.some((person) => person.slug === "leopold-ii-of-belgium"))), "Leopold II is withheld when Belgium joins");
for (const slug of ["kwame-nkrumah", "margrethe-ii", "dua-lipa", "eddy-merckx", "fridtjof-nansen", "andreas-vesalius"]) check(!retiredPeople.some((person) => person.slug === slug), `${slug} correction touches no pool 3 board`);
const current = (slug: string) => POOL.flatMap((country) => country.groups.flatMap((group) => group.people)).find((person) => person.slug === slug);
check(current("ronaldo")?.portrait === true && current("ronaldo")?.biography.endsWith("Ronaldo_(Brazilian_footballer)") === true, "an ambiguous display name resolves through its Wikipedia title");
check(current("kwame-nkrumah")?.fits?.join(",") === "25,18,12,25,12", "a recorded rank without field command is not a command career");
check(current("mary-read")?.born === null && retiredPeople.find((person) => person.slug === "mary-read")?.born === 2005, "Mary Read's impossible birth year is dropped from pool 4 only");
check(current("margrethe-ii")?.fits?.[1] === 6 && current("dua-lipa")?.fits?.[4] === 12 && current("dua-lipa")?.fits?.[2] === 6, "ceremonial roles and side projects stay supporting experience");
check(current("eddy-merckx")?.fits?.[3] === 12 && current("fridtjof-nansen")?.fits?.[4] === 25 && current("andreas-vesalius")?.fits?.[4] === 25, "careers the occupation rules do not name keep their documented fit");
// A note of a frozen pool that states something wrong is told corrected, in both languages, and only for that very note.
{
  const ronaldo = { slug: "ronaldo", name: "Ronaldo", note: draftGermanNote("ronaldo")?.en ?? "" };
  check(personNote(ronaldo, "en") === "Striker and three-time world player of the year" && personNote(ronaldo, "de") === "Stürmer und dreimal Weltfußballer des Jahres", "Ronaldo was world player of the year three times, in both languages");
  check(personNote({ ...ronaldo, note: "striker of another pool" }, "en") === "Striker of another pool" && personNote({ ...ronaldo, note: "striker of another pool" }, "de") === "Striker of another pool", "a correction never replaces a note it was not written against");
  check(!/Rekordtorschütze/.test(draftGermanNote("erling-haaland")?.de ?? "") && !/[Ee]rste/.test(draftGermanNote("francisco-de-paula-santander")?.de ?? "") && !/Erster/.test(draftGermanNote("georges-lemaitre")?.de ?? ""), "no German note claims a record or a first the person does not hold");
  check(personNote({ slug: "otto-von-bismarck", name: "Otto von Bismarck", note: draftGermanNote("otto-von-bismarck")?.en ?? "" }, "en") === "Chancellor who unified Germany", "an English note without a correction is the note of the pool");
}
console.log(`Country Draft: ${checks} checks, ${failures} failures. Ceiling range ${Math.min(...ceilings)} to ${Math.max(...ceilings)} on pool 4, ${Math.min(...retiredCeilings)} to ${Math.max(...retiredCeilings)} on pool 3.`);
process.exitCode = failures ? 1 : 0;
