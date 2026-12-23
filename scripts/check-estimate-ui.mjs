// Local browser walkthrough of the estimation games (Flag Mixer and Size Up). Every server
// action POST is intercepted and answered with views built by the game's own module and the
// real projection of the session layer, so no move reaches the server and nothing is written.
// The page GETs read only.
//
// The first screen is the server's real board; its seed never reaches the client, so a reply
// for it cannot be built here. The first lock is therefore answered with the reset shape of
// the session layer: the page then shows this check's own board with the line "Practice was
// updated. Here is a fresh board.", and every later reply belongs to the board on screen.
//
// At 375x667, 390x844, 768x1024 and 1280x900, on the practice route and, once the registry
// lists the game as a daily, on the daily route:
//   the first board fits and every control is a 44 px target; the untouched button sends the
//   player to the controls; lock and reveal, with the status line a screen reader hears and
//   the place keyboard focus lands; the pending text after its quiet time; a double tap, two
//   Enters and a held Enter lock once and never skip the reveal; the next round is on screen
//   while its confirmation is held and cannot be locked yet; an aborted commit and a reply
//   that carries the first board both keep the board and retry at the right revision; a
//   closed day disables the board and offers today's; the result, its review and "One more";
//   reduced motion; and every POST was answered or aborted here.
// Once a game is a daily it can be opened from a challenge link, with the card of the score to
// beat above the board: at six sizes the action stays on the first screen there as well, while
// sizing and in the reveal, and so do an error and its retry. Captures of the check's own board
// (never the server's) at 375x667 and 1280x900 go to .check-render/estimate-ui.
// Size Up adds what its stage does: both outlines at one factor at the opening, every slider
// position inside the stage, the first country smaller only beyond the envelope, and a reveal
// in which the shape that was the guess travels to the true size and leaves the guess behind.
// Its pairs differ by up to sixteen times: "pairs" measures what the board writes and draws for every
// pair of the pool, then opens boards with the most distant ones at every size and looks at both ends
// of the slider, at the true size and at the reveal.
//
// Since the review of 22 December 2026 the check also holds what three reviews found:
//   the round that counts double wears a mark ("x2", the one of the other dailies; Size Up, where
//   every answer is a number of times, writes "2x points" where the names leave room) and moves
//   nothing (the sliders and the action of round five stand where round four's stood); Size Up has its own word
//   for a round, and a guess that lies on the true outline is drawn without the paper line under
//   its dashes; in practice "One more" stands before the leaderboard block, and focus goes to the
//   first slider of a fresh board;
//   keys     a whole board with the keyboard alone, and a result that takes the focus without a ring;
//   short    the sizes a phone browser leaves with its bars showing, a zoomed window and a phone on
//            its side, with and without the challenge card: the action on the first screen where the
//            board fits, nothing over a slider anywhere, the action under the sliders and not on them;
//   fingers  real touch input: a finger that goes up or down the page over a slider scrolls and
//            changes nothing, a word of a caption takes no press, a tap and a sideways drag set the value;
//   forced   forced colours (a Windows contrast theme): the drawing, the tracks and the two colours of
//            a reveal are still there, and what was a shadow is a line.
// ESTIMATE_UI_ONLY=<part>[,<part>] runs some parts only (walk, keys, pairs, short, fingers, forced,
// challenge) and ESTIMATE_UI_GAMES=<slug> one game only, for work on one of them. Such a run says so
// in its last line and is no pass of this check.
//
// Run against the guarded local server:
//   PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs node --import tsx scripts/check-estimate-ui.mjs
import assert from 'node:assert/strict';
import Module, { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

process.env.COUNTRIVO_GAME_SECRET ??= 'offline-fixture-secret-0123456789abcdef';
const require = createRequire(import.meta.url);
const load = Module._load;
Module._load = function (name, parent, main) { return name === 'server-only' ? {} : load.call(this, name, parent, main); };
const { gameModule: mixerModule } = require('../src/games/flag-mixer/module.ts');
const { flagMixerSessionView } = require('../src/server/estimate-sessions.ts');
const { roundWord } = require('../src/games/estimate-views.ts');
const { targetOf } = require('../src/lib/game-logic/flag-mixer/rules.ts');
const { rgbToHsl } = require('../src/lib/game-logic/flag-mixer/colour.ts');
const { gameModule: sizeModule } = require('../src/games/size-up/module.ts');
const { sizeUpSessionView } = require('../src/server/estimate-sessions.ts');
const sizeRules = require('../src/lib/game-logic/size-up/rules.ts');
const { NEAR_POINTS, doubledMark, sizeWord, pointsTone: sizeTone } = require('../src/games/size-up/format.ts');
/** One press of "Smaller" or "Larger", in slider steps (src/games/size-up/board.tsx). */
const PRESS_STEPS = 5;
const { REFERENCE_ISO3, pairable, sizeUpPool, trueSide } = require('../src/lib/game-logic/size-up/engine.ts');
const { getTodayDateKey } = require('../src/lib/daily-seed.ts');
Module._load = load;

const base = process.env.COUNTRIVO_QA_BASE ?? 'http://localhost:3000';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('This check is local only.');
if (!process.env.PLAYWRIGHT_MODULE) throw new Error('Set PLAYWRIGHT_MODULE to an installed playwright-core/index.mjs.');
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const origin = new URL(base).origin;
const day = getTodayDateKey();
const root = fileURLToPath(new URL('..', import.meta.url));
const registry = JSON.parse(readFileSync(`${root}src/data/game-registry.json`, 'utf8'));
const noticeSource = readFileSync(`${root}src/features/play/session-notice.tsx`, 'utf8');
/** The quiet time before a pending line, when the notice has one. */
const quiet = /PENDING_LABEL_DELAY_MS\s*=\s*(\d+)/.exec(noticeSource);
const resultPanelSource = readFileSync(`${root}src/ui/result-panel.tsx`, 'utf8');

let checks = 0;
const check = (value, label) => { assert.ok(value, label); checks++; };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const plain = (value) => JSON.parse(JSON.stringify(value));
/** True once the page meets the test, false after three seconds: a state that never comes fails as a named check, not as a timeout. */
/** Waits until something is so, and says whether it came to be. The time is a machine's under load, not a player's: how soon a board answers is asserted where it matters. */
async function settles(page, test, arg) { try { await page.waitForFunction(test, arg, { timeout: 15_000 }); return true; } catch { return false; } }
/** Runs over a list a few at a time: a page each for every size at once would starve all of them. */
async function inLanes(list, run, lanes = 3) {
  const waiting = [...list];
  await Promise.all(Array.from({ length: lanes }, async () => { while (waiting.length) await run(waiting.shift()); }));
}

// ── the wire ─────────────────────────────────────────────────────────────────────────────
// A string that starts with a dollar sign is a reference in the action answer format; real text is written with the dollar doubled.
function respond(route, value) {
  const row = value === undefined ? '"$undefined"' : JSON.stringify(value, (_key, item) => (typeof item === 'string' && item.startsWith('$') ? `$${item}` : item));
  return route.fulfill({ status: 200, contentType: 'text/x-component', body: `0:{"a":"$@1","f":""}\n1:${row}\n` });
}

/** The exported name of a server action id, from the manifests of the build the server runs (the ids change with every build). */
const manifests = [`${root}.next/dev/server/server-reference-manifest.json`, `${root}.next/server/server-reference-manifest.json`];
const names = new Map();
let stamp = '';
function actionName(id) {
  if (names.has(id)) return names.get(id);
  const now = manifests.map((file) => (existsSync(file) ? `${statSync(file).mtimeMs}:${statSync(file).size}` : 'missing')).join('|');
  if (now !== stamp) {
    stamp = now;
    for (const file of manifests) {
      if (!existsSync(file)) continue;
      const manifest = JSON.parse(readFileSync(file, 'utf8'));
      for (const group of [manifest.node, manifest.edge]) for (const [key, entry] of Object.entries(group ?? {})) names.set(key, entry.exportedName ?? null);
    }
  }
  return names.get(id) ?? null;
}

const isUsageBatch = (args) => Array.isArray(args) && args.length === 1 && Array.isArray(args[0]) && args[0].length > 0 && args[0].every((event) => event && typeof event === 'object' && typeof event.id === 'string' && typeof event.event === 'string');

/**
 * An in-memory session that answers like the real actions. `plan` holds one directive for each
 * coming commit: { delay }, { gate } (a promise the test resolves), { abort }, { lost }, { closed }.
 */
function responder(game, mode, seed = game.seed ?? 73) {
  let state = game.module.create(seed, mode, day);
  let first = plain(game.project(state));
  let revision = 0;
  let adopted = false;
  const posts = [];
  const commits = [];
  const plan = [];
  const view = () => plain(game.project(state));
  function run() {
    const payload = game.module.payload(state, { mode, dateKey: day, startedAt: new Date(Date.now() - 90_000).toISOString() });
    const daily = mode === 'daily';
    // As `mapAnonymousRun` does: a practice run stands under the game's own daily board once the registry lists one, under Country Draft's before.
    const boardSlug = daily || registry.find((item) => item.slug === game.slug).availableModes.includes('daily') ? game.slug : 'country-draft';
    const entry = (index, sort, rank) => ({ runId: 100 + index, displayName: ['Atlas Player', 'River Okafor', 'Mara'][index], scoreDisplay: `${sort} of ${payload.scoreMax}`, scoreSortValue: sort, rank });
    return {
      id: 900000777, gameSlug: game.slug, mode, dailyDate: daily ? day : null, displayName: 'guest-35a4e901',
      scoreRaw: payload.scoreRaw, scoreMax: payload.scoreMax, scoreDisplay: payload.scoreDisplay, scoreSortValue: payload.scoreSortValue, scoreNormalized: payload.scoreRaw / payload.scoreMax,
      rankDaily: daily ? 2 : null, percentile: null, isPersonalBest: false, resultJson: payload.resultJson, completedAt: new Date().toISOString(), placeCountry: null, moderationHidden: false,
      dailyNameCount: 4, challengeUrl: daily ? 'https://countrivo.com/challenge/qa-fixture-900000777' : undefined,
      leaderboard: { available: true, playerCount: daily ? 4 : 3, gameSlug: boardSlug, dateKey: day, gapBeforeYou: false,
        entries: daily ? [entry(0, payload.scoreMax, 1), entry(1, 0, 3), entry(2, 0, 4)] : [entry(0, 171, 1), entry(1, 164, 2), entry(2, 158, 3)] },
    };
  }
  async function commit(route, record, input) {
    const directive = plan.shift() ?? {};
    Object.assign(record, { action: input?.action, revision: input?.revision, token: input?.sessionToken });
    commits.push(record);
    if (directive.gate) await directive.gate;
    if (directive.delay) await sleep(directive.delay);
    if (directive.abort) { record.outcome = 'aborted'; return route.abort('failed'); }
    record.outcome = 'answered';
    // Two failure replies of the session layer carry the first open view at revision 0 and the token that was sent.
    const firstBoard = { success: false, view: plain(first), sessionToken: input?.sessionToken ?? 'fixture', revision: 0 };
    if (directive.closed) return respond(route, { ...firstBoard, closed: true, error: "This daily board has closed. Play today's board." });
    if (directive.lost) return respond(route, { ...firstBoard, error: "Couldn't save this move. Try again." });
    if (!adopted) {
      adopted = true;
      record.reset = true;
      return respond(route, { success: false, reset: true, view: view(), sessionToken: 'fixture', revision: 0, error: 'Practice roster updated. A fresh draft is ready.' });
    }
    // A request at another revision is stale: the committed state comes back.
    if (input?.revision !== revision) { record.stale = true; return respond(route, { success: true, view: view(), sessionToken: 'fixture', revision }); }
    let decoded;
    try { decoded = game.module.codec.dec(game.module.codec.enc([input.action])); } catch { decoded = []; }
    const next = decoded.length === 1 ? game.module.reduce(state, decoded[0]) : state;
    if (next === state) { record.refused = true; return respond(route, { success: false, view: view(), sessionToken: 'fixture', revision, error: 'Choose a valid move.' }); }
    state = next;
    revision += 1;
    record.applied = true;
    const answer = { success: true, view: view(), sessionToken: 'fixture', revision };
    if (game.module.done(state)) { const saved = run(); answer.run = saved; answer.publishedName = saved.displayName; }
    return respond(route, answer);
  }
  async function handler(route) {
    const request = route.request();
    let url;
    try { url = new URL(request.url()); } catch { return route.abort('blockedbyclient'); }
    if (url.origin !== origin) return route.abort('blockedbyclient');
    if (request.method() === 'GET' || request.method() === 'HEAD') return route.continue();
    // Everything below is a write attempt. It is answered here and never reaches the server.
    const id = request.headers()['next-action'] ?? null;
    let args = null;
    try { const parsed = JSON.parse(request.postData() ?? 'null'); if (Array.isArray(parsed)) args = parsed; } catch { /* Not an action call. */ }
    const name = id ? actionName(id) : null;
    const record = { n: posts.length + 1, name, outcome: 'pending' };
    posts.push(record);
    try {
      if (name === game.actions.commit) return await commit(route, record, args?.[0]);
      record.outcome = 'answered';
      if (name === 'recordUsageBatch' || (!name && isUsageBatch(args))) return await respond(route, true);
      if (name === game.actions.start) {
        seed += 1;
        state = game.module.create(seed, mode, day);
        first = plain(game.project(state));
        revision = 0;
        adopted = true;
        record.started = true;
        return await respond(route, { success: true, view: view(), sessionToken: 'fixture', revision: 0 });
      }
      switch (name) {
        case 'refreshResultStanding': return await respond(route, run());
        case 'getLeaderboardPlaces': return await respond(route, [{ iso3: 'DEU', name: 'Germany' }, { iso3: 'JPN', name: 'Japan' }]);
        case 'getAnonymousLeaderboard': return await respond(route, []);
        case 'loadFeedbackBoard': return await respond(route, { success: true, items: [], nextBeforeId: null });
        case 'fetchDailyMetas': return await respond(route, {});
        case 'getDailySummary': return await respond(route, { playerCount: 4, avgScore: 300, topScoreRaw: 600, topScoreDisplay: '600 of 600' });
        default: record.unknown = true; return await route.fulfill({ status: 204, body: '' });
      }
    } catch { /* The page went away while an answer was held. */ }
  }
  return { handler, posts, commits, plan, state: () => state, view, revision: () => revision, first: () => first };
}

// ── what a game brings to the walkthrough ────────────────────────────────────────────────────
const flagMixer = {
  slug: 'flag-mixer',
  module: mixerModule,
  project: flagMixerSessionView,
  actions: { commit: 'commitFlagMixerSession', start: 'startFlagMixerPractice' },
  max: 600,
  board: '.fm',
  cta: '.fm-cta',
  /** The rows a player presses or drags: each one is a touch target of its own. */
  rows: '.fm-row',
  ranges: '.fm-range',
  untouched: 'Mix the colour first',
  /** The mark of the round that counts double, the block that asks for the mix, and what the open round says to a screen reader. */
  chip: '.fm-multiplier',
  mark: () => '×2',
  controls: '.fm-controls',
  task: (round) => `Flag ${round.index + 1} of ${round.total}. Mix the ${round.family} in the flag of ${round.name}.`,
  pending: { lock: 'Checking your mix…', next: 'Opening the next flag…', result: 'Opening your result…' },
  reviewRows: '.rrow.fm-review',
  /** The round of a view in the words the board shows. */
  shownName: (view) => view.round.name,
  nameOnBoard: (page) => page.locator('.fm-country').innerText(),
  /** The phase of the board, or null when no board is on screen (read without waiting, so a board that vanished fails a named check). */
  phaseOf: (page) => page.evaluate(() => document.querySelector('.fm')?.getAttribute('data-phase') ?? null),
  open: 'mixing',
  /** What the board says to a screen reader for a reveal: one text. */
  revealStatus(view) {
    const round = view.round, weight = round.doubled ? 2 : 1;
    return `${roundWord(round.points)}. ${round.points * weight} of ${100 * weight}. ${round.difference}`;
  },
  /** The positions of every control, to tell that a board kept them. */
  positions: (page) => page.locator('.fm-range').evaluateAll((inputs) => inputs.map((input) => Number(input.value))),
  /** Makes the open round lockable with the keyboard and leaves focus on a slider. */
  async touch(page, steps = 3) {
    const hue = page.locator('.fm-range').first();
    await hue.focus();
    const back = Number(await hue.inputValue()) > 300;
    for (let i = 0; i < steps; i++) await page.keyboard.press(back ? 'ArrowLeft' : 'ArrowRight');
  },
  /** Puts the controls close to the answer of the open round, with a press on each row. The board is this check's own, so it knows the answer. */
  async aim(page, state) {
    const target = rgbToHsl(targetOf(state.rounds[state.current]));
    const at = [((target.h - 300 + 360) % 360) / 359, target.s / 100, target.l / 100];
    for (const [index, ratio] of at.entries()) {
      const track = await page.locator('.fm-row').nth(index).locator('.fm-track').boundingBox();
      // A press on the thumb would take hold of it and move nothing: a first press at the far end brings it out of the way.
      for (const to of [ratio > 0.5 ? 0 : 1, ratio]) await page.mouse.click(track.x + Math.max(1, Math.min(track.width - 1, to * track.width)), track.y + track.height / 2);
    }
  },
  /** The game's own first-board behaviour: the stripes, the signpost button and the keys. */
  async firstBoard(page, what) {
    const lead = await page.locator('.fm-lead').evaluate((node) => ({ bold: node.querySelector('b')?.textContent ?? '', text: node.textContent }));
    check(['red', 'orange', 'yellow', 'green', 'blue'].includes(lead.bold) && lead.text === `Mix the ${lead.bold} in the flag of`, `${what}: the prompt holds the colour word in bold (${lead.text})`);
    const stripes = await page.evaluate(() => { const layer = document.querySelector('.fm-stage .fm-art-hatch'); return { stage: document.querySelector('.fm-stage')?.getAttribute('data-hatch'), hidden: layer?.getAttribute('aria-hidden'), opacity: layer ? Number(getComputedStyle(layer).opacity) : 0 }; });
    check(stripes.stage === 'on' && stripes.hidden === 'true' && stripes.opacity > 0.3, `${what}: the part to mix is striped and the stripes layer is hidden from assistive technology (${JSON.stringify(stripes)})`);
    check((await page.locator('.fm-yours').innerText()) === 'The striped part is yours.', `${what}: the stripes are explained`);
    // Where the three sliders and the action stand while the round is untouched: they must not move when the line over them empties.
    const stand = () => page.evaluate(() => [...document.querySelectorAll('.fm-row'), document.querySelector('.fm-cta')].map((node) => Math.round(node.getBoundingClientRect().top * 10) / 10));
    const untouched = await stand();
    const button = page.locator('.fm-cta');
    check((await button.innerText()) === 'Mix the colour first' && (await button.getAttribute('aria-disabled')) === 'true' && !(await off(button)), `${what}: the button reads "Mix the colour first", aria-disabled and still pressable`);
    await press(page, button);
    check(await page.evaluate(() => document.activeElement === document.querySelector('.fm-range')), `${what}: pressing it puts focus on the hue slider`);
    check((await page.locator('.fm-stage').getAttribute('data-hatch')) === 'on' && (await button.innerText()) === 'Mix the colour first', `${what}: and locks nothing`);
    // The press was a pointer's, so the slider has the focus without the ring a keyboard would give it: the thumb wears one all the same, as in Size Up.
    const ring = await page.evaluate(() => { const thumb = document.querySelector('.fm-hue .fm-thumb'); return { asked: document.querySelector('.fm-controls').hasAttribute('data-asked'), keyboard: document.querySelector('.fm-range').matches(':focus-visible'), shadow: getComputedStyle(thumb).boxShadow, outline: getComputedStyle(thumb).outlineStyle }; });
    check(ring.asked && (ring.shadow !== 'none' || ring.outline !== 'none'), `${what}: and the hue thumb wears a ring that shows where the hand goes (${JSON.stringify(ring)})`);
    const hue = page.locator('.fm-range').first();
    const before = Number(await hue.inputValue());
    const back = before > 300;
    await page.keyboard.press(back ? 'ArrowLeft' : 'ArrowRight');
    const one = Number(await hue.inputValue());
    check(one - before === (back ? -1 : 1), `${what}: an arrow key moves the hue by 1 (${before} to ${one})`);
    await page.keyboard.press(back ? 'Shift+ArrowLeft' : 'Shift+ArrowRight');
    const ten = Number(await hue.inputValue());
    check(ten - one === (back ? -10 : 10), `${what}: Shift with an arrow moves it by 10 (${one} to ${ten})`);
    check(await settles(page, () => !document.querySelector('.fm-art-hatch') && document.querySelector('.fm-stage')?.getAttribute('data-hatch') === 'off'), `${what}: after the first change the stripes are gone`);
    check((await button.innerText()) === 'Lock in' && (await button.getAttribute('aria-disabled')) === null && (await page.locator('.fm-yours').innerText()) === '', `${what}: and the button reads "Lock in"`);
    check(!(await page.locator('.fm-controls').evaluate((node) => node.hasAttribute('data-asked'))), `${what}: and the ring of the press is no longer asked for once a slider moved`);
    await settles(page, () => !document.querySelector('.fm-controls.fm-nudge'));
    const moved = await stand();
    check(untouched.length === 4 && JSON.stringify(moved) === JSON.stringify(untouched), `${what}: the sliders and the action stand where they stood before the first change (${untouched.join(', ')} to ${moved.join(', ')})`);
    check((await page.locator('.fm-keys').evaluate((node) => node.textContent)) === 'Arrows mix, Shift for steps of ten, Enter locks', `${what}: the line about the keys says what they do`);
  },
  /** The reveal as the board draws it, against the view the session answered with. */
  async reveal(page, view, what) {
    const round = view.round, weight = round.doubled ? 2 : 1;
    check(await settles(page, (expected) => document.querySelector('.fm-pts .cu-live')?.textContent === String(expected), round.points * weight), `${what}: the points count up to the engine's ${round.points * weight}`);
    const shown = await page.evaluate(() => ({
      flags: document.querySelectorAll('.fm-pair .fm-art').length, captions: [...document.querySelectorAll('.fm-pair figcaption')].map((node) => node.textContent),
      seam: [...document.querySelectorAll('.fm-seam i')].map((node) => getComputedStyle(node).backgroundColor), word: document.querySelector('.fm-word')?.textContent,
      of: document.querySelector('.fm-of')?.textContent, sentence: document.querySelector('.fm-diff')?.textContent, lead: document.querySelector('.fm-lead')?.textContent,
      outHidden: document.querySelector('.fm-out')?.getAttribute('aria-hidden'), sliders: document.querySelectorAll('.fm-range').length,
    }));
    check(shown.flags === 2 && shown.captions.join('|') === 'Your mix|The flag' && shown.seam.length === 2 && shown.lead === 'The flag of', `${what}: both flags side by side and the two colours touching (${JSON.stringify(shown.captions)})`);
    check(shown.word === roundWord(round.points) && shown.of === `of ${100 * weight}` && shown.sentence === round.difference && shown.sentence.endsWith('.'), `${what}: the word, the points and the sentence of the view (${shown.word}, ${shown.of}, ${shown.sentence})`);
    check(shown.sliders === 0 && shown.outHidden === 'true', `${what}: the sliders are gone and the counting number is hidden from a screen reader`);
  },
  /** One review row of the result against the history row it shows. */
  async reviewRow(row, entry, what) {
    const shown = await row.evaluate((node) => ({ name: node.querySelector('.nm')?.firstChild?.textContent, family: node.querySelector('.nm small')?.textContent, swatches: [...node.querySelectorAll('.fm-swatch i')].map((item) => getComputedStyle(item).backgroundColor), points: node.querySelector('.fm-rowpts')?.textContent?.trim(), sentence: node.querySelector('.fm-rowdiff')?.textContent }));
    check(shown.name === entry.name && shown.family === `the ${entry.family}` && shown.swatches.length === 2 && shown.swatches[0] !== '' && shown.points === `${entry.points * entry.weight} of ${100 * entry.weight}` && shown.sentence === entry.difference, `${what}: the row shows the mix, the true shade and the points (${JSON.stringify(shown)})`);
  },
};

// ── Size Up ──────────────────────────────────────────────────────────────────────────────────
/** The stage as it is drawn right now: the box of the stage and, for every shape, its transform as written and its box on screen. */
const stageOf = (page) => page.evaluate(() => {
  const edge = (node) => { const rect = node.getBoundingClientRect(); return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width }; };
  const part = (selector) => [...document.querySelectorAll(`.su ${selector}`)].map((node) => ({ transform: node.style.transform, scale: /scale\(([^)]+)\)/.exec(node.style.transform)?.[1] ?? null, ...edge(node) }));
  return { stage: edge(document.querySelector('.su .su-stage')), ref: part('.su-ref')[0], guess: part('.su-guess')[0], ghosts: part('.su-ghost') };
});
const insideStage = (drawn) => [drawn.ref, drawn.guess, ...drawn.ghosts].every((shape) => shape.width > 0 && shape.left >= drawn.stage.left - 1.5 && shape.right <= drawn.stage.right + 1.5 && shape.top >= drawn.stage.top - 1.5 && shape.bottom <= drawn.stage.bottom + 1.5);
/** A scale factor as the stage writes it (five decimals) against the number the rules give. */
const sameScale = (written, k) => written !== null && Math.abs(Number(written) - Number(k.toFixed(5))) < 1e-6;
/** Sets the slider the way a drag does: the input's own value, then the event React listens to. */
const setStep = (page, value) => page.evaluate((to) => {
  const input = document.querySelector('.su-range input');
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, String(to));
  input.dispatchEvent(new Event('input', { bubbles: true }));
}, value);
const stepOf = (page) => page.locator('.su-range input').evaluate((input) => Number(input.value));

