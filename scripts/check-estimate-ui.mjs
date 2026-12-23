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
async function settles(page, test, arg) { try { await page.waitForFunction(test, arg, { timeout: 3000 }); return true; } catch { return false; } }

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
      await page.mouse.click(track.x + Math.max(1, Math.min(track.width - 1, ratio * track.width)), track.y + track.height / 2);
    }
  },
  /** The game's own first-board behaviour: the stripes, the signpost button and the keys. */
  async firstBoard(page, what) {
    const lead = await page.locator('.fm-lead').evaluate((node) => ({ bold: node.querySelector('b')?.textContent ?? '', text: node.textContent }));
    check(['red', 'orange', 'yellow', 'green', 'blue'].includes(lead.bold) && lead.text === `Mix the ${lead.bold} in the flag of`, `${what}: the prompt holds the colour word in bold (${lead.text})`);
    const stripes = await page.evaluate(() => { const layer = document.querySelector('.fm-stage .fm-art-hatch'); return { stage: document.querySelector('.fm-stage')?.getAttribute('data-hatch'), hidden: layer?.getAttribute('aria-hidden'), opacity: layer ? Number(getComputedStyle(layer).opacity) : 0 }; });
    check(stripes.stage === 'on' && stripes.hidden === 'true' && stripes.opacity > 0.3, `${what}: the part to mix is striped and the stripes layer is hidden from assistive technology (${JSON.stringify(stripes)})`);
    check((await page.locator('.fm-yours').innerText()) === 'The striped part is yours.', `${what}: the stripes are explained`);
    const button = page.locator('.fm-cta');
    check((await button.innerText()) === 'Mix the colour first' && (await button.getAttribute('aria-disabled')) === 'true' && !(await off(button)), `${what}: the button reads "Mix the colour first", aria-disabled and still pressable`);
    await press(page, button);
    check(await page.evaluate(() => document.activeElement === document.querySelector('.fm-range')), `${what}: pressing it puts focus on the hue slider`);
    check((await page.locator('.fm-stage').getAttribute('data-hatch')) === 'on' && (await button.innerText()) === 'Mix the colour first', `${what}: and locks nothing`);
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
  // The board this check answers with. Its first pair has a true size beyond the envelope (Zambia is 3.1 times the
  // United Kingdom, step 65), so its reveal pulls the view back, and a fact that takes two lines on the smallest phone.
  seed: 244,
  max: 600,
  board: '.su',
  cta: '.su-cta',
  rows: '.su-range',
  ranges: '.su-range input',
  untouched: 'Resize it first',
  double: 'Counts double',
  pending: { lock: 'Checking your size…', next: 'Opening the next pair…', result: 'Opening your result…' },
  reviewRows: '.su-review-row',
  /** On the shortest phone the page may be longer than the screen by the bottom padding of the play frame, and by no more. */
  slack: (viewport) => (viewport.width === 375 && viewport.height === 667 ? 40 : 0),
  shownName: (view) => view.round.target.name,
  nameOnBoard: (page) => page.locator('.su-name-target .su-name-line b').innerText(),
  phaseOf: (page) => page.evaluate(() => document.querySelector('.su')?.getAttribute('data-phase') ?? null),
  open: 'sizing',
  revealStatus(view) {
    const round = view.round, weight = round.doubled ? 2 : 1;
    return `${roundWord(round.points)}. ${round.points * weight} of ${100 * weight}. ${round.truth.fact}`;
  },
  positions: (page) => page.locator('.su-range input').evaluateAll((inputs) => inputs.map((input) => Number(input.value))),
  async touch(page, steps = 3) {
    const slider = page.locator('.su-range input');
    await slider.focus();
    const back = Number(await slider.inputValue()) > 90;
    for (let i = 0; i < steps; i++) await page.keyboard.press(back ? 'ArrowLeft' : 'ArrowRight');
  },
  /** One press on the track close to the true size. The board is this check's own, so it knows the answer. */
  async aim(page, state) {
    const round = state.rounds[state.current];
    // Two steps over it, so that the reveals of the aimed rounds are guesses over the true size, whichever step the press lands on.
    const step = Math.min(sizeRules.SLIDER_STEPS, Math.round(sizeRules.truthStep(round.reference.area, round.target.area)) + 2);
    const track = await page.locator('.su-range input').boundingBox();
    // The thumb is 28 px wide and its centre travels the track less one thumb.
    const thumb = 28;
    await page.mouse.click(track.x + thumb / 2 + ((step + sizeRules.SLIDER_STEPS) / (2 * sizeRules.SLIDER_STEPS)) * (track.width - thumb), track.y + track.height / 2);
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
    check(said.live === `about the size of ${called}` && said.second === `about ${said.first}` && said.tag === 'true size', `${what}: the live line reads "${said.live}" and the second country is stated at the first country's area`);
    const partsOpen = await liveParts();
    check(partsOpen.length === 2 && partsOpen[0].text === sizeRules.guessRelation(sizeRules.START_STEP) && partsOpen[1].text === called && partsOpen.every((part) => part.lines === 1), `${what}: the stated size is a relation and a country, each whole on one line (${JSON.stringify(partsOpen)})`);
    const button = page.locator('.su-cta');
    const slider = page.locator('.su-range input');
    check((await button.innerText()) === 'Resize it first' && (await button.getAttribute('aria-disabled')) === 'true' && !(await off(button)), `${what}: the button reads "Resize it first", aria-disabled and still pressable`);
    await press(page, button);
    check(await page.evaluate(() => document.activeElement === document.querySelector('.su-range input')), `${what}: pressing it puts focus on the slider`);
    check((await stepOf(page)) === sizeRules.START_STEP && (await button.innerText()) === 'Resize it first', `${what}: and locks nothing`);
    // One step with the button. A single step is under two percent of the area: the stated size says so, the
    // live line keeps "about the size of" until the slider leaves that band.
    await page.locator('.su-step', { hasText: 'Larger' }).click();
    const larger = await page.evaluate(() => document.querySelector('.su-name-target .su-area')?.textContent);
    check((await stepOf(page)) === 1 && larger !== said.second && larger.startsWith('about '), `${what}: "Larger" moves one step and the stated size follows (${said.second} to ${larger})`);
    check((await button.innerText()) === 'Lock in' && (await button.getAttribute('aria-disabled')) === null, `${what}: after the first step the button reads "Lock in"`);
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    const arrow = await stepOf(page);
    await page.keyboard.press('PageUp');
    const pageUp = await stepOf(page);
    const liveAt12 = await page.locator('.su-live').innerText();
    const partsAt12 = await liveParts();
    await page.keyboard.press('PageDown');
    await page.keyboard.press('ArrowLeft');
    check(arrow === 2 && pageUp === 12 && (await stepOf(page)) === 1, `${what}: an arrow key moves one step and a Page key ten (${arrow}, ${pageUp}, ${await stepOf(page)})`);
    check(liveAt12.replace(/\s+/g, ' ') === sizeRules.guessLine(called, 12) && liveAt12 !== said.live, `${what}: the live line follows the slider ("${liveAt12}")`);
    // Where the column cannot hold both, the country stands under the relation with its article: no line ends with a bare "the".
    check(partsAt12.length === 2 && partsAt12[0].text === sizeRules.guessRelation(12) && partsAt12[1].text === called && partsAt12.every((part) => part.lines === 1), `${what}: after a move the relation and the country are still each whole on one line (${JSON.stringify(partsAt12)})`);
    // Every position is inside the stage; the first country keeps its size up to the envelope and gives way beyond it.
    const drawn = {};
    for (const step of [-sizeRules.SLIDER_STEPS, 0, sizeRules.STAGE_ENVELOPE_STEP, 75, sizeRules.SLIDER_STEPS]) {
      await setStep(page, step);
      drawn[step] = await stageOf(page);
      check((await stepOf(page)) === step && insideStage(drawn[step]), `${what}: at step ${step} both shapes lie inside the stage (${JSON.stringify({ stage: drawn[step].stage, ref: drawn[step].ref, guess: drawn[step].guess })})`);
    }
    const width = (step) => drawn[step].ref.width;
    check(Math.abs(width(-100) - width(0)) < 0.01 && Math.abs(width(0) - width(50)) < 0.01 && drawn[-100].ref.transform === drawn[50].ref.transform && drawn[0].ref.transform === drawn[50].ref.transform, `${what}: up to step 50 the first country keeps its drawn width and its place (${width(-100)}, ${width(0)}, ${width(50)})`);
    check(width(75) < width(50) - 0.5 && width(100) < width(75) - 0.5, `${what}: from step 50 to 100 it shrinks, the view pulls back (${width(50)}, ${width(75)}, ${width(100)})`);
    // This board is whatever the server dealt, so only what holds for every pair is asserted. The second country is drawn
    // at the stated relation to the first at every step; on the screen it grows up to the envelope, and beyond it never
    // gets smaller: a tall one that already fills the stage's height holds its size while the first country gives way.
    const steps = [-sizeRules.SLIDER_STEPS, 0, sizeRules.STAGE_ENVELOPE_STEP, 75, sizeRules.SLIDER_STEPS];
    const relation = (step) => Number(drawn[step].guess.scale) / Number(drawn[step].ref.scale);
    check(steps.every((step) => Math.abs(relation(step) / 2 ** (step / (2 * sizeRules.STEPS_PER_DOUBLING)) - 1) < 2e-3), `${what}: at every step the second country is drawn at the stated relation to the first (${steps.map((step) => relation(step).toFixed(4)).join(', ')})`);
    const second = (step) => drawn[step].guess.width;
    check(second(-100) < second(0) - 0.5 && second(0) < second(50) - 0.5 && second(75) > second(50) - 0.1 && second(100) > second(75) - 0.1, `${what}: and on the screen it grows up to step 50 and never shrinks beyond it (${steps.map((step) => second(step).toFixed(2)).join(', ')})`);
    const ends = await page.evaluate(() => [...document.querySelectorAll('.su-step')].map((node) => node.disabled));
    check(ends.length === 2 && ends[0] === false && ends[1] === true, `${what}: at the top of the slider "Larger" rests`);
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
        solid: document.querySelectorAll('.su .su-guess').length, ghosts: document.querySelectorAll('.su .su-ghost').length, truth: document.querySelectorAll('.su .su-truth').length,
        side: document.querySelector('.su .su-stage')?.getAttribute('data-guess'), wash: getComputedStyle(document.querySelector('.su .su-ghost-wash path')).fillOpacity, trace: getComputedStyle(document.querySelector('.su .su-ghost-trace path:not(.su-ghost-base)')).strokeDasharray,
        factLines: fact ? Math.round(fact.getBoundingClientRect().height / parseFloat(getComputedStyle(fact).lineHeight)) : 0, width: innerWidth,
      };
    });
    check(shown.word === roundWord(round.points) && shown.of === `of ${100 * weight}` && shown.fact === round.truth.fact && shown.fact.endsWith('.'), `${what}: the word, the points and the sentence of the view (${shown.word}, ${shown.of}, ${shown.fact})`);
    check(shown.key === 'true sizeyour guess' && shown.area === sizeRules.formatArea(round.truth.area), `${what}: a key names the two marks on the stage, and the second country states its true area (${shown.area})`);
    check(shown.solid === 1 && shown.ghosts === 2 && shown.truth === 0, `${what}: the stage holds the true size and the guess, left behind as a pale shape and a dashed trace`);
    // The pale copy of the guess shows how much a guess was too big. A guess that was too small lies inside the solid shape, where the copy would only fill the straits of an archipelago.
    const side = round.guess < sizeRules.truthStep(round.reference.area, round.truth.area) ? 'under' : 'over';
    check(shown.side === side && Number(shown.wash) === (side === 'under' ? 0 : 0.2) && shown.trace !== 'none', `${what}: a guess ${side} the true size: the pale copy is ${side === 'under' ? 'not painted' : 'painted'}, the dashed trace always (${shown.side}, ${shown.wash}, ${shown.trace})`);
    check(shown.sliders === 0 && shown.steps === 0 && shown.outHidden === 'true', `${what}: the slider is gone and the counting number is hidden from a screen reader`);
    // The taller reveal is the one the first-screen assertions measure: a fact of two lines on the smallest phone.
    if (shown.width === 375 && round.index === 0) check(shown.factLines === 2, `${what}: the fact of this pair takes two lines at 375 px (${shown.factLines})`);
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
    const layout = sizeRules.stageLayout(round.reference.area, round.reference.outline, round.target.outline, Math.max(round.guess, truth));
    check(seen.first !== null && seen.first.same && seen.connected && seen.same, `${what}: the solid shape of the reveal is the node that was the guess`);
    check(seen.after !== seen.before && sameScale(drawn.guess.scale, layout.scale * sizeRules.unitKm(round.truth.area)), `${what}: it has another transform, the true size in the layout that holds guess and truth (${seen.before} to ${seen.after})`);
    check(drawn.ghosts.length === 2 && drawn.ghosts.every((ghost) => sameScale(ghost.scale, layout.scale * sizeRules.unitKm(sizeRules.areaForStep(round.reference.area, round.guess)))) && sameScale(drawn.ref.scale, layout.scale * sizeRules.unitKm(round.reference.area)), `${what}: the guess stays behind twice at its own size, beside the first country at its true one`);
    check((await page.locator('.su .su-truth').count()) === 0, `${what}: no shape is mounted for the truth alone`);
    check(truth > sizeRules.STAGE_ENVELOPE_STEP && truth > round.guess, `${what}: this pair's true size lies beyond the envelope and beyond the guess (step ${truth.toFixed(1)}, guess ${round.guess})`);
    check(drawn.ref.transform !== seen.refBefore, `${what}: so the first country's transform changed with it, the view pulled back (${seen.refBefore} to ${drawn.ref.transform})`);
    check(insideStage(drawn) && seen.running === 0, `${what}: and at the end no shape lies outside the stage (${JSON.stringify({ stage: drawn.stage, ref: drawn.ref, guess: drawn.guess, running: seen.running })})`);
    if (reduced) {
      check(seen.first.guess === seen.after && seen.first.ref === drawn.ref.transform && seen.first.ghosts.length === 2 && seen.first.ghosts.every((ghost, i) => ghost === drawn.ghosts[i].transform), `${what}: with reduced motion the final transforms are there when the reveal enters the document`);
    } else {
      check(seen.first.guess === seen.before && seen.first.ref === seen.refBefore, `${what}: the reveal enters as the picture that was on screen, so the shapes have a place to travel from`);
      check(seen.first.ghosts.length === 2 && seen.first.ghosts.every((ghost) => ghost === seen.before), `${what}: and in that frame both traces of the guess hold the transform the guess had`);
    }
  },
  async reviewRow(row, entry, what) {
    const shown = await row.evaluate((node) => ({ href: node.getAttribute('href'), name: node.querySelector('.su-review-name')?.textContent, beside: node.querySelector('.su-review-country small')?.textContent, fact: node.querySelector('.su-review-fact')?.textContent, points: node.querySelector('.su-review-points')?.firstChild?.textContent, of: node.querySelector('.su-review-points small')?.textContent }));
    check(shown.name === entry.target.name && shown.beside === `next to ${sizeRules.heldName(entry.reference.called)}` && shown.href === `/countries/${entry.target.slug}`, `${what}: the row names the pair and leads to the country (${JSON.stringify(shown)})`);
    check(shown.fact === `You said ${sizeRules.guessLine(sizeRules.heldName(entry.reference.called), entry.guess)}. ${entry.fact}` && !/\bthe /i.test(shown.fact) && shown.points === String(entry.points * entry.weight) && shown.of === `of ${100 * entry.weight}`, `${what}: with the guess, the true relation and the points (${JSON.stringify(shown)})`);
  },
  /**
   * 320 px wide: a small phone, or a display set to larger text. This check's board compares with the United Kingdom,
   * the longest name a first country has, so the stated size is as long as it gets. Between the two step buttons it
   * would take up to four lines there and move them from one step to the next; it has a row of its own, and the step
   * buttons and the action stay in one place at every one of the 201 slider positions and after the lock.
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

const VIEWPORTS = [
  { width: 375, height: 667, phone: true },
  { width: 390, height: 844, phone: true },
  { width: 768, height: 1024, phone: false },
  { width: 1280, height: 900, phone: false },
];

// ── helpers of the walkthrough ───────────────────────────────────────────────────────────────
async function open(browser, game, mode, viewport, { reducedMotion = 'no-preference' } = {}) {
  const touch = viewport.width < 1024;
  const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: touch ? 2 : 1, isMobile: touch, hasTouch: touch, reducedMotion, serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const session = responder(game, mode);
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
}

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
    await fits(page, game, `${what}, first board`, { still: viewport.phone, slack: game.slack?.(viewport) ?? 0 });
    await targets(page, game, `${what}, first board`);
    check((await game.phaseOf(page)) === game.open && (await page.locator('.prog .pips').getAttribute('aria-label')) === '0 of 5', `${what}: the first HTML is the open first round`);
    await game.firstBoard(page, what);
    check(session.posts.filter((record) => record.name !== 'recordUsageBatch').length === 0, `${what}: nothing was sent before the first lock`);
    await adopt(page, game, session, what);

    // Round 1: a lock by Enter whose answer is held for 900 ms.
    await game.touch(page);
    session.plan.push({ delay: 900 });
    const round1 = game.shownName(session.view());
    await game.hold?.(page);
    await page.keyboard.press('Enter');
    const sent = Date.now();
    await page.waitForTimeout(200);
    const early = await statusLine(page);
    check(await off(page.locator(game.ranges).first()) && await off(cta), `${what}: the controls rest while the lock is checked`);
    if (quiet) {
      check(early === '', `${what}: no status text ${Date.now() - sent} ms into a lock (quiet for ${quiet[1]} ms)`);
      await page.waitForTimeout(500);
      check((await statusLine(page)) === game.pending.lock, `${what}: after the quiet time the status row reads "${game.pending.lock}"`);
    } else check(early === game.pending.lock, `${what}: the status row reads "${game.pending.lock}" at once`);
    check(await settles(page, (board) => document.querySelector(board)?.getAttribute('data-phase') === 'reveal', game.board), `${what}: the lock shows the reveal`);
    const reveal1 = session.view();
    check(game.shownName(reveal1) === round1 && reveal1.phase === 'reveal' && session.revision() === 1, `${what}: the session locked round one once`);
    await game.reveal(page, reveal1, `${what}, reveal`);
    check((await boardStatus(page, game)) === game.revealStatus(reveal1), `${what}: the board's status line holds word, points and sentence as one text`);
    const focus = await page.evaluate((selector) => { const active = document.activeElement; let hidden = false; for (let node = active; node; node = node.parentElement) if (node.getAttribute('aria-hidden') === 'true') hidden = true; return { onButton: active === document.querySelector(selector), hidden }; }, game.cta);
    check(focus.onButton && !focus.hidden, `${what}: after a lock by Enter focus is on the action button, and nothing focused is aria-hidden`);
    check((await statusLine(page)) === '' && (await page.locator('.session-error').count()) === 0, `${what}: the status row is empty again`);
    check(await page.evaluate(() => ![...document.querySelectorAll('[role="status"]')].some((node) => node.textContent === 'Practice was updated. Here is a fresh board.')), `${what}: the line about the fresh board went with the first saved move`);
    await fits(page, game, `${what}, reveal`, { still: viewport.phone, slack: game.slack?.(viewport) ?? 0 });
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
    await page.waitForTimeout(450);
    check(commitsOf(session, 2, 'lock').length === 0, `${what}: Enter does not lock it either`);
    check((await statusLine(page)) === game.pending.next, `${what}: the status row reads "${game.pending.next}"`);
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

    // Round 4: the request never arrives.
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
    check((await page.locator(game.board).innerText()).includes(game.double ?? 'counts double'), `${what}: the last round says that it counts double`);
    await fits(page, game, `${what}, last round`, { still: viewport.phone, slack: game.slack?.(viewport) ?? 0 });
    await game.aim(page, session.state());
    await page.locator(game.ranges).first().focus();
    const before5 = session.commits.length;
    await page.keyboard.down('Enter');
    for (let i = 0; i < 10; i++) { await page.waitForTimeout(100); await page.keyboard.down('Enter'); }
    await page.keyboard.up('Enter');
    check((await game.phaseOf(page)) === 'reveal' && (await labelOf(page, game)) === 'See result', `${what}: a held Enter leaves the last reveal on screen (${await labelOf(page, game)})`);
    check(commitsOf(session, before5, 'lock').length === 1 && commitsOf(session, before5, 'next').length === 0, `${what}: the session saw one lock and no next for it`);
    await game.reveal(page, session.view(), `${what}, last reveal`);
    await fits(page, game, `${what}, last reveal`, { still: viewport.phone, slack: game.slack?.(viewport) ?? 0 });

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
  if (mode === 'practice') {
    const more = page.getByRole('button', { name: 'One more', exact: true });
    check((await more.count()) === 1 && (await page.locator('.leaderboard-entry input[type="text"]').count()) === 0, `${what}: practice shows "One more" and no name field`);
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
  } else {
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
    return { scrollY, innerHeight, innerWidth, scrollWidth: document.documentElement.scrollWidth, card: !!document.querySelector('.play-stack > aside.challenge-match:first-child'), cta: edge(document.querySelector(cta)), stage: stage ? Math.round(stage.getBoundingClientRect().height) : null };
  }, { cta: game.cta, board: game.board });
  check(box.card && box.scrollY === 0 && box.cta.top >= -0.5 && box.cta.bottom <= box.innerHeight + 0.5 && box.cta.left >= -0.5 && box.cta.right <= box.innerWidth + 0.5, `${what}: under the challenge card the action button lies inside the first screen (${JSON.stringify(box)})`);
  check(box.scrollWidth <= box.innerWidth + 1, `${what}: no horizontal overflow`);
  if (box.stage !== null) check(box.stage >= 159, `${what}: the stage keeps at least 160 px of height (${box.stage})`);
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
    const sight = await page.evaluate(() => {
      const at = (node, x) => { const rect = node.getBoundingClientRect(); return document.elementFromPoint(rect.left + rect.width * x, rect.top + rect.height / 2); };
      const retry = document.querySelector('.session-error button'), line = document.querySelector('.session-error [role="alert"]');
      const hit = at(retry, 0.5), start = at(line, 0.05), end = at(line, 0.5);
      return { retry: !!hit && retry.contains(hit), line: [start, end].every((node) => !!node && !!node.closest('.session-notice')) };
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

const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const ran = [];
try {
  for (const game of GAMES) {
    const entry = registry.find((item) => item.slug === game.slug);
    const modes = ['practice', ...(entry.availableModes.includes('daily') ? ['daily'] : [])];
    for (const mode of modes) {
      for (const viewport of VIEWPORTS) {
        await walkthrough(browser, game, mode, viewport);
        await closedDay(browser, game, mode, viewport);
      }
      // Motion does not depend on the size: the smallest phone and the desktop layout.
      for (const viewport of [VIEWPORTS[0], VIEWPORTS[3]]) await reducedMotion(browser, game, mode, viewport);
      // A width of its own, where a game has something that only shows there.
      await game.narrow?.(browser, mode);
      ran.push(`${game.slug} ${mode}${game.narrow ? ' (and 320x568)' : ''}`);
    }
    if (entry.availableModes.includes('daily')) {
      mkdirSync(SHOTS, { recursive: true });
      for (const viewport of CHALLENGED) await challenged(browser, game, viewport);
      ran.push(`${game.slug} opened from a challenge link (and 360x740, 1024x768)`);
    }
  }
} finally {
  await browser.close();
}
console.log(`check-estimate-ui: ${checks} checks at ${VIEWPORTS.map((viewport) => `${viewport.width}x${viewport.height}`).join(', ')}; ${ran.join(', ')}; every POST answered or aborted locally`);