const sizeUp = {
  slug: 'size-up',
  module: sizeModule,
  project: sizeUpSessionView,
  actions: { commit: 'commitSizeUpSession', start: 'startSizeUpPractice' },
  // The board this check answers with. Its first pair has a true size beyond the envelope (Myanmar is 2.8 times the
  // United Kingdom, step 59), so its reveal pulls the view back, and a fact that takes two lines on the smallest phone.
  // Then two pairs with a far smaller country (an eighth and a seventh), where the view moves in, one with a larger one
  // (three times), and a last pair with a smaller one whose names leave room for the words of the mark.
  seed: 3078,
  opens: 'Myanmar',
  max: 600,
  board: '.su',
  cta: '.su-cta',
  rows: '.su-range',
  ranges: '.su-range input',
  untouched: 'Resize it first',
  chip: '.su-multiplier',
  /** Every answer here is a number of times, so the mark names points where the two names leave it the room. */
  mark: (round) => doubledMark(round.target.called, round.reference.called),
  controls: '.su-controls',
  task: (round) => `Pair ${round.index + 1} of ${round.total}. How big is ${round.target.called} next to ${round.reference.called}?`,
  pending: { lock: 'Checking your size…', next: 'Opening the next pair…', result: 'Opening your result…' },
  reviewRows: '.su-review-row',
  /** This board is exactly as tall as the screen at every size of the walkthrough, a desktop window included: it never scrolls there. */
  still: () => true,
  shownName: (view) => view.round.target.name,
  nameOnBoard: (page) => page.locator('.su-name-target .su-name-line b').innerText(),
  phaseOf: (page) => page.evaluate(() => document.querySelector('.su')?.getAttribute('data-phase') ?? null),
  open: 'sizing',
  revealStatus(view) {
    const round = view.round, weight = round.doubled ? 2 : 1;
    return `${sizeWord(round.points)}. ${round.points * weight} of ${100 * weight}. You said ${sizeRules.guessLine(round.reference.called, round.guess)}. ${round.truth.fact}`;
  },
  positions: (page) => page.locator('.su-range input').evaluateAll((inputs) => inputs.map((input) => Number(input.value))),
  async touch(page, steps = 3) {
    const slider = page.locator('.su-range input');
    await slider.focus();
    const back = Number(await slider.inputValue()) > 90;
    for (let i = 0; i < steps; i++) await page.keyboard.press(back ? 'ArrowLeft' : 'ArrowRight');
  },
  /**
   * One press on the track close to the true size. The board is this check's own, so it knows the answer. A press on the
   * thumb would take hold of it and move nothing, so a first press at the far end brings the thumb out of the way.
   */
  async aim(page, state) {
    const round = state.rounds[state.current];
    // Two steps over it, so that the reveals of the aimed rounds are guesses over the true size, whichever step the press lands on.
    const step = Math.min(sizeRules.SLIDER_STEPS, Math.round(sizeRules.truthStep(round.reference.area, round.target.area)) + 2);
    const track = await page.locator('.su-range input').boundingBox();
    // The thumb is 28 px wide and its centre travels the track less one thumb.
    const thumb = 28;
    for (const to of [step > 0 ? -sizeRules.SLIDER_STEPS : sizeRules.SLIDER_STEPS, step]) await page.mouse.click(track.x + thumb / 2 + ((to + sizeRules.SLIDER_STEPS) / (2 * sizeRules.SLIDER_STEPS)) * (track.width - thumb), track.y + track.height / 2);
  },
  async firstBoard(page, what) {
    const prompt = await page.locator('.su-title').evaluate((node) => ({ bold: [...node.querySelectorAll('b')].map((item) => item.textContent), text: node.textContent }));
    const names = await page.evaluate(() => [...document.querySelectorAll('.su-name-line b')].map((node) => node.textContent));
    // "next to" is held together by a no-break space: no line of the question ends with "next".
    check(prompt.bold.length === 2 && prompt.text === `How big is ${prompt.bold[0]} next\u00a0to ${prompt.bold[1]}?`, `${what}: the prompt holds both countries in bold (${prompt.text})`);
    // In the question an article is held to its noun by a no-break space; above the stage a name stands without its article.
    const plainSpaces = (text) => text.replace(/\u00a0/g, ' ');
    const called = plainSpaces(prompt.bold[1]);
    // The stated size is a relation and a country, a block each: side by side or the country under the relation.
    const liveParts = () => page.evaluate(() => {
      const live = document.querySelector('.su-live');
      const line = parseFloat(getComputedStyle(live).lineHeight);
      return [...live.children].map((part) => ({ text: part.textContent, lines: Math.round(part.getBoundingClientRect().height / line) }));
    });
    check(names.length === 2 && plainSpaces(prompt.bold[1]).endsWith(names[0]) && plainSpaces(prompt.bold[0]).endsWith(names[1]), `${what}: and they are the two named above the stage, the first country on the left (${names.join(', ')})`);
    check(!/\bthe /i.test(prompt.bold.join('|')), `${what}: no article of the question can end a line (${prompt.bold.join(', ')})`);
    const opening = await stageOf(page);
    check(opening.ref.scale !== null && opening.ref.scale === opening.guess.scale && opening.ghosts.length === 0, `${what}: at the opening both outlines carry one scale factor, equal area (${opening.ref.scale}, ${opening.guess.scale})`);
    const said = await page.evaluate(() => ({ live: document.querySelector('.su-live')?.textContent, first: document.querySelector('.su-area-line .su-area')?.textContent, second: document.querySelector('.su-name-target .su-area')?.textContent, tag: document.querySelector('.su-tag')?.textContent }));
    // The first country's area is a fact and has all its digits; the size the slider states is a guess and has three that count.
    const areaOf = (text) => Number(text.replace(/[^\d.]/g, '')) * (text.includes('million') ? 1_000_000 : 1);
    check(said.live === `about the size of ${called}` && said.second === `about ${sizeRules.formatGuess(areaOf(said.first))}` && said.tag === 'true size', `${what}: the live line reads "${said.live}" and the second country is stated at the first country's area (${said.first}, ${said.second})`);
    const partsOpen = await liveParts();
    check(partsOpen.length === 2 && partsOpen[0].text === sizeRules.guessRelation(sizeRules.START_STEP) && partsOpen[1].text === called && partsOpen.every((part) => part.lines === 1), `${what}: the stated size is a relation and a country, each whole on one line (${JSON.stringify(partsOpen)})`);
    const button = page.locator('.su-cta');
    const slider = page.locator('.su-range input');
    check((await button.innerText()) === 'Resize it first' && (await button.getAttribute('aria-disabled')) === 'true' && !(await off(button)), `${what}: the button reads "Resize it first", aria-disabled and still pressable`);
    await press(page, button);
    check(await page.evaluate(() => document.activeElement === document.querySelector('.su-range input')), `${what}: pressing it puts focus on the slider`);
    check((await stepOf(page)) === sizeRules.START_STEP && (await button.innerText()) === 'Resize it first', `${what}: and locks nothing`);
    check(await page.locator('.su-controls').evaluate((node) => node.hasAttribute('data-asked')), `${what}: and the thumb is asked to wear its ring, whatever the pointer was`);
    // A thumb that is only taken hold of has set no size: a press on it, a little beside its centre and let go again,
    // changes nothing, and the round is still untouched.
    // The press above made it nod by up to 6 px: measured in the middle of that, it would stand beside itself.
    check(await settles(page, () => document.querySelector('.su-range input').getAnimations().every((animation) => animation.playState === 'finished')), `${what}: the thumb comes to rest after its nod`);
    const box = await slider.boundingBox();
    const thumb = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    for (const beside of [9, -9, 0]) await page.mouse.click(thumb.x + beside, thumb.y);
    check((await stepOf(page)) === sizeRules.START_STEP && (await button.innerText()) === 'Resize it first', `${what}: nor does a press on the thumb (step ${await stepOf(page)})`);
    // One press of the button. It moves the size by a twelfth: the stated size says so at once.
    await page.locator('.su-step', { hasText: 'Larger' }).click();
    const larger = await page.evaluate(() => document.querySelector('.su-name-target .su-area')?.textContent);
    check((await stepOf(page)) === PRESS_STEPS && larger !== said.second && larger.startsWith('about '), `${what}: "Larger" moves ${PRESS_STEPS} steps and the stated size follows (${said.second} to ${larger})`);
    check((await button.innerText()) === 'Lock in' && (await button.getAttribute('aria-disabled')) === null, `${what}: after the first step the button reads "Lock in"`);
    check(!(await page.locator('.su-controls').evaluate((node) => node.hasAttribute('data-asked'))), `${what}: and the ring of the press is no longer asked for`);
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    const arrow = await stepOf(page);
    await page.keyboard.press('PageUp');
    const pageUp = await stepOf(page);
    const livePaged = await page.locator('.su-live').innerText();
    const partsPaged = await liveParts();
    await page.keyboard.press('PageDown');
    await page.keyboard.press('ArrowLeft');
    // Page Up doubles the size and Page Down halves it: the slider is five doublings long either way.
    check(arrow === PRESS_STEPS + 1 && pageUp === arrow + sizeRules.STEPS_PER_DOUBLING && (await stepOf(page)) === PRESS_STEPS, `${what}: an arrow key moves one step and a Page key a whole doubling (${arrow}, ${pageUp}, ${await stepOf(page)})`);
    // Held down, a step button goes on by itself until it is let go; the click that ends the hold is no further step. With a key a press is a press.
    const smaller = page.locator('.su-step', { hasText: 'Smaller' });
    const holdAt = await smaller.boundingBox();
    await page.mouse.move(holdAt.x + holdAt.width / 2, holdAt.y + holdAt.height / 2);
    await page.mouse.down();
    await settles(page, () => Number(document.querySelector('.su-range input').value) <= -9);
    await page.mouse.up();
    const heldTo = await stepOf(page);
    await page.waitForTimeout(450);
    check(heldTo <= -9 && (PRESS_STEPS - heldTo) % 2 === 0 && (await stepOf(page)) === heldTo, `${what}: held down, "Smaller" goes on and rests where it is let go (${PRESS_STEPS} to ${heldTo}, then ${await stepOf(page)})`);
    await smaller.focus();
    await page.keyboard.press('Space');
    check((await stepOf(page)) === heldTo - PRESS_STEPS, `${what}: and with a key a press on it is ${PRESS_STEPS} steps (${heldTo} to ${await stepOf(page)})`);
    await slider.focus();
    await page.keyboard.press('Home');
    const home = await stepOf(page);
    await page.keyboard.press('End');
    const end = await stepOf(page);
    check(home === -sizeRules.SLIDER_STEPS && end === sizeRules.SLIDER_STEPS, `${what}: Home and End go to the ends of the slider (${home}, ${end})`);
    await setStep(page, 1);
    // Shift with an arrow is ten steps, as in Flag Mixer: one habit for both games.
    await page.keyboard.press('Shift+ArrowRight');
    const shiftUp = await stepOf(page);
    await page.keyboard.press('Shift+ArrowLeft');
    check(shiftUp === 11 && (await stepOf(page)) === 1, `${what}: Shift with an arrow moves ten steps (${shiftUp}, ${await stepOf(page)})`);
    check((await page.locator('.su-keys').evaluate((node) => node.textContent)) === 'Arrows size, Shift for steps of ten, Enter locks', `${what}: the line about the keys says what they do`);
    check(livePaged.replace(/\s+/g, ' ') === sizeRules.guessLine(called, pageUp) && livePaged !== said.live, `${what}: the live line follows the slider ("${livePaged}")`);
    // Where the column cannot hold both, the country stands under the relation with its article: no line ends with a bare "the".
    check(partsPaged.length === 2 && partsPaged[0].text === sizeRules.guessRelation(pageUp) && partsPaged[1].text === called && partsPaged.every((part) => part.lines === 1), `${what}: after a move the relation and the country are still each whole on one line (${JSON.stringify(partsPaged)})`);
    // Every position is inside the stage. The first country keeps its size and its place in the middle of the slider; above
    // it gives way to a country that grows, below it comes closer, so a far smaller country does not shrink to a speck.
    const drawn = {};
    const low = -sizeRules.SLIDER_STEPS, edge = sizeRules.STAGE_ENVELOPE_STEP, beyond = 125, high = sizeRules.SLIDER_STEPS;
    const steps = [low, -beyond, -edge, 0, edge, beyond, high];
    for (const step of steps) {
      await setStep(page, step);
      drawn[step] = await stageOf(page);
      check((await stepOf(page)) === step && insideStage(drawn[step]), `${what}: at step ${step} both shapes lie inside the stage (${JSON.stringify({ stage: drawn[step].stage, ref: drawn[step].ref, guess: drawn[step].guess })})`);
    }
    const width = (step) => drawn[step].ref.width;
    check(Math.abs(width(-edge) - width(0)) < 0.01 && Math.abs(width(0) - width(edge)) < 0.01 && drawn[-edge].ref.transform === drawn[edge].ref.transform && drawn[0].ref.transform === drawn[edge].ref.transform, `${what}: from step ${-edge} to ${edge} the first country keeps its drawn width and its place (${width(-edge)}, ${width(0)}, ${width(edge)})`);
    check(width(beyond) < width(edge) - 0.5 && width(high) < width(beyond) - 0.5, `${what}: from step ${edge} to ${high} it shrinks, the view pulls back (${width(edge)}, ${width(beyond)}, ${width(high)})`);
    // Closer it comes until it fills the height of the stage.
    check(width(-beyond) > width(-edge) + 0.5 && width(low) > width(-beyond) - 0.01, `${what}: from step ${-edge} down to ${low} it grows, the view moves in (${width(-edge)}, ${width(-beyond)}, ${width(low)})`);
    // This board is whatever the server dealt, so only what holds for every pair is asserted. The second country is drawn
    // at the stated relation to the first at every step; on the screen it grows in the middle of the slider, and towards
    // either end never goes the other way: where it fills the stage it holds its size while the first country moves.
    const relation = (step) => Number(drawn[step].guess.scale) / Number(drawn[step].ref.scale);
    check(steps.every((step) => Math.abs(relation(step) / 2 ** (step / (2 * sizeRules.STEPS_PER_DOUBLING)) - 1) < 2e-3), `${what}: at every step the second country is drawn at the stated relation to the first (${steps.map((step) => relation(step).toFixed(4)).join(', ')})`);
    const second = (step) => drawn[step].guess.width;
    check(second(-edge) < second(0) - 0.5 && second(0) < second(edge) - 0.5 && steps.every((step, i) => i === 0 || second(step) > second(steps[i - 1]) - 0.1), `${what}: and on the screen it grows from step ${-edge} to ${edge} and never shrinks as the slider goes up (${steps.map((step) => second(step).toFixed(2)).join(', ')})`);
    // At its end a step button rests, and still takes the pointer: a disabled one would swallow the news that it was let go.
    const ends = await page.evaluate(() => [...document.querySelectorAll('.su-step')].map((node) => ({ off: node.disabled, resting: node.getAttribute('aria-disabled') })));
    await press(page, page.locator('.su-step', { hasText: 'Larger' }));
    check(ends.length === 2 && ends.every((end) => !end.off) && ends[0].resting === null && ends[1].resting === 'true' && (await stepOf(page)) === high, `${what}: at the top of the slider "Larger" rests (${JSON.stringify(ends)}, ${await stepOf(page)})`);
    await setStep(page, 2);
  },
  async reveal(page, view, what) {
    const round = view.round, weight = round.doubled ? 2 : 1;
    check(await settles(page, (expected) => document.querySelector('.su-points .cu-live')?.textContent === String(expected), round.points * weight), `${what}: the points count up to the engine's ${round.points * weight}`);
    const shown = await page.evaluate(() => {
      const fact = document.querySelector('.su-fact');
      return {
        word: document.querySelector('.su-word')?.textContent, of: document.querySelector('.su-of')?.textContent, fact: fact?.textContent, key: document.querySelector('.su-key')?.textContent,
        area: document.querySelector('.su-name-target .su-area')?.textContent, outHidden: document.querySelector('.su-out')?.getAttribute('aria-hidden'),
        sliders: document.querySelectorAll('.su-range input').length, steps: document.querySelectorAll('.su-step').length,
        solid: document.querySelectorAll('.su .su-guess').length, truth: document.querySelectorAll('.su .su-truth').length,
        // the shapes of the stage in the order they are painted
        order: [...document.querySelectorAll('.su .su-stage > g')].map((node) => node.getAttribute('class')).join(' | '), base: getComputedStyle(document.querySelector('.su .su-ghost-trace path.su-ghost-base')).stroke,
        look: document.querySelector('.su .su-stage')?.getAttribute('data-guess'), wash: getComputedStyle(document.querySelector('.su .su-ghost-wash path') ?? document.body).fillOpacity, trace: getComputedStyle(document.querySelector('.su .su-ghost-trace path:not(.su-ghost-base)')).strokeDasharray,
        paper: getComputedStyle(document.querySelector('.su .su-ghost-trace path.su-ghost-base')).fill, tone: getComputedStyle(document.querySelector('.su .su-ghost-trace path:not(.su-ghost-base)')).fillOpacity, toned: getComputedStyle(document.querySelector('.su .su-ghost-trace path:not(.su-ghost-base)')).fill,
        marks: [...document.querySelectorAll('.su-key i')].map((node) => node.className).join(' | '), box: document.querySelector('.su-key-ghost').getBoundingClientRect().height,
        // one line, and nothing of it beyond the board
        keyRoom: (() => { const line = document.querySelector('.su-key'), board = document.querySelector('.su').getBoundingClientRect(); const parts = [...line.children].map((node) => node.getBoundingClientRect()); return { lines: Math.round(line.getBoundingClientRect().height / parseFloat(getComputedStyle(line).lineHeight)), inside: parts.every((part) => part.left >= board.left - 0.5 && part.right <= board.right + 0.5) }; })(),
        factLines: fact ? Math.round(fact.getBoundingClientRect().height / parseFloat(getComputedStyle(fact).lineHeight)) : 0, width: innerWidth,
      };
    });
    check(shown.word === sizeWord(round.points) && shown.of === `of ${100 * weight}` && shown.fact === round.truth.fact && shown.fact.endsWith('.'), `${what}: the word, the points and the sentence of the view (${shown.word}, ${shown.of}, ${shown.fact})`);
    // Size Up's own word: "Close" begins at 70 points, so a guess that is off by more than a factor of two is not called close.
    check(shown.word !== 'Close' || round.points >= 70, `${what}: "Close" is said from 70 points on (${round.points})`);
    // How the guess stands to the true size (format.ts, guessLook): near it, from 90 points on; over it; under it.
    const truth = sizeRules.truthStep(round.reference.area, round.truth.area);
    const over = round.guess >= truth;
    const look = round.points >= NEAR_POINTS ? 'near' : over ? 'over' : 'under';
    looksSeen[look] += 1;
    // Too big, the guess is a pale shape under the solid one and a trace above it; too small, the trace alone.
    check(shown.look === look && shown.solid === 1 && shown.truth === 0 && shown.order === ['su-ref', ...(over ? ['su-ghost su-ghost-wash'] : []), 'su-guess', 'su-ghost su-ghost-trace'].join(' | ') && (!over || Number(shown.wash) === 0.2), `${what}: a guess of ${round.points} points, "${look}": the stage holds the true size and the guess it left behind${over ? ', a pale shape under it' : ''} (${shown.look}, ${shown.order}, ${shown.wash})`);
    // Off the true size its outline is dashes over a paper line, which reads on the paper and on the solid shape alike. On the
    // true outline that paper line would run along the edge of the solid shape and eat into it: the dashes stand alone there.
    // Under the true size it is a pale shape upon the solid one: an opaque paper copy, the tone of the wash, a whole line.
    if (look === 'under') check(shown.paper !== 'none' && shown.toned !== 'none' && Number(shown.tone) === 0.2 && shown.trace === 'none' && shown.base === 'none', `${what}: too small, it is a pale shape with a whole line upon the solid one (${shown.paper}, ${shown.toned}, ${shown.tone}, ${shown.trace}, ${shown.base})`);
    else check(shown.paper === 'none' && shown.toned === 'none' && shown.trace !== 'none' && (shown.base === 'none') === (look === 'near'), `${what}: ${look === 'near' ? 'on the true outline it is its dashes alone' : 'too big, its outline is dashes over a paper line'} (${shown.paper}, ${shown.toned}, ${shown.trace}, ${shown.base})`);
    // The place that stated the guess while sizing shows the true area now: the key keeps the guess.
    check(shown.key === `true sizeyour guess, ${sizeRules.formatGuess(sizeRules.areaForStep(round.reference.area, round.guess))}` && shown.area === sizeRules.formatArea(round.truth.area), `${what}: a key names the two marks and says how big the guess was, and the second country states its true area (${shown.key}, ${shown.area})`);
    check(shown.marks === `su-key-truth | su-key-ghost${look === 'near' ? '' : look === 'under' ? ' su-key-pale' : ' su-key-pale su-key-over'}` && (look === 'near' ? shown.box <= 3 : shown.box >= 8), `${what}: the key marks the guess as the stage draws it (${shown.marks}, ${shown.box} px)`);
    check(shown.keyRoom.lines === 1 && shown.keyRoom.inside, `${what}: and it takes one line inside the board (${JSON.stringify(shown.keyRoom)})`);
    check(shown.sliders === 0 && shown.steps === 0 && shown.outHidden === 'true', `${what}: the slider is gone and the counting number is hidden from a screen reader`);
    // The taller reveal is the one the first-screen assertions of the walkthrough measure: a fact of two lines on the smallest phone.
    if (shown.width === 375 && round.target.name === sizeUp.opens) check(shown.factLines === 2, `${what}: the fact of this pair takes two lines at 375 px (${shown.factLines})`);
  },
  /** Before a lock: keeps the node that is the guess and records the stage at the moment the reveal enters the document. */
  hold: (page) => page.evaluate(() => {
    const guess = document.querySelector('.su .su-guess');
    const seen = { guess, before: guess.style.transform, refBefore: document.querySelector('.su .su-ref').style.transform, first: null };
    window.__sizeUpReveal = seen;
    const observer = new MutationObserver(() => {
      if (seen.first || document.querySelector('.su')?.getAttribute('data-phase') !== 'reveal') return;
      seen.first = { same: document.querySelector('.su .su-guess') === guess, guess: guess.style.transform, ref: document.querySelector('.su .su-ref')?.style.transform, ghosts: [...document.querySelectorAll('.su .su-ghost')].map((node) => node.style.transform) };
      observer.disconnect();
    });
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-phase'] });
  }),
  /** After that lock: the shape that was the guess is the shape at the true size, and the guess stayed where it was. */
  async moved(page, view, what, { reduced }) {
    const round = view.round;
    // The travel: 450 ms of rest, 700 ms on the way.
    await page.waitForTimeout(reduced ? 100 : 1350);
    const seen = await page.evaluate(() => {
      const kept = window.__sizeUpReveal;
      return { before: kept.before, refBefore: kept.refBefore, first: kept.first, connected: kept.guess.isConnected, same: document.querySelector('.su .su-guess') === kept.guess, after: kept.guess.style.transform, running: document.getAnimations().filter((animation) => animation.playState === 'running' && document.querySelector('.su')?.contains(animation.effect?.target ?? null)).length };
    });
    const drawn = await stageOf(page);
    const truth = sizeRules.truthStep(round.reference.area, round.truth.area);
    const layout = sizeRules.stageLayout(round.reference.area, round.reference.outline, round.target.outline, Math.min(round.guess, truth), Math.max(round.guess, truth));
    check(seen.first !== null && seen.first.same && seen.connected && seen.same, `${what}: the solid shape of the reveal is the node that was the guess`);
    check(seen.after !== seen.before && sameScale(drawn.guess.scale, layout.scale * sizeRules.unitKm(round.truth.area)), `${what}: it has another transform, the true size in the layout that holds guess and truth (${seen.before} to ${seen.after})`);
    check(drawn.ghosts.length === 1 && sameScale(drawn.ghosts[0].scale, layout.scale * sizeRules.unitKm(sizeRules.areaForStep(round.reference.area, round.guess))) && sameScale(drawn.ref.scale, layout.scale * sizeRules.unitKm(round.reference.area)), `${what}: the guess stays behind at its own size, beside the first country at its true one`);
    check((await page.locator('.su .su-truth').count()) === 0, `${what}: no shape is mounted for the truth alone`);
    check(truth > sizeRules.STAGE_ENVELOPE_STEP && truth > round.guess, `${what}: this pair's true size lies beyond the envelope and beyond the guess (step ${truth.toFixed(1)}, guess ${round.guess})`);
    check(drawn.ref.transform !== seen.refBefore, `${what}: so the first country's transform changed with it, the view pulled back (${seen.refBefore} to ${drawn.ref.transform})`);
    check(insideStage(drawn) && seen.running === 0, `${what}: and at the end no shape lies outside the stage (${JSON.stringify({ stage: drawn.stage, ref: drawn.ref, guess: drawn.guess, running: seen.running })})`);
    if (reduced) {
      check(seen.first.guess === seen.after && seen.first.ref === drawn.ref.transform && seen.first.ghosts.length === 1 && seen.first.ghosts[0] === drawn.ghosts[0].transform, `${what}: with reduced motion the final transforms are there when the reveal enters the document`);
    } else {
      check(seen.first.guess === seen.before && seen.first.ref === seen.refBefore, `${what}: the reveal enters as the picture that was on screen, so the shapes have a place to travel from`);
      check(seen.first.ghosts.length === 1 && seen.first.ghosts[0] === seen.before, `${what}: and in that frame the trace of the guess holds the transform the guess had`);
    }
  },
  async reviewRow(row, entry, what) {
    const shown = await row.evaluate((node) => { const points = node.querySelector('.su-review-points'); return { href: node.getAttribute('href'), name: node.querySelector('.su-review-name')?.textContent, beside: node.querySelector('.su-review-country small')?.textContent, fact: node.querySelector('.su-review-fact')?.textContent, points: points?.textContent, parts: points?.children.length, tone: points?.getAttribute('data-tone'), weight: getComputedStyle(node.querySelector('.su-review-country')).fontWeight }; });
    check(shown.name === entry.target.name && shown.beside === `next to ${sizeRules.heldName(entry.reference.called)}` && shown.href === `/countries/${entry.target.slug}`, `${what}: the row names the pair and leads to the country (${JSON.stringify(shown)})`);
    // The points read as on a review row of Flag Mixer and of the other dailies: one quiet text, "98 of 100", and no numeral over a small "of 100".
    check(shown.fact === `You said ${sizeRules.guessLine(sizeRules.heldName(entry.reference.called), entry.guess)}. ${entry.fact}` && !/\bthe /i.test(shown.fact) && shown.points === `${entry.points * entry.weight} of ${100 * entry.weight}` && shown.parts === 0 && shown.tone === sizeTone(entry.points) && Number(shown.weight) <= 400, `${what}: with the guess, the true relation and the points in one text (${JSON.stringify(shown)})`);
  },
  /**
   * 320 px wide: a small phone, or a display set to larger text. This check's board compares with the United Kingdom,
   * the longest name a first country has, so the stated size is as long as it gets. Between the two step buttons it
   * would take up to four lines there and move them from one step to the next; it has a row of its own, and the step
   * buttons and the action stay in one place at every one of the 401 slider positions and after the lock.
   * The same pair is too long for one line of its review row: the name stands alone there and "next to the United
   * Kingdom" whole under it, where plain text would leave "Kingdom" on a line of its own.
   */
  async narrow(browser, mode) {
    const viewport = { width: 320, height: 568, phone: true };
    const what = `size-up ${mode} ${viewport.width}x${viewport.height}`;
    const { context, page, session, errors } = await open(browser, sizeUp, mode, viewport);
    try {
      await adopt(page, sizeUp, session, what);
      await page.locator('.su-range input').focus();
      await page.keyboard.press('Home');
      // Places are counted from the top of the board: the line about the fresh board above it leaves with the first saved move.
      const measure = () => page.evaluate(() => {
        const board = document.querySelector('.su').getBoundingClientRect().top;
        const top = (node) => Math.round((node.getBoundingClientRect().top - board) * 10) / 10;
        const steps = [...document.querySelectorAll('.su-step')];
        const live = document.querySelector('.su-live');
        const cta = document.querySelector('.su-cta');
        return {
          value: Number(document.querySelector('.su-range input')?.value), text: live?.textContent ?? '',
          lines: live ? Math.round(live.getBoundingClientRect().height / parseFloat(getComputedStyle(live).lineHeight)) : 0,
          liveBottom: live ? Math.round((live.getBoundingClientRect().bottom - board) * 10) / 10 : 0,
          steps: steps.map((node) => ({ top: top(node), width: node.getBoundingClientRect().width, height: node.getBoundingClientRect().height })),
          row: parseFloat(getComputedStyle(document.querySelector('.su-steps')).gridTemplateRows),
          cta: top(cta), label: cta.textContent, wide: document.documentElement.scrollWidth > innerWidth + 1,
        };
      });
      const seen = [];
      for (let step = -sizeRules.SLIDER_STEPS; step <= sizeRules.SLIDER_STEPS; step += 1) {
        seen.push(await measure());
        if (step < sizeRules.SLIDER_STEPS) await page.keyboard.press('ArrowRight');
      }
      const first = seen[0];
      check(seen.length === 2 * sizeRules.SLIDER_STEPS + 1 && seen.every((shot, i) => shot.value === i - sizeRules.SLIDER_STEPS), `${what}: the keyboard walks the slider over its whole range, one step a key`);
      const longest = seen.reduce((best, shot) => (shot.text.length > best.length ? shot.text : best), '');
      check(longest.length >= 34, `${what}: this board states its sizes against a long name ("${longest}")`);
      check(seen.every((shot) => !shot.wide), `${what}: no sideways overflow at any slider position`);
      const strayed = seen.find((shot) => shot.steps.length !== 2 || shot.steps[0].top !== first.steps[0].top || shot.steps[1].top !== first.steps[1].top || shot.cta !== first.cta);
      check(strayed === undefined, `${what}: the two step buttons and the action stay in one place at every slider position (${JSON.stringify(strayed ?? null)} against ${JSON.stringify({ steps: first.steps, cta: first.cta })})`);
      const tall = seen.find((shot) => shot.lines < 1 || shot.lines > 2 || shot.liveBottom > shot.steps[0].top + 0.5);
      check(tall === undefined, `${what}: the stated size takes two lines at most and stands above the step buttons (${JSON.stringify(tall ?? null)})`);
      check(first.steps.every((box) => box.width >= 44 && box.height >= 44) && first.steps[0].top === first.steps[1].top, `${what}: the step buttons stand side by side, 44 px or more each way (${JSON.stringify(first.steps)})`);
      // One line here; a wider font or a larger text setting makes it two, and the row already has that room.
      check(seen.every((shot) => shot.row >= 2 * 20 - 0.5), `${what}: the row of the stated size is two of its lines high, so a second line moves nothing (${first.row} px)`);
      // The outcome of a lock takes the place of the slider block: the action does not move there either.
      check(seen[seen.length - 1].label === 'Lock in', `${what}: the action reads "Lock in" after the walk`);
      await page.locator(sizeUp.cta).click();
      check(await settles(page, (board) => document.querySelector(board)?.getAttribute('data-phase') === 'reveal', sizeUp.board), `${what}: the lock shows the reveal`);
      const after = await page.evaluate(() => {
        const cta = document.querySelector('.su-cta'), fact = document.querySelector('.su-fact');
        const text = document.createRange();
        text.selectNodeContents(fact);
        return { cta: Math.round((cta.getBoundingClientRect().top - document.querySelector('.su').getBoundingClientRect().top) * 10) / 10, label: cta.textContent, factLines: new Set([...text.getClientRects()].map((rect) => Math.round(rect.top))).size, wide: document.documentElement.scrollWidth > innerWidth + 1 };
      });
      check(after.label === 'Next' && after.cta === first.cta && !after.wide, `${what}: "Next" stands where "Lock in" stood, and nothing overflows sideways (${JSON.stringify(after)} against ${first.cta})`);
      check(after.factLines <= 3, `${what}: the fact takes three lines at most (${after.factLines})`);
      // The board to its end. A review row has no room here for a name and "next to the United Kingdom" on one line.
      for (let round = 2; round <= sizeRules.ROUNDS; round += 1) {
        await page.waitForTimeout(400);
        await page.locator(sizeUp.cta).click();
        await page.locator(`${sizeUp.board}[data-phase="${sizeUp.open}"]`).waitFor();
        await confirmed(page);
        await sizeUp.touch(page);
        await page.locator(sizeUp.cta).click();
        await settles(page, (board) => document.querySelector(board)?.getAttribute('data-phase') === 'reveal', sizeUp.board);
      }
      await page.waitForTimeout(400);
      await page.locator(sizeUp.cta).click();
      check(await settles(page, (rows) => !!document.querySelector('.rp') && document.querySelectorAll(rows).length === 5, sizeUp.reviewRows), `${what}: the board ends in a result with five review rows`);
      const heads = await page.evaluate((rows) => [...document.querySelectorAll(rows)].map((row) => {
        const head = row.querySelector('.su-review-country'), beside = head.querySelector('small');
        const text = document.createRange();
        text.selectNodeContents(beside);
        return { head: head.textContent, lines: Math.round(head.getBoundingClientRect().height / parseFloat(getComputedStyle(head).lineHeight)), besideLines: new Set([...text.getClientRects()].filter((rect) => rect.width > 0).map((rect) => Math.round(rect.top))).size };
      }), sizeUp.reviewRows);
      check(heads.some((row) => row.lines === 2), `${what}: a pair of this board is too long for one line of its review row (${JSON.stringify(heads)})`);
      check(heads.every((row) => row.lines <= 2 && row.besideLines === 1), `${what}: and "next to" stays on one line with its country in every row (${JSON.stringify(heads)})`);
      check(heads.some((row) => row.lines === 1), `${what}: beside the name where the row holds both (${JSON.stringify(heads)})`);
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${what}, result: no horizontal overflow`);
      check(errors.length === 0, `${what}: no page error (${errors.join(' | ')})`);
      network(session, what);
    } finally {
      await context.close();
    }
  },
};

const GAMES = [flagMixer, sizeUp];
/** Size Up reveals this run saw, by how the guess stood to the true size. */
const looksSeen = { near: 0, over: 0, under: 0 };

const VIEWPORTS = [
  { width: 375, height: 667, phone: true },
  { width: 390, height: 844, phone: true },
  { width: 768, height: 1024, phone: false },
  { width: 1280, height: 900, phone: false },
];

// ── helpers of the walkthrough ───────────────────────────────────────────────────────────────
async function open(browser, game, mode, viewport, { reducedMotion = 'no-preference', media = {}, seed } = {}) {
  const touch = viewport.width < 1024;
  const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: touch ? 2 : 1, isMobile: touch, hasTouch: touch, reducedMotion, serviceWorkers: 'block', ...media });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const session = responder(game, mode, seed);
  await context.route('**/*', session.handler);
  await page.goto(`${base}/games/${game.slug}/play${mode === 'practice' ? '?mode=practice' : ''}`, { waitUntil: 'load' });
  // Hydrated: React has attached its props to a control of the board.
  check(await settles(page, (selector) => { const node = document.querySelector(selector); return !!node && Object.keys(node).some((key) => key.startsWith('__reactProps$')); }, game.ranges), `${game.slug} ${mode} ${viewport.width}x${viewport.height}: the board hydrates`);
  return { context, page, session, errors };
}

/** The action button and the status row lie entirely inside the first screen, and (when `still`) the page cannot scroll, or by no more than the game's slack. */
async function fits(page, game, what, { still, slack = 0 }) {
  const box = await page.evaluate(({ cta }) => {
    const edge = (node) => { const rect = node.getBoundingClientRect(); return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right }; };
    return { scrollY, innerHeight, innerWidth, scrollHeight: document.documentElement.scrollHeight, scrollWidth: document.documentElement.scrollWidth, cta: edge(document.querySelector(cta)), notice: edge(document.querySelector('.session-notice')) };
  }, { cta: game.cta });
  const inside = (edge) => edge.top >= -0.5 && edge.bottom <= box.innerHeight + 0.5 && edge.left >= -0.5 && edge.right <= box.innerWidth + 0.5;
  check(box.scrollY === 0 && inside(box.cta) && inside(box.notice), `${what}: at scroll position 0 the action button and the status row lie inside the viewport (${JSON.stringify(box)})`);
  check(box.scrollWidth <= box.innerWidth + 1, `${what}: no horizontal overflow`);
  if (still) check(box.scrollHeight <= box.innerHeight + slack, `${what}: ${slack ? `the page is at most ${slack} px longer than the screen` : 'the page cannot scroll'} (${box.scrollHeight} in ${box.innerHeight})`);
}

/** On a phone an error and its retry are on the first screen: nobody has to scroll to learn that a move was not saved. */
async function errorInside(page, what) {
  const box = await page.evaluate(() => {
    const edge = (node) => { const rect = node.getBoundingClientRect(); return { top: rect.top, bottom: rect.bottom }; };
    return { scrollY, innerHeight, line: edge(document.querySelector('.session-error [role="alert"]')), retry: edge(document.querySelector('.session-error button')) };
  });
  const inside = (edge) => edge.top >= -0.5 && edge.bottom <= box.innerHeight + 0.5;
  check(box.scrollY === 0 && inside(box.line) && inside(box.retry), `${what}: at scroll position 0 the error line and its retry lie inside the viewport (${JSON.stringify(box)})`);
}

/** Every visible control is at least 44 by 44 CSS px; the rows a player drags count as controls. */
async function targets(page, game, what, { open = true } = {}) {
  const small = await page.evaluate((rows) => {
    const found = [];
    for (const element of document.querySelectorAll(`a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], ${rows}`)) {
      if (!element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      const rect = element.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      if (rect.width < 43.5 || rect.height < 43.5) found.push(`${element.tagName.toLowerCase()}.${String(element.className).split(' ').slice(0, 2).join('.')} ${Math.round(rect.width)}x${Math.round(rect.height)}`);
    }
    return { found, rows: document.querySelectorAll(rows).length };
  }, game.rows);
  check((open ? small.rows >= 1 : small.rows === 0) && small.found.length === 0, `${what}: every button, slider row and link is at least 44 by 44 px (${small.found.join(', ')})`);
}

/** The `disabled` property itself. Playwright's own test also counts aria-disabled, which the untouched button carries while it can still be pressed. */
const off = (locator) => locator.evaluate((node) => node.disabled === true);
/** A press the way a finger or a mouse makes it, whatever the button says about itself. */
async function press(page, locator) { const box = await locator.boundingBox(); await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); }
/** The answer to the last request has arrived: the status row is no longer pending. Keys and presses at a position do not wait by themselves. */
const confirmed = (page) => page.waitForFunction(() => document.querySelector('.session-notice')?.getAttribute('data-state') !== 'pending');
/** The text of the action button right now, or null when it is gone. */
const labelOf = (page, game) => page.evaluate((selector) => document.querySelector(selector)?.textContent ?? null, game.cta);
const statusLine = (page) => page.locator('.session-status').innerText();
const boardStatus = (page, game) => page.locator(`${game.board} [role="status"]`).innerText();
const commitsOf = (session, from, kind) => session.commits.slice(from).filter((record) => record.action?.t === kind);
/** A promise and the function that settles it: an answer the test holds back. */
function gate() { let release; const held = new Promise((resolve) => { release = resolve; }); return { held, release }; }

/** The first lock of a page: the reset reply puts this check's own board on screen. */
async function adopt(page, game, session, what) {
  await game.touch(page);
  await page.locator(game.cta).click();
  check(await settles(page, () => [...document.querySelectorAll('[role="status"]')].some((node) => node.textContent === 'Practice was updated. Here is a fresh board.')), `${what}: the reset reply shows a fresh board and says so`);
  check((await game.nameOnBoard(page)) === game.shownName(session.view()) && (await page.locator(game.cta).innerText()) === game.untouched, `${what}: the fresh board is untouched`);
  check(session.commits.length === 1 && session.commits[0].reset === true, `${what}: one request was sent for it`);
  // The board that was pressed is gone with its button. Focus does not fall to the document: it stands on the first slider of the fresh one.
  check(await page.evaluate((selector) => document.activeElement === document.querySelector(selector), game.ranges), `${what}: and keyboard focus stands on its first slider`);
}

/**
 * The round that counts double wears its mark ("x2" as in the other dailies, "2x points" in Size Up) with a label, beside
 * the task and in no line of its own; a screen reader hears the rule in the status of the round. No other round carries
 * either.
 */
async function doubled(page, game, view, what) {
  const on = view.round.doubled === true;
  const seen = await page.evaluate(({ board, chip }) => {
    const marks = [...document.querySelectorAll(`${board} ${chip}`)];
    const visible = [...document.querySelectorAll(`${board} *`)].filter((node) => node.children.length === 0 && node.getAttribute('role') !== 'status' && /counts double/i.test(node.textContent ?? ''));
    const box = marks[0]?.getBoundingClientRect();
    return { marks: marks.length, text: marks[0]?.textContent ?? null, label: marks[0]?.getAttribute('aria-label') ?? null, width: box ? Math.round(box.width) : 0, height: box ? Math.round(box.height) : 0, status: document.querySelector(`${board} [role="status"]`)?.textContent ?? '', lines: visible.length };
  }, { board: game.board, chip: game.chip });
  // In a reveal the status holds the outcome of the lock (asserted there); the mark stays beside the task.
  const open = view.phase !== 'reveal';
  if (on) {
    const mark = game.mark(view.round);
    check(seen.marks === 1 && seen.text === mark && seen.label === 'This round counts double' && seen.width >= 36 && seen.height >= 24, `${what}: the round that counts double wears the mark "${mark}" (${JSON.stringify(seen)})`);
    if (game === sizeUp) check(mark === '2× points', `${what}: and the mark names points, so nobody takes it for the size ("${mark}")`);
    if (open) check(seen.status === `${game.task(view.round)} Counts double.`, `${what}: and its status says so to a screen reader ("${seen.status}")`);
  } else {
    check(seen.marks === 0 && (!open || seen.status === game.task(view.round)), `${what}: a round that counts once wears no mark and says nothing about doubling ("${seen.status}")`);
  }
  check(seen.lines === 0, `${what}: no line of the board spells the rule out a second time`);
}

/** Where the controls of the open round stand, from the top of the board: the first slider row and the action. */
const places = (page, game) => page.evaluate(({ board, rows, cta }) => {
  const top = document.querySelector(board).getBoundingClientRect().top;
  const at = (selector) => Math.round((document.querySelector(selector).getBoundingClientRect().top - top) * 10) / 10;
  return { row: at(rows), action: at(cta), board: Math.round(document.querySelector(board).getBoundingClientRect().height * 10) / 10 };
}, { board: game.board, rows: game.rows, cta: game.cta });

/** A whole round without ceremony: touch, lock, wait for the reveal to arm, next. */
async function playRound(page, game) {
  await game.touch(page);
  await page.locator(game.cta).click();
  await page.locator(`${game.board}[data-phase="reveal"]`).waitFor();
  await page.waitForTimeout(400);
  await page.locator(game.cta).click();
}

// ── the walkthrough: one board from the first screen to "One more" ──────────────────────────
async function walkthrough(browser, game, mode, viewport) {
  const what = `${game.slug} ${mode} ${viewport.width}x${viewport.height}`;
  const { context, page, session, errors } = await open(browser, game, mode, viewport);
  const cta = page.locator(game.cta);
  try {
    // First board: the server's own, before any request.
    await fits(page, game, `${what}, first board`, { still: game.still?.(viewport) ?? viewport.phone });
    await targets(page, game, `${what}, first board`);
    check((await game.phaseOf(page)) === game.open && (await page.locator('.prog .pips').getAttribute('aria-label')) === '0 of 5', `${what}: the first HTML is the open first round`);
    await game.firstBoard(page, what);
    check(session.posts.filter((record) => record.name !== 'recordUsageBatch').length === 0, `${what}: nothing was sent before the first lock`);
    await adopt(page, game, session, what);

    // Round 1: a lock by Enter whose answer is held back until the board has said that it is checking.
    await game.touch(page);
    const checking = gate();
    session.plan.push({ gate: checking.held });
    const round1 = game.shownName(session.view());
    if (game.opens) check(session.view().round.target.name === game.opens, `${what}: this check's board opens with ${game.opens} (${session.view().round.target.name})`);
    await game.hold?.(page);
    // The page measures the quiet time itself: a busy machine can only stretch it, and what this process sees comes late.
    await page.evaluate(() => {
      window.__said = null;
      addEventListener('keydown', () => {
        const start = performance.now();
        const watch = new MutationObserver(() => { const text = document.querySelector('.session-status')?.innerText; if (text && !window.__said) { window.__said = { text, after: performance.now() - start }; watch.disconnect(); } });
        watch.observe(document.body, { subtree: true, childList: true, characterData: true });
      }, { capture: true, once: true });
    });
    await page.keyboard.press('Enter');
    check(await settles(page, (selector) => document.querySelector(selector).disabled || document.querySelector(selector).getAttribute('aria-disabled') === 'true', game.cta) && await off(page.locator(game.ranges).first()) && await off(cta), `${what}: the controls rest while the lock is checked`);
    check(await settles(page, () => !!window.__said) && (await statusLine(page)) === game.pending.lock, `${what}: the status row reads "${game.pending.lock}" while the answer is out`);
    const said = await page.evaluate(() => window.__said);
    check(said.text === game.pending.lock && (!quiet || said.after >= Number(quiet[1]) - 20), `${what}: and not before the quiet time is over (${Math.round(said.after)} ms after the key, quiet for ${quiet?.[1] ?? 0} ms)`);
    checking.release();
    check(await settles(page, (board) => document.querySelector(board)?.getAttribute('data-phase') === 'reveal', game.board), `${what}: the lock shows the reveal`);
    const reveal1 = session.view();
    check(game.shownName(reveal1) === round1 && reveal1.phase === 'reveal' && session.revision() === 1, `${what}: the session locked round one once`);
    await game.reveal(page, reveal1, `${what}, reveal`);
    check((await boardStatus(page, game)) === game.revealStatus(reveal1), `${what}: the board's status line holds word, points and sentence as one text`);
    const focus = await page.evaluate((selector) => { const active = document.activeElement; let hidden = false; for (let node = active; node; node = node.parentElement) if (node.getAttribute('aria-hidden') === 'true') hidden = true; return { onButton: active === document.querySelector(selector), hidden }; }, game.cta);
    check(focus.onButton && !focus.hidden, `${what}: after a lock by Enter focus is on the action button, and nothing focused is aria-hidden`);
    check((await statusLine(page)) === '' && (await page.locator('.session-error').count()) === 0, `${what}: the status row is empty again`);
    check(await page.evaluate(() => ![...document.querySelectorAll('[role="status"]')].some((node) => node.textContent === 'Practice was updated. Here is a fresh board.')), `${what}: the line about the fresh board went with the first saved move`);
    await fits(page, game, `${what}, reveal`, { still: game.still?.(viewport) ?? viewport.phone });
    await targets(page, game, `${what}, reveal`, { open: false });
    check((await page.locator('.prog .pips').getAttribute('aria-label')) === '1 of 5' && (await page.locator('.prog .score b').innerText()) === String(reveal1.total), `${what}: the progress row counts the locked round and its points`);
    await game.moved?.(page, reveal1, `${what}, the reveal moves`, { reduced: false });

    // Next, with its confirmation held: the next round is on screen at once and cannot be locked yet.
    const next = gate();
    session.plan.push({ gate: next.held });
    const announced = game.shownName(reveal1.nextView);
    await page.waitForTimeout(400);
    await cta.click();
    check(await settles(page, ({ board, open }) => document.querySelector(board)?.getAttribute('data-phase') === open, { board: game.board, open: game.open }) && (await game.nameOnBoard(page)) === announced, `${what}: the next round is on screen while its confirmation is held`);
    check(session.revision() === 1 && commitsOf(session, 2, 'next').length === 1, `${what}: and the session has not confirmed it yet`);
    check(!(await off(page.locator(game.ranges).first())), `${what}: its controls are live`);
    const untouched = await game.positions(page);
    await game.touch(page);
    const moved = await game.positions(page);
    check(JSON.stringify(moved) !== JSON.stringify(untouched), `${what}: and they move (${untouched} to ${moved})`);
    check((await cta.innerText()) === 'Lock in' && await off(cta), `${what}: its lock button waits for the confirmation`);
    await page.keyboard.press('Enter');
    check(await settles(page, (text) => document.querySelector('.session-status')?.innerText === text, game.pending.next), `${what}: the status row reads "${game.pending.next}"`);
    check(commitsOf(session, 2, 'lock').length === 0, `${what}: Enter does not lock it either`);
    next.release();
    check(await settles(page, (selector) => !document.querySelector(selector).disabled, game.cta), `${what}: the lock button wakes when the confirmation arrives`);
    check(JSON.stringify(await game.positions(page)) === JSON.stringify(moved) && (await game.nameOnBoard(page)) === announced && session.revision() === 2, `${what}: the confirmed round keeps the player's positions`);
    check((await page.locator('.prog .pips .pip.cur').count()) === 1, `${what}: the progress row marks the round on the table`);

    // Round 2: a double tap. The answer to the first tap arrives after 60 ms, the second tap lands 120 ms after the first.
    await game.aim(page, session.state());
    const before2 = session.commits.length;
    session.plan.push({ delay: 60 });
    const spot = await cta.boundingBox();
    await page.mouse.click(spot.x + spot.width / 2, spot.y + spot.height / 2);
    await page.waitForTimeout(120);
    await page.mouse.click(spot.x + spot.width / 2, spot.y + spot.height / 2);
    await settles(page, (board) => document.querySelector(board)?.getAttribute('data-phase') === 'reveal', game.board);
    await page.waitForTimeout(600);
    check((await game.phaseOf(page)) === 'reveal' && (await labelOf(page, game)) === 'Next', `${what}: a double tap leaves the reveal on screen`);
    check(commitsOf(session, before2, 'lock').length === 1 && commitsOf(session, before2, 'next').length === 0 && session.revision() === 3, `${what}: the session saw one lock and no next`);
    check(session.view().round.points >= 60, `${what}: a press on each row near the answer is a close answer (${session.view().round.points} points)`);
    await cta.click();
    await page.locator(`${game.board}[data-phase="${game.open}"]`).waitFor();
    await confirmed(page);

    // Round 3: a reply that says the move could not be stored. It carries the first board at revision 0.
    const round3 = game.shownName(session.view());
    check(session.revision() === 4 && (await game.nameOnBoard(page)) === round3, `${what}: round three is on the table at revision 4`);
    await game.aim(page, session.state());
    const kept = await game.positions(page);
    const before3 = session.commits.length;
    session.plan.push({ lost: true });
    await cta.click();
    check(await settles(page, () => document.querySelector('.session-error [role="alert"]')?.textContent === "Couldn't save this move. Try again."), `${what}: the failure reply shows its error line`);
    check((await game.nameOnBoard(page)) === round3 && (await game.phaseOf(page)) === game.open && JSON.stringify(await game.positions(page)) === JSON.stringify(kept), `${what}: the page still shows round three with the player's positions`);
    check((await page.locator('.prog .pips').getAttribute('aria-label')) === '2 of 5' && (await page.locator('.prog .score b').innerText()) === String(session.view().total), `${what}: and the score it had`);
    const retry = page.locator('.session-error button');
    check((await retry.count()) === 1 && (await retry.innerText()) === 'Try again', `${what}: with a retry`);
    if (viewport.phone) await errorInside(page, `${what}, failure reply`);
    await retry.click();
    check(await settles(page, (board) => document.querySelector(board)?.getAttribute('data-phase') === 'reveal', game.board), `${what}: the retry is stored`);
    const sent3 = session.commits.slice(before3);
    check(sent3.length === 2 && sent3.every((record) => record.revision === 4 && record.action?.t === 'lock') && JSON.stringify(sent3[0].action) === JSON.stringify(sent3[1].action), `${what}: the retry is sent with revision 4, not 0, and the same move (${sent3.map((record) => record.revision)})`);
    check(sent3.every((record) => record.token === 'fixture'), `${what}: and with the session token the board had`);
    check((await page.locator('.session-error').count()) === 0 && (await statusLine(page)) === '', `${what}: and the error line is gone`);
    await page.waitForTimeout(400);
    await cta.click();
    await page.locator(`${game.board}[data-phase="${game.open}"]`).waitFor();
    await confirmed(page);

    // Round 4: the request never arrives. It counts once; where its controls stand is kept for the round that counts double.
    await doubled(page, game, session.view(), `${what}, round four`);
    const place4 = await places(page, game);
    await game.touch(page);
    const before4 = session.commits.length;
    session.plan.push({ abort: true });
    await cta.click();
    check(await settles(page, () => document.querySelector('.session-error [role="alert"]')?.textContent === 'Your move was not confirmed. Check your connection.'), `${what}: an aborted commit shows the error line`);
    check((await game.phaseOf(page)) === game.open && session.revision() === 6, `${what}: and locks nothing`);
    if (viewport.phone) await errorInside(page, `${what}, aborted commit`);
    await page.locator('.session-error button').click();
    check(await settles(page, (board) => document.querySelector(board)?.getAttribute('data-phase') === 'reveal', game.board), `${what}: the retry succeeds`);
    const sent4 = session.commits.slice(before4);
    check(sent4.length === 2 && sent4[0].outcome === 'aborted' && sent4[1].applied === true && session.revision() === 7 && session.view().history.length === 4, `${what}: nothing was locked twice`);
    await page.waitForTimeout(400);
    await cta.click();
    await page.locator(`${game.board}[data-phase="${game.open}"]`).waitFor();
    await confirmed(page);

    // Round 5, the last: Enter goes down on a slider and stays down through the reveal for a second.
    await doubled(page, game, session.view(), `${what}, the last round`);
    // The mark adds no line: a hand that rests on a slider or on the action finds both where they were in round four.
    const place5 = await places(page, game);
    check(place5.row === place4.row && place5.action === place4.action && place5.board === place4.board, `${what}: in the round that counts double the sliders and the action stand where they stood in round four (${JSON.stringify(place4)} to ${JSON.stringify(place5)})`);
    await fits(page, game, `${what}, last round`, { still: game.still?.(viewport) ?? viewport.phone });
    await game.aim(page, session.state());
    await page.locator(game.ranges).first().focus();
    const before5 = session.commits.length;
    await page.keyboard.down('Enter');
    for (let i = 0; i < 10; i++) { await page.waitForTimeout(100); await page.keyboard.down('Enter'); }
    await page.keyboard.up('Enter');
    check((await game.phaseOf(page)) === 'reveal' && (await labelOf(page, game)) === 'See result', `${what}: a held Enter leaves the last reveal on screen (${await labelOf(page, game)})`);
    check(commitsOf(session, before5, 'lock').length === 1 && commitsOf(session, before5, 'next').length === 0, `${what}: the session saw one lock and no next for it`);
    await game.reveal(page, session.view(), `${what}, last reveal`);
    await doubled(page, game, session.view(), `${what}, the last reveal`);
    await fits(page, game, `${what}, last reveal`, { still: game.still?.(viewport) ?? viewport.phone });

    // The last next, held: the status row says where it leads.
    const last = gate();
    session.plan.push({ gate: last.held });
    await cta.click();
    await page.waitForTimeout(quiet ? Number(quiet[1]) + 250 : 200);
    check((await statusLine(page)) === game.pending.result && (await game.phaseOf(page)) === 'reveal', `${what}: while the last next is held the status row reads "${game.pending.result}"`);
    last.release();
    check(await settles(page, () => !!document.querySelector('.rp')), `${what}: the result opens`);
    await result(page, game, mode, session, viewport, what);
    check(errors.length === 0, `${what}: no page error (${errors.join(' | ')})`);
    network(session, what);
  } finally {
    await context.close();
  }
}

async function result(page, game, mode, session, viewport, what) {
  const view = session.view();
  check(view.phase === 'results' && session.revision() === 10, `${what}: the board is finished after ten stored moves`);
  check(view.total > 0 && view.total === view.history.reduce((sum, row) => sum + row.points * row.weight, 0), `${what}: the session's total is the weighted sum of its rounds (${view.total})`);
  // The number counts up; its live part ends on the total.
  check(await settles(page, (total) => { const number = document.querySelector('.rp .rp-score-content b'); return (number?.querySelector('.cu-live') ?? number)?.textContent?.trim() === String(total); }, view.total), `${what}: the result shows the total ${view.total}`);
  const panel = await page.evaluate(() => ({ fraction: document.querySelector('.rp .score-fraction')?.textContent, unit: document.querySelector('.rp-score-label')?.textContent, spoken: document.querySelector('.rp .score .sr-only')?.textContent, outcome: document.querySelector('.rp-outcome')?.textContent }));
  check(panel.fraction === `/${game.max}` && panel.unit === 'points', `${what}: with its maximum beside the number (${JSON.stringify(panel)})`);
  const review = page.locator('.a-review details');
  check((await review.count()) === 1 && (await review.evaluate((node) => node.open)), `${what}: the review is open`);
  const rows = page.locator(game.reviewRows);
  check((await rows.count()) === 5 && view.history.length === 5, `${what}: five review rows`);
  for (let i = 0; i < 5; i++) await game.reviewRow(rows.nth(i), view.history[i], `${what}, review row ${i + 1}`);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${what}, result: no horizontal overflow`);
  check(await page.evaluate(() => { const region = document.querySelector('[role="region"][aria-label$=" result"]'); return !!region && region.contains(document.activeElement); }), `${what}: focus moved to the result`);
  const top = await page.evaluate(() => Math.round(document.querySelector('[role="region"][aria-label$=" result"]').getBoundingClientRect().top));
  check(top >= 8 && top <= 24, `${what}: the result is scrolled to the top of the screen with a margin above it (${top} px)`);
  // The order of the result on a phone is the order of the document (the desktop grid places by class).
  const order = await page.evaluate(() => {
    const index = (selector) => { const node = document.querySelector(`.rp ${selector}`) ?? document.querySelector(selector); return node ? [...document.querySelectorAll('*')].indexOf(node) : -1; };
    const more = [...document.querySelectorAll('button')].find((button) => button.textContent.trim() === 'One more');
    const box = more?.getBoundingClientRect();
    return { next: index('.a-next'), board: index('.a-lb'), review: index('.a-review'), more: box ? { top: Math.round(box.top), bottom: Math.round(box.bottom), height: Math.round(box.height) } : null, innerHeight, scrollY: Math.round(scrollY) };
  });
  if (mode === 'practice') {
    const more = page.getByRole('button', { name: 'One more', exact: true });
    check((await more.count()) === 1 && (await page.locator('.leaderboard-entry input[type="text"]').count()) === 0, `${what}: practice shows "One more" and no name field`);
    // Practice has one next step, another board: it follows the score, before the leaderboard of a daily the player is not on.
    check(order.next >= 0 && order.board > order.next && order.review > order.board, `${what}: in practice the next step stands before the leaderboard block and the review (${JSON.stringify(order)})`);
    check(order.more !== null && order.more.top >= 0 && order.more.bottom <= order.innerHeight && order.more.height >= 44, `${what}: "One more" is on the screen the result opens with, nobody scrolls for it (${JSON.stringify(order)})`);
    check((await page.locator('.practice-unranked').innerText()).startsWith(`Your practice score: ${view.total} of ${game.max}`), `${what}: and the line "Your practice score: ${view.total} of ${game.max}"`);
    // The block under the saved result belongs to the daily this practice trains for: the game's own once it is one.
    const own = registry.find((item) => item.slug === game.slug);
    const trained = own.availableModes.includes('daily') ? own : registry.find((item) => item.slug === 'country-draft');
    const standing = await page.evaluate(() => ({ heading: document.querySelector('.practice-standing h2')?.textContent, join: document.querySelector('.practice-standing a.btn')?.getAttribute('href'), label: document.querySelector('.practice-standing a.btn')?.textContent, full: document.querySelector('.practice-standing .standing-full')?.getAttribute('href') }));
    check(standing.heading === (trained.slug === game.slug ? 'Today’s leaderboard' : `${trained.title} leaderboard`) && standing.join === `/games/${trained.slug}/play?mode=daily` && standing.label === `Play today’s ${trained.title} to join` && standing.full === `/games/${trained.slug}/leaderboard`,
      `${what}: the practice result offers the daily of ${trained.title} and its leaderboard (${JSON.stringify(standing)})`);
    const before = session.posts.length;
    await more.click();
    check(await settles(page, ({ board, open }) => document.querySelector(board)?.getAttribute('data-phase') === open && !document.querySelector('.rp'), { board: game.board, open: game.open }), `${what}: "One more" opens a new board`);
    check(session.posts.slice(before).filter((record) => record.started).length === 1 && (await page.locator(game.cta).innerText()) === game.untouched && (await page.locator('.prog .score b').innerText()) === '0', `${what}: a fresh one, untouched, at 0`);
    check((await game.nameOnBoard(page)) === game.shownName(session.view()), `${what}: the board the session dealt`);
    // The result with its button is gone. Focus does not fall to the document: it stands on the first slider of the new board.
    check(await page.evaluate((selector) => document.activeElement === document.querySelector(selector), game.ranges), `${what}: and keyboard focus stands on its first slider`);
  } else {
    // A daily keeps its order: the name and the leaderboard first, what comes next after them.
    check(order.board >= 0 && order.next > order.board && order.review > order.next, `${what}: a daily result keeps the leaderboard before the next step (${JSON.stringify(order)})`);
    check((await page.locator('.leaderboard-entry').count()) === 1 && (await page.getByRole('button', { name: 'One more', exact: true }).count()) === 0, `${what}: the daily shows the name entry and no "One more"`);
    // The target line arrives with the game's par entry (the roster package adds it).
    const title = registry.find((item) => item.slug === game.slug).title;
    if (new RegExp(`parByGame[^;]*["']?${title}["']?\\s*:`).test(resultPanelSource)) check((await page.locator('.rp').innerText()).includes('Daily target'), `${what}: the daily result shows its target`);
    await upNext(page, game, viewport, what);
  }
}

/** The sticky next-game bar of a daily result, where the page has one (the same assertions the result-layout check makes for its hosts). */
async function upNext(page, game, viewport, what) {
  if ((await page.locator('.next-dock').count()) === 0) return;
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const dock = await page.evaluate(() => {
    const inline = document.querySelector('.daily-result-next > a.next-card'), bars = document.querySelectorAll('.next-dock'), bar = bars[0], link = bar?.querySelector(':scope > a.next-card');
    return { count: bars.length, follows: !!inline && inline.nextElementSibling === bar, display: bar ? getComputedStyle(bar).display : null,
      sameLink: !!link && link.getAttribute('href') === inline?.getAttribute('href') && link.getAttribute('aria-label') === inline?.getAttribute('aria-label') && link.querySelector('.next-copy')?.textContent === inline?.querySelector('.next-copy')?.textContent };
  });
  check(dock.count === 1 && dock.follows && dock.sameLink, `${what}: one sticky bar follows the inline next card with the same link and name`);
  if (viewport.width >= 1024) { check(dock.display === 'none', `${what}: no bar at ${viewport.width} px`); return; }
  await page.evaluate(() => scrollTo(0, 0));
  const offScreen = await page.evaluate(() => document.querySelector('.daily-result-next > a.next-card').getBoundingClientRect().top >= innerHeight - document.querySelector('.next-dock').getBoundingClientRect().height);
  if (viewport.phone) check(offScreen, `${what}: on a phone the inline next card starts below the first screen`);
  if (offScreen) check(await settles(page, () => { const bar = document.querySelector('.next-dock'); return bar.hasAttribute('data-shown') && getComputedStyle(bar).visibility === 'visible'; }), `${what}: the bar is shown while the inline card is off screen, although the review is open`);
  await page.evaluate(() => document.querySelector('.daily-result-next > a.next-card').scrollIntoView({ block: 'center' }));
  check(await settles(page, () => { const bar = document.querySelector('.next-dock'); return !bar.hasAttribute('data-shown') && getComputedStyle(bar).visibility === 'hidden'; }), `${what}: the bar is gone once the inline card is in view`);
}

/** Every POST was answered or aborted here; none was left to the server. */
function network(session, what) {
  const open = session.posts.filter((record) => record.outcome !== 'answered' && record.outcome !== 'aborted');
  const unknown = session.posts.filter((record) => record.unknown);
  check(session.posts.length > 0 && open.length === 0, `${what}: every POST was answered or aborted by the responder (${session.posts.length}, ${open.length} open)`);
  check(unknown.length === 0, `${what}: every action the page sent has a known name (${unknown.map((record) => record.name ?? 'unnamed').join(', ')})`);
}

// ── two Enters, then a day that closes in round three ────────────────────────────────────────
async function closedDay(browser, game, mode, viewport) {
  const what = `${game.slug} ${mode} ${viewport.width}x${viewport.height}, closed day`;
  const { context, page, session, errors } = await open(browser, game, mode, viewport);
  const cta = page.locator(game.cta);
  try {
    await adopt(page, game, session, what);
    // Enter twice: the answer to the first arrives after 60 ms, the second key 120 ms after the first.
    await game.touch(page);
    session.plan.push({ delay: 60 });
    await page.keyboard.press('Enter');
    await page.waitForTimeout(120);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(600);
    check((await game.phaseOf(page)) === 'reveal' && commitsOf(session, 1, 'lock').length === 1 && commitsOf(session, 1, 'next').length === 0, `${what}: Enter pressed twice leaves the reveal on screen, one lock and no next`);
    // After the pause the same key is the next step.
    await page.keyboard.press('Enter');
    check(await settles(page, ({ board, open }) => document.querySelector(board)?.getAttribute('data-phase') === open, { board: game.board, open: game.open }) && commitsOf(session, 1, 'next').length === 1, `${what}: and a later Enter goes on`);
    check(await page.evaluate((selector) => document.activeElement === document.querySelector(selector), game.ranges), `${what}: on the new round keyboard focus is on its first control`);
    await confirmed(page);
    await playRound(page, game);
    await page.locator(`${game.board}[data-phase="${game.open}"]`).waitFor();
    await confirmed(page);
    const round3 = game.shownName(session.view());
    check(session.revision() === 4 && (await game.nameOnBoard(page)) === round3, `${what}: round three is on the table`);
    await game.touch(page, 4);
    const kept = await game.positions(page);
    session.plan.push({ closed: true });
    await cta.click();
    check(await settles(page, () => document.querySelector('.session-error [role="alert"]')?.textContent === "This daily board has closed. Play today's board."), `${what}: the closed reply shows its line`);
    check((await game.nameOnBoard(page)) === round3 && (await game.phaseOf(page)) === game.open && JSON.stringify(await game.positions(page)) === JSON.stringify(kept), `${what}: the page still shows round three as the player left it`);
    const board = await page.evaluate(({ ranges, cta: selector }) => ({ ranges: [...document.querySelectorAll(ranges)].map((input) => input.disabled), button: document.querySelector(selector).disabled, retry: document.querySelectorAll('.session-error button').length }), { ranges: game.ranges, cta: game.cta });
    check(board.ranges.length > 0 && board.ranges.every(Boolean) && board.button, `${what}: every control of the board is disabled (${JSON.stringify(board)})`);
    check(board.retry === 0, `${what}: there is no retry`);
    const link = page.getByRole('link', { name: 'Open today’s board', exact: true });
    check((await link.count()) === 1 && (await link.getAttribute('href')) === `/games/${game.slug}/play`, `${what}: a link "Open today’s board" points to the game's play page`);
    const place = await link.evaluate((node) => { const rect = node.getBoundingClientRect(); return { top: rect.top, bottom: rect.bottom, height: rect.height, innerHeight }; });
    check(place.top >= 0 && place.bottom <= place.innerHeight - 8 && place.height >= 43.5, `${what}: the link is inside the viewport, clear of its bottom edge, and a 44 px target (${JSON.stringify(place)})`);
    const sent = session.commits.length;
    await page.keyboard.press('Enter');
    const spot = await cta.boundingBox();
    await page.mouse.click(spot.x + spot.width / 2, spot.y + spot.height / 2);
    await page.waitForTimeout(500);
    check(session.commits.length === sent && new URL(page.url()).pathname === `/games/${game.slug}/play`, `${what}: nothing else is sent`);
    check(errors.length === 0, `${what}: no page error (${errors.join(' | ')})`);
    network(session, what);
  } finally {
    await context.close();
  }
}

// ── reduced motion ───────────────────────────────────────────────────────────────────────────
async function reducedMotion(browser, game, mode, viewport) {
  const what = `${game.slug} ${mode} ${viewport.width}x${viewport.height}, reduced motion`;
  const { context, page, session, errors } = await open(browser, game, mode, viewport, { reducedMotion: 'reduce' });
  /** Animations and transitions that are running on the board right now. */
  const running = () => page.evaluate((board) => document.getAnimations().filter((animation) => animation.playState === 'running' && document.querySelector(board)?.contains(animation.effect?.target ?? null) && (animation.effect?.getComputedTiming().duration ?? 0) > 20).length, game.board);
  try {
    check((await running()) === 0, `${what}: no running animation on the first board`);
    // The first change of a control: what marks the untouched board is gone in the same frame.
    const gone = await page.evaluate(({ ranges }) => new Promise((resolve) => {
      const input = document.querySelector(ranges);
      input.focus();
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, String(Number(input.value) > 300 ? Number(input.value) - 5 : Number(input.value) + 5));
      input.dispatchEvent(new Event('input', { bubbles: true }));
      requestAnimationFrame(() => requestAnimationFrame(() => resolve({ hatch: document.querySelector('.fm-stage')?.getAttribute('data-hatch') ?? null, layers: document.querySelectorAll('.fm-art-hatch').length })));
    }), { ranges: game.ranges });
    if (game === flagMixer) check(gone.hatch === 'off' && gone.layers === 0, `${what}: the stripes disappear without a transition (${JSON.stringify(gone)})`);
    check((await running()) === 0, `${what}: and nothing animates`);
    await page.locator(game.cta).click();
    await settles(page, () => [...document.querySelectorAll('[role="status"]')].some((node) => node.textContent === 'Practice was updated. Here is a fresh board.'));
    await game.touch(page);
    await game.hold?.(page);
    await page.locator(game.cta).click();
    await page.locator(`${game.board}[data-phase="reveal"]`).waitFor();
    // The first frame after the reply already holds the final state.
    const view = session.view();
    const final = await page.evaluate((board) => ({ number: document.querySelector(`${board} .cu-live`)?.textContent, running: document.getAnimations().filter((animation) => animation.playState === 'running' && document.querySelector(board)?.contains(animation.effect?.target ?? null) && (animation.effect?.getComputedTiming().duration ?? 0) > 20).length }), game.board);
    check(final.number === String(view.round.points * (view.round.doubled ? 2 : 1)) && final.running === 0, `${what}: the reveal is in its final state at once (${JSON.stringify(final)})`);
    await game.reveal(page, view, `${what}, reveal`);
    await game.moved?.(page, view, `${what}, the reveal`, { reduced: true });
    check(errors.length === 0, `${what}: no page error (${errors.join(' | ')})`);
    network(session, what);
  } finally {
    await context.close();
  }
}

// ── opened from a challenge link ─────────────────────────────────────────────────────────────
/** The sizes of the walkthrough, a phone between them and a low desktop window: where a board that fills the screen has least to give. */
const CHALLENGED = [...VIEWPORTS, { width: 360, height: 740, phone: true }, { width: 1024, height: 768, phone: false }];
const SHOTS = `${root}.check-render/estimate-ui`;

/** Puts the card of `ChallengeResult` where the host renders it, as the first child of the stack; true when it stands there, laid out by the page's own sheet. */
async function challengeCard(page) {
  return page.evaluate(() => {
    const stack = document.querySelector('.play-stack');
    let aside = stack.querySelector(':scope > aside.challenge-match');
    if (!aside) {
      aside = document.createElement('aside');
      aside.className = 'challenge-match';
      aside.setAttribute('aria-label', 'Score challenge');
      aside.innerHTML = '<div><p class="t-meta text-mute">Same-board challenge</p><p class="t-h3">Score to beat</p></div><strong class="t-h3">386 of 600</strong>';
      stack.prepend(aside);
    }
    const rect = aside.getBoundingClientRect();
    return { first: stack.firstElementChild === aside, height: Math.round(rect.height), border: getComputedStyle(aside).borderTopWidth, gap: Math.round(aside.nextElementSibling.getBoundingClientRect().top - rect.bottom) };
  });
}

/** The action button lies inside the first screen, the page is not wider than it, and Size Up's stage keeps room for two outlines. */
async function challengedFit(page, game, what) {
  const box = await page.evaluate(({ cta, board }) => {
    const edge = (node) => { const rect = node.getBoundingClientRect(); return { top: Math.round(rect.top * 10) / 10, bottom: Math.round(rect.bottom * 10) / 10, left: rect.left, right: rect.right }; };
    const stage = document.querySelector(`${board} .su-stage-box`);
    return { scrollY, innerHeight, innerWidth, scrollWidth: document.documentElement.scrollWidth, card: !!document.querySelector('.play-stack > aside.challenge-match:first-child'), cta: edge(document.querySelector(cta)), stage: stage ? Math.round(stage.getBoundingClientRect().height) : null, second: Math.max(0, ...[...document.querySelectorAll(`${board} .su-name-line b`)].map((node) => Math.round(node.getBoundingClientRect().height - parseFloat(getComputedStyle(node).lineHeight)))) };
  }, { cta: game.cta, board: game.board });
  check(box.card && box.scrollY === 0 && box.cta.top >= -0.5 && box.cta.bottom <= box.innerHeight + 0.5 && box.cta.left >= -0.5 && box.cta.right <= box.innerWidth + 0.5, `${what}: under the challenge card the action button lies inside the first screen (${JSON.stringify(box)})`);
  check(box.scrollWidth <= box.innerWidth + 1, `${what}: no horizontal overflow`);
  // The first board is the day's own: a name that takes a second line there takes it from the stage (size-up.css).
  if (box.stage !== null) check(box.stage + box.second >= 159 && box.second <= 22, `${what}: the stage keeps at least 160 px of height, less the second line of a long name (${box.stage}, ${box.second})`);
}

/**
 * A challenge link opens today's board with the score to beat in a card above it (`ChallengeResult`, the first child
 * of the host's stack). The link carries a token signed by the server, which no check can make, so the card's own
 * markup is put where the host renders it and the page's real sheets lay it out. A board that sizes itself by the
 * height of the screen has to give the card its room: the action stays on the first screen while sizing and in the
 * reveal, and a move that was not saved says so there, with its retry.
 */
async function challenged(browser, game, viewport) {
  const what = `${game.slug} daily ${viewport.width}x${viewport.height}, opened from a challenge link`;
  const { context, page, session, errors } = await open(browser, game, 'daily', viewport);
  try {
    const card = await challengeCard(page);
    check(card.first && card.border === '1px' && card.height >= 70 && card.gap >= 8, `${what}: the card stands above the board, laid out by the page's own sheet (${JSON.stringify(card)})`);
    await challengedFit(page, game, `${what}, first board`);
    // The first lock puts this check's own board on screen (see the header), under a line about the fresh board that a
    // player's own board does not have. One round is played to see it leave; Playwright's click may scroll to a button
    // that this line pushed down, so the page is put back to the top, where a player who never scrolled is.
    await game.touch(page);
    await page.locator(game.cta).click();
    check(await settles(page, () => [...document.querySelectorAll('[role="status"]')].some((node) => node.textContent === 'Practice was updated. Here is a fresh board.')), `${what}: the reset reply shows this check's board`);
    check((await challengeCard(page)).first, `${what}: the card is still the first child of the stack`);
    await game.touch(page);
    await page.locator(game.cta).click();
    await page.locator(`${game.board}[data-phase="reveal"]`).waitFor();
    check(await settles(page, () => ![...document.querySelectorAll('[role="status"]')].some((node) => node.textContent === 'Practice was updated. Here is a fresh board.')), `${what}: the line about the fresh board went with the first saved move`);
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(400);
    await challengedFit(page, game, `${what}, reveal`);
    if (viewport.width === 375 || viewport.width === 1280) await page.screenshot({ path: `${SHOTS}/challenged-${game.slug}-reveal-${viewport.width}x${viewport.height}.png` });
    await press(page, page.locator(game.cta));
    await page.locator(`${game.board}[data-phase="${game.open}"]`).waitFor();
    await confirmed(page);
    await challengedFit(page, game, `${what}, second round`);
    // A lock that never arrives: the error and its retry are on the first screen, wherever the status row lies. The
    // taps are a finger's (`press`): Playwright's own click would first scroll a row that holds on to the edge of the
    // screen to its place in the page.
    await game.touch(page);
    session.plan.push({ abort: true });
    await press(page, page.locator(game.cta));
    check(await settles(page, () => document.querySelector('.session-error [role="alert"]')?.textContent === 'Your move was not confirmed. Check your connection.'), `${what}: an aborted lock shows the error line`);
    await errorInside(page, `${what}, aborted lock`);
    // Inside the screen is not yet in sight: Flag Mixer's action holds on to the same edge of the screen.
    // `next dev` lays its own tools over the lower left corner of every page (the element <nextjs-portal>, which no
    // build has): what stands there is looked through, and whatever else stands over the line is named.
    const sight = await page.evaluate(() => {
      const at = (node, x) => { const rect = node.getBoundingClientRect(); return document.elementsFromPoint(rect.left + rect.width * x, rect.top + rect.height / 2).find((hit) => hit.localName !== 'nextjs-portal') ?? null; };
      const retry = document.querySelector('.session-error button'), line = document.querySelector('.session-error [role="alert"]');
      const hit = at(retry, 0.5), start = at(line, 0.05), end = at(line, 0.5);
      const named = (node) => (node ? `${node.localName}${typeof node.className === 'string' && node.className ? `.${node.className.split(' ')[0]}` : ''}` : 'nothing');
      return { retry: !!hit && retry.contains(hit), line: [start, end].every((node) => !!node && !!node.closest('.session-notice')), over: [hit, start, end].map(named) };
    });
    check(sight.retry && sight.line, `${what}: nothing stands over the error line and its retry (${JSON.stringify(sight)})`);
    if (viewport.width === 375 || viewport.width === 1280) await page.screenshot({ path: `${SHOTS}/challenged-${game.slug}-error-${viewport.width}x${viewport.height}.png` });
    await press(page, page.locator('.session-error button'));
    check(await settles(page, (board) => document.querySelector(board)?.getAttribute('data-phase') === 'reveal', game.board), `${what}: the retry shows the reveal`);
    check((await page.locator('.session-error').count()) === 0 && (await page.evaluate(() => scrollY)) === 0, `${what}: the error line is gone and the page never scrolled`);
    check(errors.length === 0, `${what}: no page error (${errors.join(' | ')})`);
    network(session, what);
  } finally {
    await context.close();
  }
}


// ── a whole board with the keyboard alone ────────────────────────────────────────────────────
/**
 * Tab to the first slider, arrows, Enter: no pointer anywhere, from the first screen to the result. The result takes
 * the focus when it opens, so a keyboard and a screen reader go on from there. It is a region and no control: it
 * wears no ring. Focus that a script moves after a key press is keyboard focus (:focus-visible), which is exactly
 * when the ring of the page's base sheet would be painted around the whole result.
 */
async function keyboardOnly(browser, game, mode, viewport) {
  const what = `${game.slug} ${mode} ${viewport.width}x${viewport.height}, keyboard only`;
  const { context, page, session, errors } = await open(browser, game, mode, viewport);
  const onFirstSlider = () => page.evaluate((selector) => document.activeElement === document.querySelector(selector), game.ranges);
  /** Three arrow presses on the slider that has the focus, away from the end it is near. */
  const arrows = async () => {
    const back = await page.evaluate(() => { const input = document.activeElement; return Number(input.value) > (Number(input.min) + Number(input.max)) / 2 + (Number(input.max) - Number(input.min)) / 3; });
    for (let i = 0; i < 3; i++) await page.keyboard.press(back ? 'ArrowLeft' : 'ArrowRight');
  };
  try {
    let reached = false;
    for (let i = 0; i < 40 && !reached; i++) { await page.keyboard.press('Tab'); reached = await onFirstSlider(); }
    check(reached, `${what}: Tab reaches the first slider`);
    // The first lock is answered with this check's own board (see the header): the board is replaced, and the keyboard stands on its first slider.
    await arrows();
    await page.keyboard.press('Enter');
    check(await settles(page, () => [...document.querySelectorAll('[role="status"]')].some((node) => node.textContent === 'Practice was updated. Here is a fresh board.')), `${what}: the first lock shows this check's board`);
    check(await settles(page, (selector) => document.activeElement === document.querySelector(selector), game.ranges), `${what}: the keyboard stands on the first slider of the fresh board`);
    for (let round = 1; round <= 5; round++) {
      await arrows();
      await page.keyboard.press('Enter');
      check(await settles(page, (board) => document.querySelector(board)?.getAttribute('data-phase') === 'reveal', game.board), `${what}: Enter locks round ${round}`);
      check(await settles(page, (selector) => document.activeElement === document.querySelector(selector), game.cta), `${what}: after the lock of round ${round} the keyboard stands on the action`);
      await page.waitForTimeout(400);
      await page.keyboard.press('Enter');
      if (round === 5) break;
      check(await settles(page, ({ board, open }) => document.querySelector(board)?.getAttribute('data-phase') === open, { board: game.board, open: game.open }), `${what}: Enter opens round ${round + 1}`);
      await confirmed(page);
      check(await settles(page, (selector) => document.activeElement === document.querySelector(selector), game.ranges), `${what}: and the keyboard stands on its first slider`);
    }
    check(await settles(page, () => !!document.querySelector('.rp')), `${what}: the last Enter opens the result`);
    check(session.view().phase === 'results' && session.revision() === 10, `${what}: ten moves were stored, every one sent by a key`);
    check(await settles(page, () => document.activeElement === document.querySelector('[role="region"][aria-label$=" result"]')), `${what}: the result region itself has the focus`);
    const focus = await page.evaluate(() => {
      const region = document.querySelector('[role="region"][aria-label$=" result"]');
      const style = getComputedStyle(region);
      return { focused: document.activeElement === region, keyboard: region.matches(':focus-visible'), outline: style.outlineStyle, shadow: style.boxShadow, label: region.getAttribute('aria-label') };
    });
    check(focus.focused && focus.label === `${registry.find((item) => item.slug === game.slug).title} result`, `${what}: it is the region "${focus.label}"`);
    check(focus.keyboard, `${what}: as keyboard focus, the kind a ring is painted for (${JSON.stringify(focus)})`);
    check(focus.outline === 'none' && focus.shadow === 'none', `${what}: and the result wears no focus ring: outline-style ${focus.outline}, box-shadow ${focus.shadow}`);
    // The keyboard goes on from there: the next stop lies inside the result.
    await page.keyboard.press('Tab');
    check(await page.evaluate(() => { const region = document.querySelector('[role="region"][aria-label$=" result"]'); return region.contains(document.activeElement) && document.activeElement !== region; }), `${what}: the next Tab stop lies inside the result`);
    check(errors.length === 0, `${what}: no page error (${errors.join(' | ')})`);
    network(session, what);
  } finally {
    await context.close();
  }
}

// ── short screens: a phone browser with its bars, a zoomed window, a phone on its side ───────
/** What a phone leaves a page while its browser shows both bars, and the narrowest phone. */
const SHORT = [{ width: 375, height: 553, phone: true }, { width: 360, height: 560, phone: true }, { width: 320, height: 568, phone: true }];
/** A desktop window at 200 percent zoom, and a phone on its side. */
const LOW = [{ width: 640, height: 450, phone: true }, { width: 667, height: 375, phone: true }];

/** The action and every slider row: where they lie, and what a press on the part of each row that is in sight would reach. */
const reach = (page, game) => page.evaluate(({ rows, cta }) => {
  const through = (x, y) => document.elementsFromPoint(x, y).find((hit) => hit.localName !== 'nextjs-portal') ?? null;
  const named = (node) => (node ? `${node.localName}${typeof node.className === 'string' && node.className ? `.${node.className.split(' ')[0]}` : ''}` : 'nothing');
  const button = document.querySelector(cta);
  const action = button.getBoundingClientRect();
  return {
    innerHeight, innerWidth, scrollY: Math.round(scrollY), scrollWidth: document.documentElement.scrollWidth,
    action: { top: Math.round(action.top * 10) / 10, bottom: Math.round(action.bottom * 10) / 10, held: getComputedStyle(button.parentElement).position },
    rows: [...document.querySelectorAll(rows)].map((row) => {
      const box = row.getBoundingClientRect();
      const top = Math.max(box.top, 0), bottom = Math.min(box.bottom, innerHeight);
      // a row under the fold is reached by scrolling; whatever of a row is in sight must be the thing a press there reaches
      const hit = bottom - top >= 8 ? through(box.left + box.width / 2, (top + bottom) / 2) : null;
      return { top: Math.round(box.top), bottom: Math.round(box.bottom), own: bottom - top < 8 || (!!hit && row.contains(hit)), reached: named(hit) };
    }),
  };
}, { rows: game.rows, cta: game.cta });

/**
 * A board that sizes itself by the height of the screen has least to give here. Where it fits (`firstScreen`) the
 * action is on the first screen; everywhere the action stands under the sliders and never over them, in no layout is
 * it held to the edge of the screen, and the outcome of a lock is not under it either.
 */
async function shortScreen(browser, game, viewport, { card = false, firstScreen = false } = {}) {
  const what = `${game.slug} ${viewport.width}x${viewport.height}${card ? ', opened from a challenge link' : ''}, a short screen`;
  const { context, page, session, errors } = await open(browser, game, card ? 'daily' : 'practice', viewport);
  try {
    if (card) check((await challengeCard(page)).first, `${what}: the card stands above the board`);
    const first = await reach(page, game);
    if (firstScreen) check(first.scrollY === 0 && first.action.top >= -0.5 && first.action.bottom <= first.innerHeight + 0.5, `${what}: the action lies inside the first screen (${JSON.stringify(first.action)} in ${first.innerHeight})`);
    check(first.rows.length >= 1 && first.rows.every((row) => row.own), `${what}: nothing lies over a slider: a press on a row reaches the row (${JSON.stringify(first.rows)})`);
    check(first.action.top >= first.rows[first.rows.length - 1].bottom - 0.5 && first.action.held !== 'sticky' && first.action.held !== 'fixed', `${what}: the action stands under the last slider and is not held to the edge of the screen (${JSON.stringify(first.action)}, last slider to ${first.rows[first.rows.length - 1].bottom})`);
    check(first.scrollWidth <= first.innerWidth + 1, `${what}: no horizontal overflow`);
    // Scrolled to its end the page shows the action, and still nothing lies over a slider that is in sight.
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(150);
    const end = await reach(page, game);
    check(end.action.top >= -0.5 && end.action.bottom <= end.innerHeight + 0.5, `${what}: at the end of the page the action is in sight (${JSON.stringify(end.action)} in ${end.innerHeight})`);
    check(end.rows.every((row) => row.own), `${what}: and no slider in sight lies under anything (${JSON.stringify(end.rows)})`);
    await page.evaluate(() => scrollTo(0, 0));
    // The reveal (of this check's board, after the reset reply): the word, the points and the sentence are not under the action.
    await game.touch(page);
    await page.locator(game.cta).click();
    check(await settles(page, () => [...document.querySelectorAll('[role="status"]')].some((node) => node.textContent === 'Practice was updated. Here is a fresh board.')), `${what}: the reset reply shows this check's board`);
    await game.touch(page);
    await page.locator(game.cta).click();
    check(await settles(page, (board) => document.querySelector(board)?.getAttribute('data-phase') === 'reveal', game.board), `${what}: a lock shows the reveal`);
    await page.waitForTimeout(400);
    const out = await page.evaluate(({ board, cta }) => {
      const action = document.querySelector(cta), block = document.querySelector(`${board} .fm-out, ${board} .su-out`);
      return { blockBottom: Math.round(block.getBoundingClientRect().bottom), actionTop: Math.round(action.getBoundingClientRect().top), held: getComputedStyle(action.parentElement).position, wide: document.documentElement.scrollWidth > innerWidth + 1 };
    }, { board: game.board, cta: game.cta });
    check(out.actionTop >= out.blockBottom - 0.5 && out.held !== 'sticky' && out.held !== 'fixed' && !out.wide, `${what}: in the reveal the action follows the word, the points and the sentence (${JSON.stringify(out)})`);
    check(errors.length === 0, `${what}: no page error (${errors.join(' | ')})`);
    network(session, what);
  } finally {
    await context.close();
  }
}

// ── a name with a hyphen in the question ─────────────────────────────────────────────────────
/**
 * Two countries of the pool are written with a hyphen. The question is balanced over its lines, and the most even
 * break of "How big is Guinea-Bissau next to Italy?" on a phone is the one after the hyphen: the name would stand on
 * two lines. A name of one word stays whole. Board 207 opens with that pair, board 333 with the other name next to a
 * first country as short (Timor-Leste next to Cuba). That each name would break is measured, by taking the class that
 * holds it away.
 */
sizeUp.names = async function names(browser) {
  for (const [seed, name] of [[207, 'Guinea-Bissau'], [333, 'Timor-Leste']]) {
    let broken = 0;
    for (const viewport of [{ width: 320, height: 568, phone: true }, { width: 360, height: 640, phone: true }, VIEWPORTS[0]]) {
      const what = `size-up ${viewport.width}x${viewport.height}, ${name} in the question`;
      const { context, page, session, errors } = await open(browser, sizeUp, 'practice', viewport, { seed });
      try {
        await adopt(page, sizeUp, session, what);
        const asked = await page.evaluate(() => {
          const title = document.querySelector('.su-title');
          const lineHeight = parseFloat(getComputedStyle(title).lineHeight);
          const seen = {
            names: [...title.querySelectorAll('b')].map((node) => ({ text: node.textContent, boxes: node.getClientRects().length })),
            lines: Math.round(title.getBoundingClientRect().height / lineHeight), wide: document.documentElement.scrollWidth > innerWidth + 1,
          };
          const held = title.querySelector('b.su-whole');
          held?.classList.remove('su-whole');
          const free = held?.getClientRects().length ?? 0;
          held?.classList.add('su-whole');
          return { ...seen, free };
        });
        if (asked.free === 2) broken += 1;
        check(asked.names.length === 2 && asked.names[0].text === name, `${what}: this check's board asks for it (${JSON.stringify(asked.names)})`);
        check(asked.names.every((item) => /\s/.test(item.text) || item.boxes === 1), `${what}: a name of one word stands on one line (${JSON.stringify(asked.names)})`);
        check(asked.lines <= 2 && !asked.wide, `${what}: the question still takes two lines at most and the page is no wider than the screen (${JSON.stringify(asked)})`);
        check(errors.length === 0, `${what}: no page error (${errors.join(' | ')})`);
      } finally {
        await context.close();
      }
    }
    check(broken > 0, `size-up, ${name} in the question: without the class that holds it the name would break on ${broken} of the three phones`);
  }
};

// ── every pair the dealer can deal ───────────────────────────────────────────────────────────
/**
 * What a board writes and draws about a pair fits the room kept for it, for every pair of the pool, in the page's own
 * blocks and not on a board each:
 *   the words of the mark cost no question a line: its block is as tall with the mark of that pair as with the short "x2";
 *   the fact of a reveal takes the lines its block is made for (three on the narrowest phones, two on a phone, one from a
 *   tablet on), so the action under it never moves;
 *   a name takes two lines at most, and in the room it leaves the stage the smaller country of the pair can still be seen
 *   at the true sizes: its longer side is SMALLEST_DRAWN pixels at least, on the smallest phone with its bars showing;
 *   the key of a reveal is one line, whatever the size it repeats.
 */
const SMALLEST_DRAWN = 12;
sizeUp.everyPair = async function everyPair(browser) {
  const pool = sizeUpPool();
  const pairs = pool.filter((country) => REFERENCE_ISO3.includes(country.iso3)).flatMap((reference) => pool.filter((target) => pairable(reference, target)).map((target) => ({ code: `${reference.iso3}:${target.iso3}`, target: sizeRules.heldName(target.called), reference: sizeRules.heldName(reference.called), mark: doubledMark(target.called, reference.called), fact: sizeRules.factLine(reference, target), names: [reference.name, target.name], side: trueSide(reference, target) })));
  const worded = pairs.filter((pair) => pair.mark === '2× points').length;
  /** The longest text a size on the slider has, beside any first country at any step. */
  const longest = pool.filter((country) => REFERENCE_ISO3.includes(country.iso3)).flatMap((reference) => Array.from({ length: 2 * sizeRules.SLIDER_STEPS + 1 }, (_, i) => sizeRules.formatGuess(sizeRules.areaForStep(reference.area, i - sizeRules.SLIDER_STEPS)))).reduce((best, text) => (text.length > best.length ? text : best), '');
  check(pairs.length > 3000 && worded > 0.9 * pairs.length && pairs.every((pair) => pair.mark === '2× points' || pair.mark === '×2'), `size-up: the mark names points beside nine pairs in ten (${worded} of ${pairs.length})`);
  await inLanes([...SHORT, { width: 344, height: 882, phone: true }, { width: 360, height: 740, phone: true }, ...VIEWPORTS], async (viewport) => {
    const what = `size-up ${viewport.width}x${viewport.height}, every pair`;
    const { context, page, errors } = await open(browser, sizeUp, 'practice', viewport);
    try {
      const { taller, longer, most, tallNames, small, keyFits } = await page.evaluate(({ list, view, least, longest }) => {
        const title = document.querySelector('.su-title'), ask = document.querySelector('.su-ask');
        const name = (text) => `<b${text.includes('-') && !/\s/.test(text) ? ' class="su-whole"' : ''}>${text}</b>`;
        const tall = (pair, mark) => { title.innerHTML = `How big is ${name(pair.target)} next\u00a0to ${name(pair.reference)}? <span class="su-multiplier t-meta">${mark}</span>`; return ask.getBoundingClientRect().height; };
        const taller = list.filter((pair) => tall(pair, pair.mark) > tall(pair, '×2') + 0.5).map((pair) => pair.code);
        const out = document.createElement('div'), fact = document.createElement('p');
        out.className = 'su-out';
        fact.className = 'su-fact t-body';
        out.append(fact);
        document.querySelector('.su-foot').prepend(out);
        const line = parseFloat(getComputedStyle(fact).lineHeight), most = innerWidth < 360 ? 3 : innerWidth < 768 ? 2 : 1;
        const longer = list.filter((pair) => { fact.textContent = pair.fact; return fact.getBoundingClientRect().height > most * line + 0.5; }).map((pair) => pair.code);
        // The key of a reveal beside the longest text a guess can have.
        const key = document.createElement('p');
        key.className = 'su-key t-meta';
        key.innerHTML = `<i class="su-key-truth"></i><span>true size</span><i class="su-key-ghost su-key-pale su-key-over"></i><span>your guess, <span class="num">${longest}</span></span>`;
        out.replaceChildren(key);
        const edges = [...key.children].map((node) => node.getBoundingClientRect()), frame = document.querySelector('.su').getBoundingClientRect();
        const keyFits = key.getBoundingClientRect().height < 1.5 * parseFloat(getComputedStyle(key).lineHeight) && Math.min(...edges.map((edge) => edge.left)) >= frame.left - 0.5 && Math.max(...edges.map((edge) => edge.right)) <= frame.right + 0.5;
        out.remove();
        const [first, second] = [...document.querySelectorAll('.su-name-line b')], room = document.querySelector('.su-stage-box');
        const nameLine = parseFloat(getComputedStyle(first).lineHeight), tallNames = [], small = [];
        for (const pair of list) {
          [first.textContent, second.textContent] = pair.names;
          if (Math.max(first.getBoundingClientRect().height, second.getBoundingClientRect().height) > 2 * nameLine + 0.5) tallNames.push(pair.code);
          const box = room.getBoundingClientRect(), drawn = pair.side * Math.min(box.width / view.width, box.height / view.height);
          if (drawn < least) small.push(`${pair.code} ${drawn.toFixed(1)}`);
        }
        return { taller, longer, most, tallNames, small, keyFits };
      }, { list: pairs, view: { width: sizeRules.STAGE_W, height: sizeRules.STAGE_H }, least: SMALLEST_DRAWN, longest });
      check(keyFits, `${what}: the key of a reveal takes one line inside the board, with a guess of ${longest} too`);
      check(taller.length === 0, `${what}: no question is a line taller for the mark of the doubled round (${taller.length}: ${taller.slice(0, 5).join(', ')})`);
      check(longer.length === 0, `${what}: no fact takes more than ${most} line${most > 1 ? 's' : ''} (${longer.length}: ${longer.slice(0, 5).join(', ')})`);
      check(tallNames.length === 0, `${what}: no name takes a third line from the stage (${tallNames.length}: ${tallNames.slice(0, 5).join(', ')})`);
      check(small.length === 0, `${what}: at the true sizes the smaller country is ${SMALLEST_DRAWN} px long at least (${small.length}: ${small.slice(0, 5).join(', ')})`);
      check(errors.length === 0, `${what}: no page error (${errors.join(' | ')})`);
    } finally {
      await context.close();
    }
  });
};

// ── the most distant pairs ───────────────────────────────────────────────────────────────────
/**
 * Boards that open with the most distant pairs: a small country drawn as small as the dealer allows (Eswatini, a
 * fifteenth of New Zealand), the longest names (the Central African Republic, a fifteenth of the United States) and a
 * wide, scattered country at 14 times Greece (Indonesia). At every size of this check and on the short screens: at both
 * ends of the slider and at the true size both shapes lie inside the stage, the two names and what stands under them are
 * whole and apart, nothing under the stage moves, and in the reveal the smaller country can still be seen.
 */
const FAR_BOARDS = [[431, 'Eswatini next to New Zealand'], [1371, 'Central African Republic next to the United States'], [8297, 'Indonesia next to Greece']];
/** The pair whose smaller country is drawn smallest of all: Iceland, the first country, beside the long Chile. */
const SMALLEST_BOARD = [7040, 'Chile next to Iceland'];
sizeUp.far = async function far(browser) {
  const look = (page) => page.evaluate(() => {
    const text = (node) => { const range = document.createRange(); range.selectNodeContents(node); const rects = [...range.getClientRects()].filter((rect) => rect.width > 0); return { left: Math.min(...rects.map((rect) => rect.left)), right: Math.max(...rects.map((rect) => rect.right)), bottom: Math.max(...rects.map((rect) => rect.bottom)) }; };
    const board = document.querySelector('.su').getBoundingClientRect();
    const [first, second] = [...document.querySelectorAll('.su-name')].map((node) => {
      const parts = [node.querySelector('.su-name-line b'), node.querySelector('.su-area')].map(text);
      return { left: Math.min(...parts.map((part) => part.left)), right: Math.max(...parts.map((part) => part.right)), bottom: Math.max(...parts.map((part) => part.bottom)), area: node.querySelector('.su-area').textContent };
    });
    const at = (selector) => Math.round((document.querySelector(selector).getBoundingClientRect().top - board.top) * 10) / 10;
    return { left: board.left, right: board.right, stageTop: document.querySelector('.su-stage-box').getBoundingClientRect().top, first, second, foot: at('.su-foot'), action: at('.su-cta'), wide: document.documentElement.scrollWidth > innerWidth + 1 };
  });
  const whole = (seen) => !seen.wide && seen.first.left >= seen.left - 0.5 && seen.second.right <= seen.right + 0.5 && seen.first.right <= seen.second.left - 4 && Math.max(seen.first.bottom, seen.second.bottom) <= seen.stageTop + 0.5;
  const longer = (page, selector) => page.locator(`.su ${selector}`).evaluate((node) => { const box = node.getBoundingClientRect(); return Math.max(box.width, box.height); });
  for (const [seed, pair] of FAR_BOARDS) {
    await inLanes([...VIEWPORTS, ...SHORT], async (viewport) => {
      const what = `size-up ${viewport.width}x${viewport.height}, ${pair}`;
      const { context, page, session, errors } = await open(browser, sizeUp, 'practice', viewport, { seed });
      try {
        await adopt(page, sizeUp, session, what);
        const { reference, target } = session.state().rounds[0];
        const truth = Math.round(sizeRules.truthStep(reference.area, target.area));
        check(Math.abs(truth) >= 140 && Math.abs(truth) <= 160, `${what}: this check's board opens with a distant pair (step ${truth})`);
        const rest = await look(page);
        for (const step of [truth, -sizeRules.SLIDER_STEPS, sizeRules.SLIDER_STEPS]) {
          await setStep(page, step);
          const seen = await look(page), drawn = await stageOf(page);
          check((await stepOf(page)) === step && insideStage(drawn), `${what}: at step ${step} both shapes lie inside the stage (${JSON.stringify(drawn)})`);
          check(whole(seen), `${what}: at step ${step} both names and the sizes under them are whole and apart (${JSON.stringify(seen)})`);
          check(seen.foot === rest.foot && seen.action === rest.action, `${what}: at step ${step} the slider and the action stand where they stood (${rest.foot}, ${rest.action} to ${seen.foot}, ${seen.action})`);
        }
        // The lock on the wrong side of the middle, the reveal with the most to show: the guess at one end, the truth near the other.
        await setStep(page, truth < 0 ? 60 : -60);
        await page.locator(sizeUp.cta).click();
        check(await settles(page, (board) => document.querySelector(board)?.getAttribute('data-phase') === 'reveal', sizeUp.board), `${what}: the lock shows the reveal`);
        await page.waitForTimeout(1350);
        const after = await look(page), drawn = await stageOf(page);
        check(insideStage(drawn) && drawn.ghosts.length === (truth < 0 ? 2 : 1), `${what}: in the reveal the true size and the guess lie inside the stage (${JSON.stringify(drawn)})`);
        check(whole(after) && after.second.area === sizeRules.formatArea(target.area) && after.action === rest.action, `${what}: the names and the true area are whole, and the action stands where it stood (${JSON.stringify(after)})`);
        check(session.view().round.points <= 20, `${what}: a guess on the wrong side of a distant pair is worth next to nothing (${session.view().round.points} points)`);
        await sizeUp.reveal(page, session.view(), `${what}, reveal`);
        check(errors.length === 0, `${what}: no page error (${errors.join(' | ')})`);
        network(session, what);
      } finally {
        await context.close();
      }
    });
  }
  // The size the dealer's floor promises, on the smallest stage: a lock at the true size, and the smaller country measured.
  await inLanes([...FAR_BOARDS, SMALLEST_BOARD], async ([seed, pair]) => {
    const viewport = SHORT[2], what = `size-up ${viewport.width}x${viewport.height}, ${pair} at the true size`;
    const { context, page, session } = await open(browser, sizeUp, 'practice', viewport, { seed });
    try {
      await adopt(page, sizeUp, session, what);
      const { reference, target } = session.state().rounds[0];
      await setStep(page, Math.round(sizeRules.truthStep(reference.area, target.area)));
      await page.locator(sizeUp.cta).click();
      await settles(page, (board) => document.querySelector(board)?.getAttribute('data-phase') === 'reveal', sizeUp.board);
      await page.waitForTimeout(1350);
      const drawn = Math.min(await longer(page, '.su-ref'), await longer(page, '.su-guess'));
      check(session.view().round.points >= 99 && drawn >= SMALLEST_DRAWN && trueSide(reference, target) >= sizeRules.TRUE_MIN_SIDE, `${what}: the smaller country is ${drawn.toFixed(1)} px long, ${SMALLEST_DRAWN} at least (${session.view().round.points} points)`);
      if (seed === SMALLEST_BOARD[0]) check(trueSide(reference, target) < sizeRules.TRUE_MIN_SIDE * 1.02, `${what}: and no pair is drawn smaller than this one (${trueSide(reference, target).toFixed(1)} units for a floor of ${sizeRules.TRUE_MIN_SIDE})`);
    } finally {
      await context.close();
    }
  });
};

// ── a finger on a slider ─────────────────────────────────────────────────────────────────────
/** One finger through the DevTools protocol: down at the first point, along the others, up. Real touch input, so the browser decides what scrolls. */
async function finger(client, path, pause = 24) {
  const [start, ...rest] = path;
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: start.x, y: start.y, id: 1 }] });
  for (const point of rest) {
    await sleep(pause);
    await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: point.x, y: point.y, id: 1 }] });
  }
  await sleep(pause);
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const line = (from, to, steps = 10) => Array.from({ length: steps + 1 }, (_, i) => ({ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }));
const scrolled = (page) => page.evaluate(() => Math.round(scrollY));
const toTop = async (page) => { await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(120); };

/**
 * A thumb in the hand (src/games/estimate-slide.ts, proven number by number in check-estimate-slide.ts), here with the
 * browser's own touch input. Both games are won by the last few pixels, so a finger must be able to correct by one:
 *   a tap on the thumb, beside its centre too, changes nothing;
 *   pressed beside its centre and led on pixel by pixel, the thumb starts where it stands and never leaps;
 *   both ends of the slider are in reach of a finger that stays on the screen.
 * `thumb()` is where the thumb's centre is now, `value()` the slider's value, `per` its values to a pixel.
 */
async function thumbInHand(page, client, what, { thumb, value, per, min, max, label }) {
  const before = { value: await value(), label: await label() };
  for (const beside of [0, 11, -11]) {
    const at = await thumb();
    await finger(client, [{ x: at.x + beside, y: at.y }]);
  }
  await page.waitForTimeout(120);
  const tapped = { value: await value(), label: await label() };
  check(JSON.stringify(tapped) === JSON.stringify(before), `${what}: a tap on the thumb, 11 px beside its centre too, changes nothing (${JSON.stringify(before)} to ${JSON.stringify(tapped)})`);
  // The way with more room, one pixel a move, first pressed beside the centre on the side the finger leaves.
  const width = await page.evaluate(() => innerWidth), start = await thumb(), way = start.x < width / 2 ? 1 : -1, px = 44;
  const seen = [before.value];
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: start.x - way * 9, y: start.y, id: 1 }] });
  for (let i = 1; i <= px; i++) {
    await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start.x - way * 9 + way * i, y: start.y, id: 1 }] });
    seen.push(await value());
  }
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const leaps = seen.slice(1).map((now, i) => (now - seen[i]) * way), travelled = (seen[seen.length - 1] - before.value) * way;
  // The browser and the slider keep the first pixels to see which way the finger goes: up to 16, one move more, and no more.
  check(leaps.every((leap) => leap >= 0 && leap <= Math.ceil(per) + 1) && travelled >= (px - 18) * per - 1 && travelled <= px * per + 1, `${what}: pressed 9 px beside its centre and led on for ${px} px, the thumb follows pixel by pixel and never leaps (${seen.join(', ')})`);
  for (const [end, x, wanted] of [['left', 3, min], ['right', width - 3, max]]) {
    const at = await thumb();
    await finger(client, line(at, { x, y: at.y + 3 }, 14), 12);
    await page.waitForTimeout(80);
    check((await value()) === wanted, `${what}: a finger that takes the thumb to the ${end} edge of the screen reaches the end of the slider (${await value()} for ${wanted})`);
  }
}

/**
 * A finger that lands on a slider may be on its way down the page. Nothing is taken from it until it has moved
 * sideways or left again where it landed; a finger that goes up or down scrolls the page, where there is page to
 * scroll, and changes nothing. On a daily a changed value is one press on "Lock in" away from a round that cannot be
 * played again. The board is the server's first: no move is sent.
 */
flagMixer.fingers = async function fingers(browser, viewport) {
  const game = flagMixer, what = `flag-mixer ${viewport.width}x${viewport.height}, a finger on the sliders`;
  const { context, page, session, errors } = await open(browser, game, 'practice', viewport);
  try {
    const client = await context.newCDPSession(page);
    const rows = page.locator('.fm-row');
    const values = () => page.locator('.fm-range').evaluateAll((inputs) => inputs.map((input) => Number(input.value)));
    const state = async () => ({ values: await values(), label: await labelOf(page, game), hatch: await page.locator('.fm-stage').getAttribute('data-hatch'), scrollY: await scrolled(page) });
    const opened = await state();
    const canScroll = await page.evaluate(() => document.documentElement.scrollHeight > innerHeight + 20);
    const boxes = async (index) => ({ track: await rows.nth(index).locator('.fm-track').boundingBox(), word: await rows.nth(index).locator('.fm-cap label').boundingBox(), number: await rows.nth(index).locator('.fm-cap span').boundingBox() });
    const hue = await boxes(0), vivid = await boxes(1);
    const untouched = (seen) => JSON.stringify(seen.values) === JSON.stringify(opened.values) && seen.label === 'Mix the colour first' && seen.hatch === 'on';
    // The words of a caption are no slider: a tap on "Hue", or on the value at the other end of the line, does nothing.
    await finger(client, [{ x: hue.word.x + hue.word.width / 2, y: hue.word.y + hue.word.height / 2 }]);
    await finger(client, [{ x: vivid.number.x + vivid.number.width / 2, y: vivid.number.y + vivid.number.height / 2 }]);
    await page.waitForTimeout(200);
    const tapped = await state();
    check(untouched(tapped), `${what}: a tap on a word of a caption line changes nothing (${JSON.stringify(tapped)} against ${JSON.stringify(opened)})`);
    // Up the screen from the middle of a track, the way a page is scrolled down, and down again from another.
    // Away from the thumb, wherever this board opens: a press on it would take hold of it (thumbInHand below).
    const spot = Math.abs(opened.values[0] / 359 - 0.7) > 0.12 ? 0.7 : 0.35;
    const from = { x: hue.track.x + hue.track.width * spot, y: hue.track.y + hue.track.height / 2 };
    await finger(client, line(from, { x: from.x + 6, y: from.y - 150 }));
    await page.waitForTimeout(250);
    const up = await state();
    check(untouched(up), `${what}: a finger that goes up the screen from the hue track changes nothing (${JSON.stringify(up)})`);
    if (canScroll) check(up.scrollY > 20, `${what}: and the page scrolled under it (${up.scrollY} px)`);
    const back = { x: vivid.track.x + vivid.track.width * 0.2, y: vivid.track.y + vivid.track.height / 2 - up.scrollY };
    await finger(client, line(back, { x: back.x - 5, y: back.y + 150 }));
    await page.waitForTimeout(250);
    const down = await state();
    check(untouched(down), `${what}: nor does one that goes down the screen from the vividness track (${JSON.stringify(down)})`);
    await toTop(page);
    // A tap on a track sets the value where it landed, and the keyboard stands on that slider.
    await finger(client, [from]);
    await page.waitForTimeout(200);
    const tap = await state();
    check(Math.abs(tap.values[0] - Math.round(spot * 359)) <= 4 && tap.values[1] === opened.values[1] && tap.label === 'Lock in', `${what}: a tap on the hue track sets the hue where the finger landed (${tap.values[0]} for ${Math.round(spot * 359)})`);
    check(await page.evaluate(() => document.activeElement === document.querySelector('.fm-range')), `${what}: and the keyboard stands on the hue slider`);
    // A sideways drag follows the finger, although the finger wanders a little up or down.
    const thumb = { x: vivid.track.x + (tap.values[1] / 100) * vivid.track.width, y: vivid.track.y + vivid.track.height / 2 };
    const reachX = tap.values[1] > 60 ? -vivid.track.width * 0.3 : vivid.track.width * 0.3;
    await finger(client, line(thumb, { x: thumb.x + reachX, y: thumb.y + 5 }));
    await page.waitForTimeout(200);
    const drag = await state();
    // The first pixels, up to 16 of them, are what it takes to see which way the finger goes; the thumb does not make them up.
    const travelled = (drag.values[1] - tap.values[1]) * Math.sign(reachX), kept = (100 * 16) / vivid.track.width;
    check(travelled <= 31 && travelled >= 29 - kept - 1 && drag.scrollY === 0, `${what}: a sideways drag on the vividness track moves it with the finger (${tap.values[1]} to ${drag.values[1]}, 30 less ${kept.toFixed(1)} at most) and the page stays`);
    const light = await boxes(2);
    await thumbInHand(page, client, `${what}, lightness`, {
      thumb: async () => ({ x: light.track.x + ((await values())[2] / 100) * light.track.width, y: light.track.y + light.track.height / 2 }),
      value: async () => (await values())[2], per: 100 / light.track.width, min: 0, max: 100, label: () => labelOf(page, game),
    });
    check(session.posts.filter((record) => record.name !== 'recordUsageBatch').length === 0 && errors.length === 0, `${what}: nothing was sent, no page error (${errors.join(' | ')})`);
  } finally {
    await context.close();
  }
};

sizeUp.fingers = async function fingers(browser, viewport) {
  const game = sizeUp, what = `size-up ${viewport.width}x${viewport.height}, a finger on the slider`;
  const { context, page, session, errors } = await open(browser, game, 'practice', viewport);
  try {
    const client = await context.newCDPSession(page);
    const track = await page.locator('.su-range input').boundingBox();
    const y = track.y + track.height / 2;
    // The thumb is 28 px wide and its centre travels the track less one thumb.
    const xAt = (step) => track.x + 14 + ((step + sizeRules.SLIDER_STEPS) / (2 * sizeRules.SLIDER_STEPS)) * (track.width - 28);
    const perPx = (2 * sizeRules.SLIDER_STEPS) / (track.width - 28);
    const state = async () => ({ step: await stepOf(page), label: await labelOf(page, game), scrollY: await scrolled(page) });
    const canScroll = await page.evaluate(() => document.documentElement.scrollHeight > innerHeight + 20);
    const untouched = (seen) => seen.step === sizeRules.START_STEP && seen.label === 'Resize it first';
    // Up the screen from the track, 40 steps beside the thumb: the way a page is scrolled down to reach the action.
    await finger(client, line({ x: xAt(40), y }, { x: xAt(40) + 6, y: y - 150 }));
    await page.waitForTimeout(250);
    const up = await state();
    check(untouched(up), `${what}: a finger that goes up the screen from the track changes nothing: the size stays and the action still waits (${JSON.stringify(up)})`);
    if (canScroll) check(up.scrollY > 20, `${what}: and the page scrolled under it (${up.scrollY} px)`);
    await finger(client, line({ x: xAt(-40), y: y - up.scrollY }, { x: xAt(-40) - 5, y: y - up.scrollY + 150 }));
    await page.waitForTimeout(250);
    const down = await state();
    check(untouched(down), `${what}: nor does one that goes down the screen (${JSON.stringify(down)})`);
    await toTop(page);
    // Taken hold of and let go again the thumb has set no size: the round is still untouched.
    await finger(client, [{ x: xAt(sizeRules.START_STEP) + 10, y }]);
    await page.waitForTimeout(200);
    const held = await state();
    check(untouched(held), `${what}: a tap on the waiting thumb leaves the round untouched (${JSON.stringify(held)})`);
    // A tap sets the size where it landed.
    await finger(client, [{ x: xAt(-50), y }]);
    await page.waitForTimeout(200);
    const tap = await state();
    check(Math.abs(tap.step + 50) <= 3 && tap.label === 'Lock in', `${what}: a tap on the track sets the size where the finger landed (step ${tap.step} for -50)`);
    // A sideways drag from the thumb follows the finger, although the finger wanders a little up or down.
    await finger(client, line({ x: xAt(tap.step), y }, { x: xAt(tap.step) + 40 / perPx, y: y + 5 }));
    await page.waitForTimeout(200);
    const drag = await state();
    // The first pixels, up to 16 of them, are what it takes to see which way the finger goes; the thumb does not make them up.
    check(drag.step - tap.step <= 42 && drag.step - tap.step >= 38 - 16 * perPx - 2 && drag.scrollY === 0, `${what}: a sideways drag moves the size with the finger (step ${tap.step} to ${drag.step}, 40 less ${(16 * perPx).toFixed(0)} at most) and the page stays`);
    await thumbInHand(page, client, what, { thumb: async () => ({ x: xAt(await stepOf(page)), y }), value: () => stepOf(page), per: perPx, min: -sizeRules.SLIDER_STEPS, max: sizeRules.SLIDER_STEPS, label: () => labelOf(page, game) });
    // A finger on "Smaller": a tap is one press, a finger that stays goes on until it leaves, and no menu opens under it.
    const button = await page.locator('.su-step', { hasText: 'Smaller' }).boundingBox(), on = { x: button.x + button.width / 2, y: button.y + button.height / 2 };
    const full = await stepOf(page);
    await finger(client, [on]);
    await page.waitForTimeout(120);
    const once = await stepOf(page);
    await page.evaluate(() => { window.__menus = []; addEventListener('contextmenu', (event) => window.__menus.push(event.defaultPrevented), { capture: false }); });
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: on.x, y: on.y, id: 1 }] });
    await page.waitForTimeout(1100);
    const during = await stepOf(page);
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(150);
    const letGo = await stepOf(page);
    await page.waitForTimeout(300);
    const menus = await page.evaluate(() => window.__menus);
    check(once === full - PRESS_STEPS && during <= once - 16 && letGo <= during && letGo >= during - 8 && (await stepOf(page)) === letGo && menus.every(Boolean), `${what}: a tap on "Smaller" is one press, a finger that stays on it goes on until it leaves (${full}, ${once}, ${during}, ${letGo}, ${await stepOf(page)}; menus kept shut ${JSON.stringify(menus)})`);
    check(session.posts.filter((record) => record.name !== 'recordUsageBatch').length === 0 && errors.length === 0, `${what}: nothing was sent, no page error (${errors.join(' | ')})`);
  } finally {
    await context.close();
  }
};

// ── forced colours ───────────────────────────────────────────────────────────────────────────
const channels = (colour) => (String(colour).match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
const luminance = (colour) => { const [r, g, b] = channels(colour).map((value) => { const c = value / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** The contrast of two colours as WCAG counts it, 1 to 21. */
const contrast = (a, b) => { const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (light + 0.05) / (dark + 0.05); };
/** A colour with a hue of its own, not a grey of the system. */
const chromatic = (colour) => { const [r, g, b] = channels(colour); return Math.max(r, g, b) - Math.min(r, g, b) >= 30; };
/** Computed values of the first node a selector finds, or null. */
const styled = (page, selector, properties) => page.evaluate(({ selector: css, properties: names }) => {
  const node = document.querySelector(css);
  if (!node) return null;
  const style = getComputedStyle(node);
  return Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name)]));
}, { selector, properties });

flagMixer.forced = async function forced(page, sys, what, phase) {
  if (phase === 'open') {
    const art = await styled(page, '.fm-stage .fm-art', ['forced-color-adjust', 'color']);
    const edge = await styled(page, '.fm-stage .fm-art-edge', ['stroke']);
    check(art?.['forced-color-adjust'] === 'none' && chromatic(art.color) && edge?.stroke === sys.canvasText, `${what}: the flag keeps its colours, the mix included, inside a line in the text colour (${JSON.stringify({ art, edge })})`);
    const tracks = await page.evaluate(() => [...document.querySelectorAll('.fm-track')].map((node) => { const style = getComputedStyle(node); return { adjust: style.forcedColorAdjust, image: style.backgroundImage.slice(0, 16), outline: `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`, shadow: style.boxShadow }; }));
    check(tracks.length === 3 && tracks.every((track) => track.adjust === 'none' && track.image.startsWith('linear-gradient') && track.shadow === 'none' && track.outline === `solid 1px ${sys.canvasText}`), `${what}: the three tracks are painted, each inside a line (${JSON.stringify(tracks)})`);
    const thumb = await styled(page, '.fm-thumb', ['border-top-color', 'background-color']);
    check(thumb?.['border-top-color'] === sys.canvasText && thumb['background-color'] === sys.canvas, `${what}: a thumb is a ring in the text colour on the canvas colour (${JSON.stringify(thumb)})`);
    const action = await styled(page, '.fm-cta', ['border-top-width', 'border-top-style']);
    check(action?.['border-top-width'] === '1px' && action['border-top-style'] === 'solid', `${what}: the waiting action, whose edge was a shadow, has a line (${JSON.stringify(action)})`);
  } else if (phase === 'focus') {
    const ring = await page.evaluate(() => { const style = getComputedStyle(document.querySelector('.fm-range:focus + .fm-thumb') ?? document.body); return `${style.outlineStyle} ${style.outlineWidth}`; });
    check(ring === 'solid 2px', `${what}: the thumb of the slider that has the keyboard wears an outline, its shadow is not painted here (${ring})`);
  } else if (phase === 'reveal') {
    const seam = await page.evaluate(() => ({ parts: [...document.querySelectorAll('.fm-seam i')].map((node) => ({ adjust: getComputedStyle(node).forcedColorAdjust, shown: getComputedStyle(node).backgroundColor, written: node.style.backgroundColor })), border: getComputedStyle(document.querySelector('.fm-seam')).borderTopWidth }));
    check(seam.parts.length === 2 && seam.parts.every((part) => part.adjust === 'none' && part.shown === part.written && chromatic(part.shown)) && seam.border === '1px', `${what}: the two colours of the reveal are the mix and the true shade, inside a line (${JSON.stringify(seam)})`);
    const flags = await page.evaluate(() => [...document.querySelectorAll('.fm-pair .fm-art')].map((node) => getComputedStyle(node).forcedColorAdjust));
    check(flags.length === 2 && flags.every((adjust) => adjust === 'none'), `${what}: both flags keep their colours`);
  } else {
    const chips = await page.evaluate(() => [...document.querySelectorAll('.rrow.fm-review .fm-swatch')].map((chip) => ({ border: getComputedStyle(chip).borderTopWidth, parts: [...chip.querySelectorAll('i')].map((node) => ({ adjust: getComputedStyle(node).forcedColorAdjust, same: getComputedStyle(node).backgroundColor === node.style.backgroundColor })) })));
    check(chips.length === 5 && chips.every((chip) => chip.border === '1px' && chip.parts.length === 2 && chip.parts.every((part) => part.adjust === 'none' && part.same)), `${what}: the review shows the two shades of every row as mixed, inside a line (${JSON.stringify(chips)})`);
  }
};

sizeUp.forced = async function forced(page, sys, what, phase) {
  if (phase === 'open') {
    const shapes = await page.evaluate(() => ({ first: getComputedStyle(document.querySelector('.su-ref path')).fill, second: getComputedStyle(document.querySelector('.su-guess path')).fill, ground: getComputedStyle(document.querySelector('.su-ground')).stroke }));
    check(shapes.first === sys.canvasText && contrast(shapes.first, sys.canvas) >= 7, `${what}: the first country is drawn in the text colour and stands out from the canvas (${shapes.first} on ${sys.canvas}, ${contrast(shapes.first, sys.canvas).toFixed(1)} to 1)`);
    check(shapes.second === sys.highlight && contrast(shapes.second, sys.canvas) >= 3 && shapes.second !== shapes.first && shapes.ground === sys.canvasText, `${what}: the second in the highlight colour, on a ground line in the text colour (${JSON.stringify(shapes)})`);
    const slider = await styled(page, '.su-range input', ['forced-color-adjust']);
    const step = await styled(page, '.su-step', ['border-top-width', 'border-top-style']);
    const action = await styled(page, '.su-cta', ['border-top-width', 'border-top-style']);
    check(slider?.['forced-color-adjust'] === 'none' && step?.['border-top-width'] === '1px' && step['border-top-style'] === 'solid' && action?.['border-top-width'] === '1px' && action['border-top-style'] === 'solid', `${what}: the slider is drawn by the sheet, and the step buttons and the waiting action, whose edges were shadows, have lines (${JSON.stringify({ slider, step, action })})`);
  } else if (phase === 'focus') {
    const ring = await styled(page, '.su-range input', ['outline-style', 'outline-width']);
    check(ring?.['outline-style'] === 'solid' && ring['outline-width'] === '2px', `${what}: the slider that has the keyboard wears an outline, its shadow is not painted here (${JSON.stringify(ring)})`);
  } else if (phase === 'reveal') {
    const marks = await page.evaluate(() => ({
      truth: getComputedStyle(document.querySelector('.su-guess path')).fill, first: getComputedStyle(document.querySelector('.su-ref path')).fill,
      look: document.querySelector('.su-stage').getAttribute('data-guess'), line: getComputedStyle(document.querySelector('.su-ghost-trace path:not(.su-ghost-base)')).stroke,
      tone: getComputedStyle(document.querySelector('.su-ghost-trace path:not(.su-ghost-base)')).fill, base: getComputedStyle(document.querySelector('.su-ghost-trace path.su-ghost-base')).fill,
      parted: getComputedStyle(document.querySelector('.su-ghost-trace path.su-ghost-base')).stroke, wide: getComputedStyle(document.querySelector('.su-ghost-trace path.su-ghost-base')).strokeWidth,
      keyTruth: getComputedStyle(document.querySelector('.su-key .su-key-truth')).borderTopColor, keyGuess: getComputedStyle(document.querySelector('.su-key .su-key-ghost')).borderTopColor,
    }));
    check(marks.truth === sys.highlight && marks.first === sys.canvasText && marks.line === sys.canvasText, `${what}: the true size in the highlight colour, the line of the guess in the text colour (${JSON.stringify(marks)})`);
    // A fill in the canvas colour would read as a hole in the true shape. The guess is its line there, on a wider one that parts it from the highlight colour.
    check(marks.look === 'under' && marks.tone === 'none' && marks.base === 'none' && marks.parted === sys.canvas && marks.wide === '3px', `${what}: a guess under the true size is a line upon it and no hole in it (${JSON.stringify(marks)})`);
    check(marks.keyTruth === sys.highlight && marks.keyGuess === sys.canvasText, `${what}: and the key under the stage shows the two marks in the same colours`);
  } else if (phase === 'over') {
    // Too big: a tone of the highlight colour around the true size, inside dashes in the text colour.
    const over = await page.evaluate(() => ({
      look: document.querySelector('.su-stage').getAttribute('data-guess'), wash: getComputedStyle(document.querySelector('.su-ghost-wash path')).fill, tone: getComputedStyle(document.querySelector('.su-ghost-wash path')).fillOpacity,
      line: getComputedStyle(document.querySelector('.su-ghost-trace path:not(.su-ghost-base)')).stroke, dashes: getComputedStyle(document.querySelector('.su-ghost-trace path:not(.su-ghost-base)')).strokeDasharray,
      key: getComputedStyle(document.querySelector('.su-key .su-key-over')).borderTopColor,
    }));
    check(over.look === 'over' && over.wash === sys.highlight && Number(over.tone) === 0.2 && over.line === sys.canvasText && over.dashes !== 'none' && over.key === sys.canvasText, `${what}: a guess over the true size is a tone of the highlight colour inside dashes in the text colour, on the stage and in the key (${JSON.stringify(over)})`);
  }
};
/** Locks a guess well over the true size in the round on the table. */
sizeUp.over = async function over(page, state) {
  const { reference, target } = state.rounds[state.current];
  await setStep(page, Math.min(sizeRules.SLIDER_STEPS, Math.round(sizeRules.truthStep(reference.area, target.area)) + 60));
  await page.locator(sizeUp.cta).click();
  await page.locator(`${sizeUp.board}[data-phase="reveal"]`).waitFor();
  await page.waitForTimeout(400);
};

/** A board under a contrast theme with a dark canvas, where an outline in ink is black on black. */
async function forcedColours(browser, game, viewport) {
  const what = `${game.slug} practice ${viewport.width}x${viewport.height}, forced colours`;
  const { context, page, session, errors } = await open(browser, game, 'practice', viewport, { media: { forcedColors: 'active', colorScheme: 'dark' } });
  try {
    const sys = await page.evaluate(() => {
      const probe = document.createElement('div');
      probe.style.cssText = 'color: CanvasText; background-color: Canvas; border: 1px solid Highlight';
      document.body.append(probe);
      const style = getComputedStyle(probe);
      const found = { on: matchMedia('(forced-colors: active)').matches, canvasText: style.color, canvas: style.backgroundColor, highlight: style.borderTopColor };
      probe.remove();
      return found;
    });
    check(sys.on && contrast(sys.canvasText, sys.canvas) >= 7 && luminance(sys.canvas) < 0.1, `${what}: the page runs under a contrast theme with a dark canvas (${JSON.stringify(sys)})`);
    await game.forced(page, sys, `${what}, first board`, 'open');
    let reached = false;
    for (let i = 0; i < 40 && !reached; i++) { await page.keyboard.press('Tab'); reached = await page.evaluate((selector) => document.activeElement === document.querySelector(selector), game.ranges); }
    check(reached, `${what}: Tab reaches the first slider`);
    await game.forced(page, sys, `${what}, keyboard focus`, 'focus');
    // The first lock puts this check's board on screen; its first round is locked for the reveal.
    await game.touch(page);
    await page.locator(game.cta).click();
    check(await settles(page, () => [...document.querySelectorAll('[role="status"]')].some((node) => node.textContent === 'Practice was updated. Here is a fresh board.')), `${what}: the reset reply shows this check's board`);
    await game.touch(page);
    await page.locator(game.cta).click();
    check(await settles(page, (board) => document.querySelector(board)?.getAttribute('data-phase') === 'reveal', game.board), `${what}: a lock shows the reveal`);
    await page.waitForTimeout(400);
    await game.forced(page, sys, `${what}, reveal`, 'reveal');
    // On to the result, where a row of the review shows colours of its own.
    await page.locator(game.cta).click();
    for (let round = 2; round <= 5; round++) {
      await page.locator(`${game.board}[data-phase="${game.open}"]`).waitFor();
      await confirmed(page);
      if (round === 2) {
        // The theme takes every background away: the round played, the open one and the three to come still tell apart.
        const dots = await page.evaluate(() => [...document.querySelectorAll('.prog .pip')].map((node) => { const style = getComputedStyle(node); return { fill: style.backgroundColor, line: parseFloat(style.borderTopWidth) > 0 ? style.borderTopColor : null }; }));
        check(dots.length === 5 && dots[0].fill === sys.canvasText && dots[1].fill === sys.highlight && dots.slice(2).every((dot) => dot.line === sys.canvasText && dot.fill !== sys.canvasText && dot.fill !== sys.highlight), `${what}: the dots of the rounds are drawn (${JSON.stringify(dots)})`);
      }
      if (round === 2 && game.over) {
        await game.over(page, session.state());
        await game.forced(page, sys, `${what}, a guess too big`, 'over');
        await page.locator(game.cta).click();
      } else await playRound(page, game);
    }
    check(await settles(page, (rows) => !!document.querySelector('.rp') && document.querySelectorAll(rows).length === 5, game.reviewRows), `${what}: the board ends in a result with five review rows`);
    await game.forced(page, sys, `${what}, result`, 'result');
    check(errors.length === 0, `${what}: no page error (${errors.join(' | ')})`);
    network(session, what);
  } finally {
    await context.close();
  }
}

const PARTS = ['walk', 'keys', 'pairs', 'short', 'fingers', 'forced', 'challenge'];
const only = (process.env.ESTIMATE_UI_ONLY ?? '').split(',').map((part) => part.trim()).filter(Boolean);
for (const part of only) if (!PARTS.includes(part)) throw new Error(`ESTIMATE_UI_ONLY: no part "${part}" (known: ${PARTS.join(', ')})`);
const runs = (part) => only.length === 0 || only.includes(part);
const onlyGames = (process.env.ESTIMATE_UI_GAMES ?? '').split(',').map((slug) => slug.trim()).filter(Boolean);
for (const slug of onlyGames) if (!GAMES.some((game) => game.slug === slug)) throw new Error(`ESTIMATE_UI_GAMES: no game "${slug}"`);
const partial = only.length > 0 || onlyGames.length > 0;

const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
/** What runs, a page or two each: every job opens contexts of its own, so a few of them run side by side. */
const jobs = [];
const ran = [];
/** Files the runs of a part under one line of the report. */
const part = (name, label, ...list) => { if (runs(name)) { jobs.push(...list); ran.push(label); } };
for (const game of GAMES) {
  if (onlyGames.length && !onlyGames.includes(game.slug)) continue;
  const entry = registry.find((item) => item.slug === game.slug);
  const daily = entry.availableModes.includes('daily');
  for (const mode of ['practice', ...(daily ? ['daily'] : [])]) {
    part('walk', `${game.slug} ${mode}${game.narrow ? ' (and 320x568)' : ''}`,
      ...VIEWPORTS.map((viewport) => async () => { await walkthrough(browser, game, mode, viewport); await closedDay(browser, game, mode, viewport); }),
      // Motion does not depend on the size: the smallest phone and the desktop layout.
      ...[VIEWPORTS[0], VIEWPORTS[3]].map((viewport) => () => reducedMotion(browser, game, mode, viewport)),
      // A width of its own, where a game has something that only shows there.
      ...(game.narrow ? [() => game.narrow(browser, mode)] : []));
    // A keyboard is at hand on the desktop layout; the result and its focus are the same at every size.
    part('keys', `${game.slug} ${mode} with the keyboard alone`, () => keyboardOnly(browser, game, mode, VIEWPORTS[3]));
  }
  // What a board shows for one pair only is the same in both modes: once a game.
  if (game.names) part('walk', `${game.slug} with a hyphenated name in the question`, () => game.names(browser));
  if (game.everyPair) part('pairs', `${game.slug} with what it writes and draws for every pair, and its most distant pairs played`, () => game.everyPair(browser), () => game.far(browser));
  part('short', `${game.slug} on short screens (${[...SHORT, ...LOW].map((viewport) => `${viewport.width}x${viewport.height}`).join(', ')})`,
    ...SHORT.flatMap((viewport) => [() => shortScreen(browser, game, viewport, { firstScreen: true }), ...(daily ? [() => shortScreen(browser, game, viewport, { card: true })] : [])]),
    ...LOW.map((viewport) => () => shortScreen(browser, game, viewport)));
  // A screen the board fits, and one a phone browser leaves with its bars showing, where the page scrolls.
  part('fingers', `${game.slug} under a finger`, ...[VIEWPORTS[0], SHORT[0]].map((viewport) => () => game.fingers(browser, viewport)));
  part('forced', `${game.slug} under forced colours`, () => forcedColours(browser, game, VIEWPORTS[0]));
  if (daily) part('challenge', `${game.slug} opened from a challenge link (and 360x740, 1024x768)`, ...CHALLENGED.map((viewport) => () => challenged(browser, game, viewport)));
}
mkdirSync(SHOTS, { recursive: true });
try {
  await inLanes(jobs, (job) => job());
  // Every kind of Size Up reveal was on screen: a guess on the true outline and one under it in the walkthroughs, one over it among the most distant pairs.
  if (runs('walk') && (!onlyGames.length || onlyGames.includes('size-up'))) check(looksSeen.near > 0 && looksSeen.under > 0 && (!runs('pairs') || looksSeen.over > 0), `size-up: the reveals showed a guess near the true size (${looksSeen.near}), under it (${looksSeen.under}) and over it (${looksSeen.over})`);
} finally {
  await browser.close();
}
if (partial) console.log(`check-estimate-ui: PARTIAL RUN, no pass of this check (only ${[...only, ...onlyGames].join(', ')}): ${checks} checks; ${ran.join(', ')}`);
else console.log(`check-estimate-ui: ${checks} checks at ${VIEWPORTS.map((viewport) => `${viewport.width}x${viewport.height}`).join(', ')}; ${ran.join(', ')}; every POST answered or aborted locally`);
