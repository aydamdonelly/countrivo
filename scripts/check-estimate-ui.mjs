// Local browser walkthrough of the estimation games (Size Up and Flag Mixer) in the frame every game plays in
// (src/features/play/shell). Every server action POST is intercepted and answered with views built by the game's
// own module and the real projection of the session layer, in the language of the page, so no move reaches the
// server and nothing is written. The page GETs read only.
//
// The first screen is the server's real board; its seed never reaches the client, so a reply for it cannot be
// built here. The first lock is therefore answered with the reset shape of the session layer: the page then shows
// this check's own board, and every later reply belongs to the board on screen.
//
// Parts (ESTIMATE_UI_ONLY=<part>[,<part>] runs some only, ESTIMATE_UI_GAMES=<slug> one game; such a run says so and
// is no pass of this check):
//   walk     practice and daily, English and German, at 360x640, 375x667, 390x844, 768x1024 and 1280x900: the first
//            board hydrates, stands above its dock and is as wide as the screen; every control is a 44 px target; an
//            untouched board shows its hint and no button, and nudges its slider once after a second and a half;
//            every word on the board is the one the words of that language write for the view (the question, the
//            live line, the captions, never an area or a percentage while a size or a colour is being set); a double
//            tap and two Enters lock once and never skip the reveal; the reveal says one figure in the display face,
//            then the points, and moves neither the drawing nor the dock; the next round is on screen while its
//            confirmation is held and cannot be locked yet; an aborted commit keeps the board, shows its error in the
//            dock and is retried at the same revision; the result tells the best round as its headline, draws it as
//            its picture (the best pair, the seam of the best mix) and lists five rounds in the page's language; in
//            practice the same button deals a fresh board; and every POST was answered or aborted here.
//   reduced  reduced motion: no nudge, and a reveal that stands at once.
//   keys     a whole board with the keyboard alone.
//   pairs    the longest questions and task lines the dealer can deal, in both languages, as first and as doubled
//            round, at 320x568, 360x640 and 1280x900: nothing wider than the screen, the question in three lines at
//            most, both ends of the slider and the reveal without a pixel of movement in the drawing or the dock.
//   short    the heights a phone browser leaves with its bars showing, and a phone on its side: the board above its
//            dock where it fits, and nothing over a slider anywhere.
//   fingers  real touch input: a finger that goes up the page over a slider scrolls and changes nothing, a tap and
//            a sideways drag set the value, a word of a caption takes no press.
//   forced   forced colours (a Windows contrast theme): the drawing, the tracks and the two colours of a reveal are
//            still there, and what was a shadow is a line.
// Captures of the check's own boards (never the server's) go to .check-render/estimate-ui.
//
// Run against the guarded local server:
//   PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs COUNTRIVO_QA_BASE=http://localhost:3405 node --import tsx scripts/check-estimate-ui.mjs
import assert from 'node:assert/strict';
import Module, { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

process.env.COUNTRIVO_GAME_SECRET ??= 'offline-fixture-secret-0123456789abcdef';
const require = createRequire(import.meta.url);
const load = Module._load;
Module._load = function (name, parent, main) { return name === 'server-only' ? {} : load.call(this, name, parent, main); };
const { gameModule: mixerModule } = require('../src/games/flag-mixer/module.ts');
const { flagMixerSessionView, sizeUpSessionView } = require('../src/server/estimate-sessions.ts');
const colour = require('../src/lib/game-logic/flag-mixer/colour.ts');
const mixWords = require('../src/lib/game-logic/flag-mixer/words.ts');
const { gameModule: sizeModule } = require('../src/games/size-up/module.ts');
const sizeRules = require('../src/lib/game-logic/size-up/rules.ts');
const sizeWords = require('../src/lib/game-logic/size-up/words.ts');
const { bestRow } = require('../src/lib/game-logic/size-up/view.ts');
const { doubledMark, guessLook } = require('../src/games/size-up/format.ts');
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
const SHOTS = `${root}.check-render/estimate-ui`;

let checks = 0;
const check = (value, label) => { assert.ok(value, label); checks++; };
const same = (actual, expected, label) => { assert.deepStrictEqual(actual, expected, label); checks++; };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const plain = (value) => JSON.parse(JSON.stringify(value));
/** A text as it is read: no-break spaces as spaces, the word joiner gone, runs of space as one. */
const read = (text) => String(text ?? '').replace(/\u2060/g, '').replace(/[\u00a0\s]+/g, ' ').trim();
/** Waits until something is so, and says whether it came to be. */
async function settles(page, test, arg) { try { await page.waitForFunction(test, arg, { timeout: 15_000 }); return true; } catch { return false; } }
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
function responder(game, mode, seed = 73, locale = 'en') {
  let state = game.module.create(seed, mode, day);
  let first = plain(game.project(state, locale));
  let revision = 0;
  let adopted = false;
  const posts = [];
  const commits = [];
  const plan = [];
  const view = () => plain(game.project(state, locale));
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
        first = plain(game.project(state, locale));
        revision = 0;
        adopted = true;
        record.started = true;
        return await respond(route, { success: true, view: view(), sessionToken: 'fixture', revision: 0 });
      }
      switch (name) {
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
const LOCALES = ['en', 'de'];
/** English words that must not stand on a German board, and German ones that must not stand on an English one. */
const FOREIGN = { de: /\b(of \d|next to|too big|too small|true size|your guess|yours|Lock in|See result|Your mix|The flag|Mix the|How big|Smaller|Larger|Hue|Vividness|Lightness|a touch|times)\b/, en: /\b(von \d|neben|zu groß|zu klein|wahre Größe|dein Tipp|Festlegen|Zum Ergebnis|Deine Mischung|Die Flagge|Misch|Wie groß|Kleiner|Größer|Farbton|Leuchtkraft|Helligkeit|mal)\b/ };

const sizeUp = {
  slug: 'size-up', module: sizeModule, project: sizeUpSessionView, actions: { commit: 'commitSizeUpSession', start: 'startSizeUpPractice' },
  board: '.su', range: '.su input[type="range"]', rows: '.su-range, .su-step', open: 'sizing', hero: '.su-stage-box', foot: '.su-foot', title: '.su-title', chip: '.su-multiplier',
  words: (locale) => sizeWords.SIZE_WORDS[locale],
  /** Sets a size with the keyboard: Page Up doubles it. Leaves focus on the slider. */
  async touch(page, presses = 1) { await page.locator(this.range).focus(); for (let i = 0; i < presses; i += 1) await page.keyboard.press('PageUp'); },
  titleOf(round, locale) {
    const t = this.words(locale);
    return read(`${t.question(round.target, round.reference)}${round.doubled ? ` ${doubledMark(round.target.called, round.reference.beside) === 'long' ? t.doubledLong : t.doubledShort}` : ''}`);
  },
  /** The longest text a round asks with, to find the boards that are hardest to lay out. */
  weight: (round, locale) => read(sizeWords.SIZE_WORDS[locale].question(round.target, round.reference)).length,
  /** The untouched board: the words of the opening, and nothing of a size in km². */
  async proveOpen(page, round, locale, what) {
    const t = this.words(locale);
    const shown = await page.evaluate(() => ({
      title: document.querySelector('.su-title').textContent, live: document.querySelector('.su-live').textContent, tags: [...document.querySelectorAll('.su-tag')].map((node) => node.textContent),
      names: [...document.querySelectorAll('.su-name-line b')].map((node) => node.textContent), value: document.querySelector('.su input[type="range"]').value,
      said: document.querySelector('.su input[type="range"]').getAttribute('aria-valuetext'), text: document.querySelector('.su').innerText, status: document.querySelector('.su .sr-only[role="status"]').textContent,
      scales: [...document.querySelectorAll('.su-stage .su-ref, .su-stage .su-guess')].map((node) => getComputedStyle(node).transform),
    }));
    same(read(shown.title), this.titleOf(round, locale), `${what}: the question`);
    same([read(shown.live), read(shown.said), shown.value], [read(sizeWords.sizeAnswer(0, locale)), read(sizeWords.sizeLine(round.reference, 0, locale)), '0'], `${what}: the slider stands on equal size and says so, with the country for a screen reader`);
    same(shown.tags.map(read), [t.trueSize, t.yours], `${what}: under the names stand the two roles`);
    same(shown.names, [round.reference.name, round.target.name], `${what}: the two names`);
    check(!shown.text.includes('km²'), `${what}: no area is printed while a size is being set`);
    check(read(shown.status) === read(`${t.pair(round.index + 1, round.total)}. ${t.question(round.target, round.reference)}${round.doubled ? ` ${t.doubled}.` : ''}`), `${what}: a screen reader hears the pair and the question (${shown.status})`);
    check(!FOREIGN[locale].test(shown.text), `${what}: no word of the other language on the board (${FOREIGN[locale].exec(shown.text)?.[0]})`);
    // Equal area at the opening: both outlines at one factor.
    const factor = (matrix) => Number(/matrix\(([^,]+)/.exec(matrix)?.[1]);
    check(shown.scales.length === 2 && Math.abs(factor(shown.scales[0]) - factor(shown.scales[1])) < 1e-4, `${what}: both outlines are drawn at one factor (${shown.scales.join(' ')})`);
  },
  /** After a move: the live line follows, in the page's language, and still no area. */
  async proveSet(page, round, locale, what) {
    const shown = await page.evaluate(() => ({ live: document.querySelector('.su-live').textContent, value: Number(document.querySelector('.su input[type="range"]').value), said: document.querySelector('.su input[type="range"]').getAttribute('aria-valuetext'), text: document.querySelector('.su').innerText }));
    check(shown.value !== 0 && read(shown.live) === read(sizeWords.sizeAnswer(shown.value, locale)) && read(shown.said) === read(sizeWords.sizeLine(round.reference, shown.value, locale)) && !shown.text.includes('km²'), `${what}: the live line follows the slider and names no area ("${shown.live}" at ${shown.value})`);
  },
  async proveReveal(page, view, locale, what) {
    const t = this.words(locale), round = view.round, weight = round.doubled ? 2 : 1;
    check(await settles(page, (points) => { const node = document.querySelector(points); return !!node && node.querySelector('.cu-live').textContent === node.querySelector('.cu-size').textContent.trim(); }, '.su-points'), `${what}: the points have counted up`);
    const guessArea = sizeRules.areaForStep(round.reference.area, round.guess), gap = sizeWords.gapText(sizeWords.gapOf(guessArea, round.truth.area), locale);
    const shown = await page.evaluate(() => ({
      gap: document.querySelector('.su-gap')?.textContent, face: getComputedStyle(document.querySelector('.su-gap')).fontFamily, size: parseFloat(getComputedStyle(document.querySelector('.su-gap')).fontSize),
      points: `${document.querySelector('.su-points .cu-live')?.textContent} ${document.querySelector('.su-of')?.textContent}`, fact: document.querySelector('.su-fact')?.textContent, tags: [...document.querySelectorAll('.su-tag')].map((node) => node.textContent),
      key: document.querySelector('.su-key')?.textContent, look: document.querySelector('.su-stage')?.getAttribute('data-guess'), status: document.querySelector('.su .sr-only[role="status"]').textContent,
      order: [...document.querySelectorAll('.su-out > *')].map((node) => node.className.split(' ')[0]), body: parseFloat(getComputedStyle(document.querySelector('.su-fact')).fontSize), factLines: Math.round(document.querySelector('.su-fact').getBoundingClientRect().height / parseFloat(getComputedStyle(document.querySelector('.su-fact')).lineHeight)), text: document.querySelector('.su').innerText,
    }));
    same(read(shown.gap), read(gap), `${what}: the verdict is the gap as one figure`);
    check(/Erode|display/i.test(shown.face) && shown.size >= shown.body * 1.5, `${what}: in the display face, far larger than the sentence under it (${shown.face}, ${shown.size} against ${shown.body})`);
    same(read(shown.points), read(`${round.points * weight} ${t.of(100 * weight)}`), `${what}: then the points`);
    same(shown.order, ['su-verdict', 'su-fact', 'su-key'], `${what}: verdict, fact, key, in this order`);
    same([read(shown.fact), shown.tags.map(read)], [read(`${sizeWords.startOf(sizeWords.relationText(round.reference, { ...round.target, area: round.truth.area }, locale))}.`), [read(sizeWords.areaText(round.reference.area, locale)), read(sizeWords.areaText(round.truth.area, locale))]], `${what}: how the two compare, and both areas under the names`);
    check(shown.factLines <= 2, `${what}: the comparison takes two lines at most (${shown.factLines})`);
    same(read(shown.key), read(`${t.trueSize}${t.guess} ${sizeWords.guessAreaText(guessArea, locale)}`), `${what}: the key names the two marks and how big the guess was`);
    same(shown.look, guessLook(guessArea, round.truth.area, round.points), `${what}: the stage draws the guess as the rules say`);
    same(read(shown.status), read(`${gap}. ${round.points * weight} ${t.of(100 * weight)}. ${t.said(sizeWords.sizeLine(round.reference, round.guess, locale))} ${round.truth.fact}`), `${what}: a screen reader hears all of it once`);
    check(!FOREIGN[locale].test(shown.text), `${what}: no word of the other language in the reveal (${FOREIGN[locale].exec(shown.text)?.[0]})`);
    looksSeen[shown.look] += 1;
  },
  headline(view, locale) {
    const row = view.history[bestRow(view.history)];
    return read(sizeWords.gapHeadline(row.target.name, sizeWords.gapOf(sizeRules.areaForStep(row.reference.area, row.guess), row.target.area), locale));
  },
  async provePicture(page, view, locale, what) {
    const row = view.history[view.picture.row];
    const shown = await page.evaluate(() => [...document.querySelectorAll('.result-picture .su-picture')].map((figure) => ({ paths: figure.querySelectorAll('svg.su-stage path').length, look: figure.querySelector('svg.su-stage')?.getAttribute('data-guess'), key: figure.querySelector('.su-key')?.textContent, d: figure.querySelector('.su-ref path')?.getAttribute('d') })));
    check(shown.length >= 1 && shown.every((figure) => figure.paths >= 2 && figure.d === view.picture.reference.d), `${what}: the picture of the result draws the best pair by its own outlines (${shown.length} figures)`);
    same(read(shown[0].key), read(`${this.words(locale).trueSize}${this.words(locale).guess} ${sizeWords.guessAreaText(sizeRules.areaForStep(row.reference.area, row.guess), locale)}`), `${what}: with the key of its reveal`);
  },
  rowText: (row, locale) => [row.target.name, read(`${row.points * row.weight} ${sizeWords.SIZE_WORDS[locale].of(100 * row.weight)}`), read(row.fact)],
};

/** The words the sliders stood on before a lock, by page: several pages are walked at once. */
const capsOf = new WeakMap();
const flagMixer = {
  slug: 'flag-mixer', module: mixerModule, project: flagMixerSessionView, actions: { commit: 'commitFlagMixerSession', start: 'startFlagMixerPractice' },
  board: '.fm', range: '.fm-hue .fm-range', rows: '.fm-row', open: 'mixing', hero: null, foot: '.fm-controls, .fm-out', title: '.fm-title', chip: '.fm-multiplier',
  words: (locale) => mixWords.MIX_WORDS[locale],
  /** Moves the hue, then the two refinements, with the keyboard. Leaves focus on the hue. */
  async touch(page, presses = 1) {
    const ranges = page.locator('.fm-range');
    for (const [index, key] of [[2, 'ArrowRight'], [1, 'ArrowLeft'], [0, 'ArrowRight']]) { await ranges.nth(index).focus(); for (let i = 0; i < presses * 3; i += 1) await page.keyboard.press(key); }
  },
  titleOf(round, locale) { return read(`${this.words(locale).taskLine(round.family, mixWords.ownerText(round.owner))}${round.doubled ? ' ×2' : ''}`); },
  weight: (round, locale) => read(mixWords.MIX_WORDS[locale].taskLine(round.family, mixWords.ownerText(round.owner))).length,
  async proveOpen(page, round, locale, what) {
    const t = this.words(locale);
    const shown = await page.evaluate(() => ({
      title: document.querySelector('.fm-title').textContent, labels: [...document.querySelectorAll('.fm-cap label')].map((node) => node.textContent), quiet: document.querySelector('.fm-controls').hasAttribute('data-quiet'),
      fine: [...document.querySelectorAll('.fm-fine')].map((node) => Number(getComputedStyle(node).opacity)), hue: Number(getComputedStyle(document.querySelector('.fm-hue')).opacity),
      heights: [...document.querySelectorAll('.fm-row .fm-track')].map((node) => node.getBoundingClientRect().height), hatch: document.querySelector('.fm-stage').getAttribute('data-hatch'),
      text: document.querySelector('.fm').innerText, controls: document.querySelector('.fm-controls').innerText, status: document.querySelector('.fm .sr-only[role="status"]').textContent, pictures: document.querySelectorAll('.fm img, .fm image').length,
    }));
    same(read(shown.title), this.titleOf(round, locale), `${what}: the task is one sentence`);
    same(shown.labels, [t.hue, t.vividness, t.lightness], `${what}: the three sliders are named`);
    // Hue first: the large slider at full strength, the two refinements stepped back until a slider has moved.
    check(shown.quiet && shown.hue === 1 && shown.fine.length === 2 && shown.fine.every((opacity) => opacity < 0.6) && shown.heights[0] >= shown.heights[1] * 1.8, `${what}: the hue is the large slider and the two others wait (${JSON.stringify({ fine: shown.fine, heights: shown.heights })})`);
    check(!/[\d%]/.test(shown.controls), `${what}: the sliders speak in words, never in numbers ("${read(shown.controls)}")`);
    check(shown.pictures === 0 && shown.hatch !== 'out', `${what}: the flag is drawn, not loaded, and the part to mix is striped`);
    check(read(shown.status) === read(`${t.round(round.index + 1, round.total)}. ${t.taskLine(round.family, mixWords.ownerText(round.owner))}.${round.doubled ? ` ${t.doubled}.` : ''}`), `${what}: a screen reader hears the flag and the task (${shown.status})`);
    check(!FOREIGN[locale].test(shown.text), `${what}: no word of the other language on the board (${FOREIGN[locale].exec(shown.text)?.[0]})`);
  },
  async proveSet(page, round, locale, what) {
    await sleep(380);
    const shown = await page.evaluate(() => ({ quiet: document.querySelector('.fm-controls').hasAttribute('data-quiet'), fine: [...document.querySelectorAll('.fm-fine')].map((node) => Number(getComputedStyle(node).opacity)), caps: [...document.querySelectorAll('.fm-cap span:last-child')].map((node) => node.textContent), controls: document.querySelector('.fm-controls').innerText }));
    check(!shown.quiet && shown.fine.every((opacity) => opacity === 1), `${what}: once a slider has moved the two refinements come up`);
    check(shown.caps.length === 3 && shown.caps.every((word) => /^[a-zäöüß ]+$/.test(word)) && !/[\d%]/.test(shown.controls), `${what}: every slider says a colour word (${shown.caps.join(', ')})`);
    capsOf.set(page, shown.caps);
  },
  async proveReveal(page, view, locale, what) {
    const t = this.words(locale), round = view.round, weight = round.doubled ? 2 : 1;
    check(await settles(page, (points) => { const node = document.querySelector(points); return !!node && node.querySelector('.cu-live').textContent === node.querySelector('.cu-size').textContent.trim(); }, '.fm-points'), `${what}: the points have counted up`);
    // The words the sliders stood on are the words of the mix that was locked.
    if (capsOf.has(page)) same(capsOf.get(page), [mixWords.hueWord(colour.hueName(round.guess.h), locale), mixWords.vividWord(round.guess.s, locale), mixWords.lightWord(round.guess.l, locale)], `${what}: the captions named the mix that was locked`);
    capsOf.delete(page);
    const shown = await page.evaluate(() => ({
      title: document.querySelector('.fm-title').textContent, gap: document.querySelector('.fm-gap')?.textContent, face: getComputedStyle(document.querySelector('.fm-gap')).fontFamily, size: parseFloat(getComputedStyle(document.querySelector('.fm-gap')).fontSize),
      points: `${document.querySelector('.fm-points .cu-live')?.textContent} ${document.querySelector('.fm-of')?.textContent}`, seam: [...document.querySelectorAll('.fm-seam i')].map((node) => getComputedStyle(node).backgroundColor), touching: (() => { const [a, b] = [...document.querySelectorAll('.fm-seam i')].map((node) => node.getBoundingClientRect()); return Math.abs(a.right - b.left) < 0.6 && a.width > 60 && Math.abs(a.width - b.width) < 1; })(),
      captions: [...document.querySelectorAll('.fm-fig figcaption')].map((node) => node.textContent), flags: document.querySelectorAll('.fm-pair .fm-fig > svg, .fm-pair .fm-fig > .fm-art').length, status: document.querySelector('.fm .sr-only[role="status"]').textContent, text: document.querySelector('.fm').innerText,
    }));
    same(read(shown.title), read(`${t.flagLine(mixWords.ownerText(round.owner))}${round.doubled ? ' ×2' : ''}`), `${what}: the title names the flag`);
    same(read(shown.gap), read(round.verdict), `${what}: the verdict is the difference in colour words`);
    check(/Erode|display/i.test(shown.face) && shown.size >= 23, `${what}: in the display face (${shown.face}, ${shown.size})`);
    same(read(shown.points), read(`${round.points * weight} ${t.of(100 * weight)}`), `${what}: then the points`);
    same(shown.seam, [colour.cssRgb(colour.hslToRgb(round.guess)), colour.cssRgb(colour.unpackRgb(round.target))], `${what}: the seam is the mix and the shade`);
    check(shown.touching && shown.flags === 2, `${what}: two flags side by side, and the two colours touch (${shown.flags} flags, touching ${shown.touching})`);
    same(shown.captions, [t.yourMix, t.theFlag], `${what}: both flags are named`);
    same(read(shown.status), read(`${round.verdict}. ${round.points * weight} ${t.of(100 * weight)}. ${round.difference}`), `${what}: a screen reader hears the verdict, the points and the sentence`);
    check(!FOREIGN[locale].test(shown.text), `${what}: no word of the other language in the reveal (${FOREIGN[locale].exec(shown.text)?.[0]})`);
  },
  headline(view, locale) {
    const best = view.history.reduce((top, row) => (!top || row.points >= top.points ? row : top), undefined);
    return { has: [mixWords.familyWord(best.family, locale), read(mixWords.ownerText(best.owner)), best.points >= 95 ? (locale === 'de' ? 'auf den Punkt' : 'spot on') : `${best.points} ${locale === 'de' ? 'von' : 'of'} 100`] };
  },
  async provePicture(page, view, locale, what) {
    const best = view.history.reduce((top, row) => (!top || row.points >= top.points ? row : top), undefined);
    const shown = await page.evaluate(() => [...document.querySelectorAll('.result-picture .fm-picture')].map((figure) => ({ seam: [...figure.querySelectorAll('.fm-picture-seam i')].map((node) => getComputedStyle(node).backgroundColor), captions: [...figure.querySelectorAll('figcaption span')].map((node) => node.textContent) })));
    check(shown.length >= 1, `${what}: the result has a picture`);
    for (const figure of shown) same(figure, { seam: [colour.cssRgb(colour.hslToRgb(best.guess)), colour.cssRgb(colour.unpackRgb(best.target))], captions: [this.words(locale).yourMix, this.words(locale).theFlag] }, `${what}: the picture is the seam of the best mix`);
  },
  rowText: (row, locale) => [row.name, read(`${row.points * row.weight} ${mixWords.MIX_WORDS[locale].of(100 * row.weight)}`), read(row.difference)],
};

const GAMES = [sizeUp, flagMixer];
const looksSeen = { near: 0, over: 0, under: 0 };
const VIEWPORTS = [{ width: 360, height: 640 }, { width: 375, height: 667 }, { width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1280, height: 900 }];
const SHORT = [{ width: 375, height: 553 }, { width: 360, height: 560 }, { width: 320, height: 568 }];
const LOW = [{ width: 640, height: 450 }, { width: 667, height: 375 }];
const sized = (viewport) => `${viewport.width}x${viewport.height}`;

// ── helpers ──────────────────────────────────────────────────────────────────────────────────
async function open(browser, game, mode, viewport, { locale = 'en', reducedMotion = 'no-preference', forcedColors = 'none', seed } = {}) {
  const touch = viewport.width < 1024;
  const context = await browser.newContext({ viewport, deviceScaleFactor: touch ? 2 : 1, isMobile: touch, hasTouch: touch, reducedMotion, forcedColors, serviceWorkers: 'block', locale: locale === 'de' ? 'de-DE' : 'en-US', timezoneId: 'Europe/Berlin' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const session = responder(game, mode, seed, locale);
  await context.route('**/*', session.handler);
  const what = `${game.slug} ${mode} ${locale} ${sized(viewport)}`;
  await page.goto(`${base}${locale === 'de' ? '/de' : ''}/games/${game.slug}${mode === 'practice' ? '/play?mode=practice' : ''}`, { waitUntil: 'load' });
  check(await page.evaluate(() => document.querySelector('.play')?.getAttribute('data-mode')) === mode, `${what}: the page is the ${mode} board`);
  // Hydrated: React has attached its props to a control of the board.
  check(await settles(page, (selector) => { const node = document.querySelector(selector); return !!node && Object.keys(node).some((key) => key.startsWith('__reactProps$')); }, game.range), `${what}: the board hydrates`);
  return { context, page, session, errors, what, locale };
}

/** Where the parts of the board lie. `fits` is what a phone needs: nothing wider than the screen, and the board ends above its dock without a scroll. */
const layout = (page, game) => page.evaluate(({ hero, foot, title }) => {
  const box = (node) => { if (!node) return null; const rect = node.getBoundingClientRect(); return { top: Math.round(rect.top * 10) / 10, bottom: Math.round(rect.bottom * 10) / 10, left: rect.left, width: Math.round(rect.width * 10) / 10, height: Math.round(rect.height * 10) / 10 }; };
  const heading = document.querySelector(title), line = parseFloat(getComputedStyle(heading).lineHeight);
  return { notice: !!document.querySelector('.play-stage .play-notice'), scrollY, innerHeight, innerWidth, wide: document.documentElement.scrollWidth - innerWidth, hero: hero ? box(document.querySelector(hero)) : null, foot: box(document.querySelector(foot)), dock: box(document.querySelector('.play-dock')), ask: box(heading.parentElement), lines: Math.round(heading.getBoundingClientRect().height / line) };
}, { hero: game.hero, foot: game.foot, title: game.title });

async function fits(page, game, what, { first = true, floor } = {}) {
  const at = await layout(page, game);
  check(at.wide <= 1, `${what}: nothing is wider than the screen (${at.wide} px)`);
  if (first) check(at.scrollY === 0 && at.dock.bottom <= at.innerHeight + 0.5 && at.foot.bottom <= at.dock.top + 0.5 && (!at.hero || at.hero.height >= (floor ?? (at.notice ? 120 : 150))), `${what}: without a scroll the drawing, the controls and the dock stand one above the other on the first screen (${JSON.stringify(at)})`);
  return at;
}

/** Every visible control of the table is at least 44 by 44 CSS px; the rows a player drags count as controls. */
async function targets(page, game, what, { open = true } = {}) {
  const small = await page.evaluate((rows) => {
    const found = [];
    for (const element of document.querySelectorAll(`.play-table a[href], .play-table button, .play-table select, .play-table summary, ${rows}`)) {
      if (!element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      const rect = element.getBoundingClientRect();
      if (rect.width && rect.height && (rect.width < 43.5 || rect.height < 43.5)) found.push(`${element.tagName.toLowerCase()}.${String(element.className).split(' ').slice(0, 2).join('.')} ${Math.round(rect.width)}x${Math.round(rect.height)}`);
    }
    return { found, rows: document.querySelectorAll(rows).length };
  }, game.rows);
  check((open ? small.rows >= 1 : small.rows === 0) && small.found.length === 0, `${what}: every button, slider row and link of the table is at least 44 by 44 px (${small.found.join(', ')})`);
}

const phaseOf = (page, game) => page.evaluate((board) => document.querySelector(board)?.getAttribute('data-phase') ?? null, game.board);
const dockButton = (page) => page.locator('.play-dock button:not(.session-error button)').first();
const told = (page) => settles(page, () => document.querySelector('.play')?.getAttribute('data-telling') !== 'run');
async function revealed(page, game, what) {
  const arrived = await settles(page, (board) => document.querySelector(board)?.getAttribute('data-phase') === 'reveal', game.board) && await told(page);
  const state = arrived ? '' : await page.evaluate((board) => `phase ${document.querySelector(board)?.getAttribute('data-phase')}, telling ${document.querySelector('.play')?.getAttribute('data-telling')}, marks "${document.querySelector('.round-marks')?.getAttribute('aria-label')}", dock "${document.querySelector('.play-dock')?.innerText}", focus ${document.activeElement?.tagName}.${document.activeElement?.className}`, game.board);
  check(arrived, `${what}: the reveal arrives and is told (${state})`);
  await sleep(450);
}
async function opened(page, game, index, what) {
  check(await settles(page, ({ board, open }) => document.querySelector(board)?.getAttribute('data-phase') === open, { board: game.board, open: game.open }), `${what}: round ${index + 1} opens`);
}
function gate() { let release; const held = new Promise((resolve) => { release = resolve; }); return { held, release }; }

/** The first lock: the server's board is given up for this check's own, which then stands untouched at round one. */
async function adopt({ page, session, what, locale }, game) {
  await game.touch(page);
  await dockButton(page).click();
  check(await settles(page, () => !document.querySelector('.play-dock button:not(.session-error button)')), `${what}: the page takes the board of this check, untouched again`);
  check(session.commits.length === 1 && session.commits[0].reset === true, `${what}: one request gave the first board up`);
  same(read(await page.locator(game.title).textContent()), game.titleOf(session.view().round, locale), `${what}: and shows its first round`);
}

/** One round to its reveal with the least a player does. */
async function playRound(page, game) {
  await game.touch(page);
  await dockButton(page).click();
  await settles(page, (board) => document.querySelector(board)?.getAttribute('data-phase') === 'reveal', game.board);
  await told(page);
  // The button goes on once the telling is over and has been seen for a moment (use-telling.ts).
  await sleep(450);
}
/** From a reveal to the next round or the result: the press of a player who waited for the telling. */
async function goOn(page) { await sleep(120); await dockButton(page).click(); }

// ── walk ─────────────────────────────────────────────────────────────────────────────────────
async function walkthrough(browser, game, mode, viewport, locale) {
  const run = await open(browser, game, mode, viewport, { locale });
  const { page, session, what, errors } = run;
  const phone = viewport.width < 768, t = game.words(locale);
  try {
    // The server's own first board: it fits, it waits, it says what to do, and it nudges once.
    if (game === sizeUp) {
      // The nudge, before anything else is done to the page: a second and a half after the board came to life the drawing breathes once and comes back. It sets nothing.
      const seen = await page.evaluate(async () => { const input = document.querySelector('.su input[type="range"]'); const values = []; const start = performance.now(); while (performance.now() - start < 3200) { values.push([Math.round(performance.now()), Number(input.value)]); await new Promise((resolve) => setTimeout(resolve, 40)); } return values; });
      const moved = seen.filter(([, value]) => value !== 0);
      check(moved.length >= 3 && moved[0][0] >= 1500 && Math.max(...moved.map(([, value]) => Math.abs(value))) >= 8 && seen[seen.length - 1][1] === 0, `${what}: the untouched slider nudges once and returns (${moved.length} frames off zero, first ${moved[0]?.[0]} ms after the page began to load, back at ${seen[seen.length - 1][1]})`);
      check(await page.evaluate(() => !document.querySelector('.play-dock button') && document.querySelector('.su-live').textContent.length > 0), `${what}: the nudge set no size: still no button`);
    } else {
      const nudge = await page.evaluate(() => { const style = getComputedStyle(document.querySelector('.fm-hue .fm-thumb')); return { name: style.animationName, delay: parseFloat(style.animationDelay), count: style.animationIterationCount }; });
      check(nudge.name === 'fm-nudge' && nudge.delay >= 1.4 && nudge.count === '1', `${what}: the hue thumb nudges once after a second and a half (${JSON.stringify(nudge)})`);
    }
    check(await phaseOf(page, game) === game.open, `${what}: the board opens on a round`);
    await fits(page, game, `${what}, first board`, { first: phone });
    await targets(page, game, `${what}, first board`);
    // The line that names the keys (24 December 2026) stands under the hint on a computer and is no part of the sentence.
    const dock = await page.evaluate(() => ({ hint: (document.querySelector('.play-dock .play-hint .key-hint > span') ?? document.querySelector('.play-dock .play-hint'))?.textContent ?? null, buttons: document.querySelectorAll('.play-dock button').length }));
    same(dock, { hint: t.hint, buttons: 0 }, `${what}: an untouched board shows its hint and no button`);
    await adopt(run, game);
    if (game !== sizeUp) check(await page.evaluate(() => getComputedStyle(document.querySelector('.fm-hue .fm-thumb')).animationName) === 'fm-nudge', `${what}: a fresh flag nudges again`);
    let revision = 0;
    for (let index = 0; index < 5; index += 1) {
      const where = `${what}, round ${index + 1}`;
      await opened(page, game, index, where);
      const round = session.view().round;
      check(round.index === index, `${where}: the check's board stands on it`);
      // Round three was already set while the answer to Next was held: its untouched state is not there to read.
      if (index === 2) same(read(await page.locator(game.title).textContent()), game.titleOf(round, locale), `${where}: the question`);
      else await game.proveOpen(page, round, locale, where);
      if (round.doubled) check(await page.locator(game.chip).isVisible(), `${where}: the round that counts double wears its mark`);
      const before = await fits(page, game, where, { first: phone });
      if (index === 0 && (viewport.width === 375 || viewport.width === 1280)) await page.screenshot({ path: `${SHOTS}/${game.slug}-${mode}-${locale}-open-${sized(viewport)}.png` });
      await game.touch(page, index + 1);
      await game.proveSet(page, round, locale, where);
      if (game !== sizeUp) check(await page.evaluate(() => getComputedStyle(document.querySelector('.fm-hue .fm-thumb')).animationName) === 'none', `${where}: a slider that was moved nudges no more`);
      const set = await fits(page, game, `${where}, set`, { first: phone });
      same([set.dock.top, set.hero?.top, set.hero?.height, set.ask.height], [before.dock.top, before.hero?.top, before.hero?.height, before.ask.height], `${where}: setting a value moves neither the drawing nor the dock`);
      same(read(await dockButton(page).textContent()), t.lock, `${where}: the button locks`);
      const commitsBefore = session.commits.length;
      if (index === 2) {
        // An aborted commit: the board stays, the error stands in the dock on the first screen, and the retry is the same request.
        session.plan.push({ abort: true });
        await dockButton(page).click();
        check(await settles(page, () => !!document.querySelector('.play-dock .session-error [role="alert"]')), `${where}: a lock that did not arrive says so in the dock`);
        const failed = await page.evaluate(() => { const edge = (node) => { const rect = node.getBoundingClientRect(); return rect.top >= 0 && rect.bottom <= innerHeight + 0.5; }; return { inside: scrollY === 0 && edge(document.querySelector('.session-error [role="alert"]')) && edge(document.querySelector('.session-error button')), phase: document.querySelector('.su, .fm').getAttribute('data-phase') }; });
        check(failed.inside && failed.phase === game.open, `${where}: the error and its retry are on the first screen, and the board is still open (${JSON.stringify(failed)})`);
        await page.locator('.session-error button').click();
        await revealed(page, game, where);
        const [lost, again] = session.commits.slice(commitsBefore);
        check(session.commits.length === commitsBefore + 2 && lost.outcome === 'aborted' && again.applied && again.revision === lost.revision && JSON.stringify(again.action) === JSON.stringify(lost.action), `${where}: the retry sends the same move at the same revision`);
      } else {
        // A double tap, or two Enters: one lock, and the reveal is not skipped.
        // Enter is the button: while the confirmation of the last Next is on its way the button is off and Enter does nothing,
        // so the keys wait for the button as a click on it would.
        check(await settles(page, () => document.querySelector('.play-dock button:not(.session-error button)')?.disabled === false), `${where}: the button is free to lock`);
        if (index === 1) { await page.locator(game.range).focus(); await page.keyboard.press('Enter'); await page.keyboard.press('Enter'); } else await dockButton(page).dblclick();
        await revealed(page, game, where);
        check(session.commits.length === commitsBefore + 1 && session.commits[commitsBefore].applied && session.commits[commitsBefore].action.t === 'lock', `${where}: a double press locks once (${session.commits.length - commitsBefore} requests)`);
      }
      revision += 1;
      check(session.revision() === revision && await phaseOf(page, game) === 'reveal', `${where}: the lock is committed and the reveal stays`);
      const view = session.view();
      await game.proveReveal(page, view, locale, where);
      const after = await fits(page, game, `${where}, reveal`, { first: phone });
      // The first round of this check stands under the frame's line "Practice was updated", which leaves with the lock: the fixture's doing. Every other round is held to the pixel.
      check(index === 0 || after.notice === before.notice, `${where}: no notice came or went`);
      if (after.notice === before.notice) same([after.dock.top, after.hero?.top, after.hero?.height, after.ask.top], [before.dock.top, before.hero?.top, before.hero?.height, before.ask.top], `${where}: the reveal moves neither the drawing nor the dock`);
      else same(after.dock.top, before.dock.top, `${where}: the reveal does not move the dock`);
      await targets(page, game, `${where}, reveal`, { open: false });
      same(read(await dockButton(page).textContent()), index === 4 ? t.result : t.next, `${where}: the button goes on`);
      if (index === 0 && (viewport.width === 375 || viewport.width === 1280)) await page.screenshot({ path: `${SHOTS}/${game.slug}-${mode}-${locale}-reveal-${sized(viewport)}.png` });
      if (index === 1) {
        // The next round is on screen while its confirmation is held, and cannot be locked yet.
        const hold = gate();
        session.plan.push({ gate: hold.held });
        await goOn(page);
        await opened(page, game, index + 1, `${where}, with the answer to Next held`);
        same(read(await page.locator(game.title).textContent()), game.titleOf(view.nextView.round, locale), `${where}: the next round is on screen before its confirmation`);
        await game.touch(page);
        const waiting = await page.evaluate(() => { const button = document.querySelector('.play-dock button:not(.session-error button)'); return button ? button.disabled : null; });
        check(waiting === true && session.commits[session.commits.length - 1].action?.t === 'next' && session.commits[session.commits.length - 1].outcome === 'pending', `${where}: its lock waits for the confirmation (${waiting})`);
        hold.release();
        check(await settles(page, () => document.querySelector('.play-dock button:not(.session-error button)')?.disabled === false), `${where}: and is free once it arrived`);
      } else await goOn(page);
      revision += 1;
    }
    // The result.
    check(await settles(page, () => document.querySelector('.play')?.getAttribute('data-phase') === 'done'), `${what}: the result opens`);
    await sleep(900);
    const final = session.view();
    const shown = await page.evaluate(() => ({
      headline: document.querySelector('.result-headline')?.textContent, score: document.querySelector('.result-score')?.textContent, pictures: document.querySelectorAll('.result-picture').length,
      seen: [...document.querySelectorAll('.result-picture')].filter((node) => node.checkVisibility()).length, rows: [...document.querySelectorAll('.result-review .rrow')].map((row) => row.innerText), title: document.querySelector('.result-review h2')?.textContent,
      review: document.querySelector('.result-review')?.innerText ?? '', wide: document.documentElement.scrollWidth - innerWidth, ids: [...document.querySelectorAll('[id]')].map((node) => node.id).filter((id, i, all) => all.indexOf(id) !== i),
    }));
    const headline = game.headline(final, locale);
    if (typeof headline === 'string') same(read(shown.headline), headline, `${what}: the headline is the best pair and how close it was`);
    else check(headline.has.every((part) => read(shown.headline).includes(part)), `${what}: the headline is the best mix, its flag and how close it was ("${shown.headline}" has ${headline.has.join(' | ')})`);
    check(read(shown.score).startsWith(String(final.total)) && read(shown.score).includes(read(t.of(600))), `${what}: the result counts ${final.total} ${t.of(600)} (${shown.score})`);
    check(shown.pictures >= 1 && shown.seen === 1, `${what}: one picture of the result is on screen (${shown.seen} of ${shown.pictures})`);
    await game.provePicture(page, final, locale, what);
    same(shown.rows.length, 5, `${what}: the review lists five rounds`);
    final.history.forEach((row, i) => { for (const part of game.rowText(row, locale)) check(read(shown.rows[i]).includes(part), `${what}: review row ${i + 1} holds "${part}" (${read(shown.rows[i])})`); });
    check(!FOREIGN[locale].test(shown.review), `${what}: the review is in the page's language (${FOREIGN[locale].exec(shown.review)?.[0]})`);
    check(shown.wide <= 1 && shown.ids.length === 0, `${what}: the result is no wider than the screen and no id stands twice (${shown.ids.join(', ')})`);
    if (viewport.width === 375 || viewport.width === 1280) await page.screenshot({ path: `${SHOTS}/${game.slug}-${mode}-${locale}-result-${sized(viewport)}.png`, fullPage: viewport.width === 375 });
    if (mode === 'practice') {
      // The same button deals a fresh board.
      const again = page.getByRole('button', { name: locale === 'de' ? 'Noch einmal' : 'One more', exact: true });
      check(await again.count() === 1, `${what}: the result offers one more board (${await page.evaluate(() => [...document.querySelectorAll('.play button')].map((node) => `${node.closest('section, aside, div[class]')?.className}: ${node.textContent}`).join(' | '))})`);
      await again.click();
      check(await settles(page, ({ board, open }) => document.querySelector(board)?.getAttribute('data-phase') === open, { board: game.board, open: game.open }) && session.posts.some((post) => post.started), `${what}: one more board is dealt and opens`);
      same(read(await page.locator(game.title).textContent()), game.titleOf(session.view().round, locale), `${what}: and it is the fresh one`);
    }
    check(session.posts.every((post) => post.outcome === 'answered' || post.outcome === 'aborted'), `${what}: every POST was answered or aborted here (${session.posts.filter((post) => post.outcome === 'pending').length} left open)`);
    same(errors, [], `${what}: no script error`);
  } finally { await run.context.close(); }
}

// ── reduced motion ───────────────────────────────────────────────────────────────────────────
async function reducedMotion(browser, game, viewport) {
  const run = await open(browser, game, 'practice', viewport, { reducedMotion: 'reduce' });
  const { page, what } = run;
  try {
    if (game === sizeUp) {
      const seen = await page.evaluate(async () => { const input = document.querySelector('.su input[type="range"]'); const values = new Set(); const start = performance.now(); while (performance.now() - start < 2800) { values.add(Number(input.value)); await new Promise((resolve) => setTimeout(resolve, 50)); } return [...values]; });
      same(seen, [0], `${what}, reduced motion: the slider does not nudge`);
    } else check(await page.evaluate(() => getComputedStyle(document.querySelector('.fm-hue .fm-thumb')).animationName) === 'none', `${what}, reduced motion: the hue thumb does not nudge`);
    await adopt(run, game);
    await game.touch(page);
    await dockButton(page).click();
    check(await settles(page, (board) => document.querySelector(board)?.getAttribute('data-phase') === 'reveal', game.board), `${what}, reduced motion: the reveal arrives`);
    // Nothing travels: what is drawn a moment after the lock is what stands a second later.
    const drawn = () => page.evaluate(() => [...document.querySelectorAll('.su-stage g, .fm-pair svg, .su-gap, .fm-gap')].map((node) => `${getComputedStyle(node).transform}|${getComputedStyle(node).opacity}`).join(';'));
    await sleep(120);
    const first = await drawn();
    await sleep(1100);
    same(await drawn(), first, `${what}, reduced motion: the reveal stands at once`);
    await game.proveReveal(page, run.session.view(), 'en', `${what}, reduced motion`);
  } finally { await run.context.close(); }
}

// ── the keyboard alone ───────────────────────────────────────────────────────────────────────
async function keyboardOnly(browser, game, mode, viewport) {
  const run = await open(browser, game, mode, viewport);
  const { page, session, what } = run;
  try {
    await adopt(run, game);
    for (let index = 0; index < 5; index += 1) {
      await opened(page, game, index, `${what}, keys`);
      await game.touch(page);
      check(await settles(page, () => document.querySelector('.play-dock button:not(.session-error button)')?.disabled === false), `${what}, keys, round ${index + 1}: the button is free to lock`);
      await page.keyboard.press('Enter');
      await revealed(page, game, `${what}, keys, round ${index + 1}`);
      check(await page.evaluate(() => document.activeElement?.closest('.play-dock') !== null && document.activeElement?.tagName === 'BUTTON'), `${what}, keys, round ${index + 1}: after a lock the focus stands on the button that goes on`);
      // The button goes on once the telling is over and has been seen for a moment (use-telling.ts).
      await sleep(450);
      await page.keyboard.press('Enter');
      if (index < 4) {
        await opened(page, game, index + 1, `${what}, keys`);
        check(await page.evaluate(() => document.activeElement?.type === 'range'), `${what}, keys, round ${index + 2}: a new round puts the focus on its slider`);
      }
    }
    check(await settles(page, () => document.querySelector('.play')?.getAttribute('data-phase') === 'done'), `${what}, keys: five rounds with the keyboard alone end in the result`);
    check(session.commits.filter((commit) => commit.applied).length === 10, `${what}, keys: ten moves were committed, no more (${session.commits.filter((commit) => commit.applied).length})`);
    check(await settles(page, () => !!document.activeElement?.closest('.result-hero')), `${what}, keys: the result takes the focus`);
  } finally { await run.context.close(); }
}

// ── the longest words ────────────────────────────────────────────────────────────────────────
/** The seeds whose first, and whose doubled, round ask with the longest text in a language. */
function longest(game, locale, count) {
  const first = [], last = [];
  for (let seed = 1; seed <= 2500; seed += 1) {
    const state = game.module.create(seed, 'practice', day);
    first.push({ seed, at: 0, weight: game.weight(game.project(state, locale).round, locale) });
    // The doubled round's names are in the state; its words are made by projecting a state that stands on it.
    const rounds = state.rounds.length;
    const there = { ...state, current: rounds - 1 };
    const round = game.project(there, locale).round;
    if (round && round.index === rounds - 1) last.push({ seed, at: rounds - 1, weight: game.weight(round, locale) });
  }
  const top = (list, n) => list.sort((a, b) => b.weight - a.weight).filter((entry, i, all) => i === 0 || entry.weight !== all[i - 1].weight).slice(0, n);
  return [...top(first, count), ...top(last, 1)];
}
async function longestWords(browser, game, viewport, locale) {
  for (const entry of longest(game, locale, 3)) {
    const run = await open(browser, game, 'practice', viewport, { locale, seed: entry.seed });
    const { page, session } = run;
    const what = `${run.what}, seed ${entry.seed} round ${entry.at + 1} (${entry.weight} letters)`;
    try {
      await adopt(run, game);
      for (let index = 0; index < entry.at; index += 1) { await opened(page, game, index, what); await playRound(page, game); await goOn(page); }
      await opened(page, game, entry.at, what);
      const round = session.view().round;
      same(read(await page.locator(game.title).textContent()), game.titleOf(round, locale), `${what}: the long question is on screen`);
      // The longest question of a language takes three lines, and the first round of this check stands under the frame's notice: the drawing is then at its smallest, a hundred pixels at the least.
      const phone = viewport.width < 768;
      const before = await fits(page, game, what, { first: phone && viewport.height >= 640, floor: 100 });
      check(before.lines <= 3, `${what}: the question takes three lines at most (${before.lines})`);
      const whole = await page.evaluate(() => [...document.querySelectorAll('.su-name-line b, .fm-title b, .su-live, .su-step, .fm-cap span')].filter((node) => node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).display !== 'inline').map((node) => node.textContent));
      same(whole, [], `${what}: no name or word is cut off`);
      await page.screenshot({ path: `${SHOTS}/${game.slug}-${locale}-long-${entry.at ? 'doubled' : 'first'}-${sized(viewport)}.png` });
      if (game === sizeUp) {
        // Both ends of the slider: the live line changes its length, and nothing around it moves.
        await page.locator(game.range).focus();
        for (const key of ['End', 'Home']) {
          await page.keyboard.press(key);
          const at = await fits(page, game, `${what}, slider at ${key}`, { first: phone && viewport.height >= 640, floor: 100 });
          same([at.dock.top, at.hero.top, at.hero.height, at.foot.height], [before.dock.top, before.hero.top, before.hero.height, before.foot.height], `${what}: with the slider at ${key} the drawing, the controls and the dock stand where they stood`);
        }
      } else await game.touch(page);
      await dockButton(page).click();
      await revealed(page, game, what);
      const after = await fits(page, game, `${what}, reveal`, { first: phone && viewport.height >= 640, floor: 100 });
      if (after.notice === before.notice) same([after.dock.top, after.hero?.top, after.hero?.height, after.ask.top], [before.dock.top, before.hero?.top, before.hero?.height, before.ask.top], `${what}: the reveal moves neither the drawing nor the dock`);
      else check(entry.at === 0, `${what}: only the first round stands under the frame's notice`);
      if (game === sizeUp) {
        same(after.foot.height, before.foot.height, `${what}: the outcome takes the place of the slider, not a pixel more`);
        looksSeen[await page.evaluate(() => document.querySelector('.su-stage').getAttribute('data-guess'))] += 1;
      }
    } finally { await run.context.close(); }
  }
}

// ── short screens ────────────────────────────────────────────────────────────────────────────
async function shortScreen(browser, game, viewport, { first }) {
  const run = await open(browser, game, 'practice', viewport);
  const { page, what } = run;
  try {
    for (const state of ['open', 'reveal']) {
      if (state === 'reveal') { await adopt(run, game); await playRound(page, game); await sleep(400); }
      await page.evaluate(() => scrollTo(0, 0));
      const at = await fits(page, game, `${what}, short, ${state}`, { first: false });
      if (first) check(at.foot.bottom <= at.dock.top + 0.5 && at.dock.bottom <= at.innerHeight + 0.5, `${what}, short, ${state}: the board still ends above its dock on the first screen (${JSON.stringify(at)})`);
      // Nothing lies over a slider or the button: scrolled into the middle of the screen, a press on it reaches it.
      const covered = await page.evaluate((rows) => {
        const found = [];
        for (const node of document.querySelectorAll(`${rows}, .play-dock button`)) {
          if (!node.checkVisibility()) continue;
          node.scrollIntoView({ block: 'center' });
          const rect = node.getBoundingClientRect(), hit = document.elementsFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2).find((item) => item.localName !== 'nextjs-portal');
          if (!hit || !(node.contains(hit) || hit.contains(node) && hit.closest('.play-stage, .play-dock'))) found.push(`${node.className.split(' ')[0]} under ${hit?.className ?? 'nothing'}`);
        }
        return found;
      }, game.rows);
      same(covered, [], `${what}, short, ${state}: nothing lies over a slider or the button`);
    }
  } finally { await run.context.close(); }
}

// ── fingers ──────────────────────────────────────────────────────────────────────────────────
async function finger(client, path, pause = 16) {
  const point = ([x, y]) => [{ x, y, id: 1 }];
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(path[0]) });
  for (const step of path.slice(1)) { await sleep(pause); await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(step) }); }
  await sleep(pause);
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(120);
}
const line = (from, to, steps = 10) => Array.from({ length: steps + 1 }, (_, i) => [from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps]);
async function fingers(browser, game, viewport) {
  const run = await open(browser, game, 'practice', viewport);
  const { page, what } = run;
  try {
    const client = await run.context.newCDPSession(page);
    const row = game === sizeUp ? '.su-range' : '.fm-hue';
    const value = () => page.evaluate((selector) => Number(document.querySelector(selector).value), game.range);
    const box = await page.locator(row).boundingBox();
    const middle = [box.x + box.width / 2, box.y + box.height - 20];
    const start = await value();
    // A finger that goes up the page over the slider scrolls the page and sets nothing.
    await finger(client, line(middle, [middle[0] + 4, middle[1] - 160]));
    const scrolled = await page.evaluate(() => scrollY);
    check(await value() === start && scrolled > 40 && await page.evaluate(() => !document.querySelector('.play-dock button')), `${what}, finger: a finger going up over the slider scrolls the page (${scrolled} px) and sets nothing`);
    // The page comes to rest before the next finger: a fling goes on for a moment.
    await sleep(600);
    await page.evaluate(() => scrollTo(0, 0));
    await sleep(200);
    if (game !== sizeUp) {
      // A word of a caption takes no press.
      const cap = await page.locator('.fm-hue .fm-cap').boundingBox();
      await page.touchscreen.tap(cap.x + cap.width - 12, cap.y + cap.height / 2);
      check(await value() === start, `${what}, finger: a tap on a word of the caption sets nothing`);
    }
    // A sideways drag is the slider's.
    const again = await page.locator(row).boundingBox();
    const from = [again.x + again.width / 2, again.y + again.height - 20];
    await finger(client, line(from, [from[0] + 70, from[1] + 3]));
    const dragged = await value();
    const rest = await page.evaluate(() => scrollY);
    check(dragged !== start && rest === 0 && await dockButton(page).count() === 1, `${what}, finger: a sideways drag sets the value (${start} to ${dragged}), scrolls nothing (${rest}) and brings the button`);
    // A tap sets it where the finger is.
    await page.touchscreen.tap(again.x + again.width * 0.25, again.y + again.height - 20);
    const tapped = await value();
    const min = await page.evaluate((selector) => Number(document.querySelector(selector).min), game.range), max = await page.evaluate((selector) => Number(document.querySelector(selector).max), game.range);
    check(Math.abs((tapped - min) / (max - min) - 0.25) < 0.06, `${what}, finger: a tap sets the value under the finger (${tapped} of ${min} to ${max})`);
  } finally { await run.context.close(); }
}

// ── forced colours ───────────────────────────────────────────────────────────────────────────
async function forcedColours(browser, game, viewport) {
  const run = await open(browser, game, 'practice', viewport, { forcedColors: 'active' });
  const { page, what } = run;
  try {
    check(await page.evaluate(() => matchMedia('(forced-colors: active)').matches), `${what}: forced colours are on`);
    if (game === sizeUp) {
      const drawn = await page.evaluate(() => ({ ref: getComputedStyle(document.querySelector('.su-ref path')).fill, guess: getComputedStyle(document.querySelector('.su-guess path')).fill, ground: getComputedStyle(document.querySelector('.su-ground')).stroke, input: getComputedStyle(document.querySelector('.su-range input')).forcedColorAdjust, step: getComputedStyle(document.querySelector('.su-step')).borderTopWidth, tag: getComputedStyle(document.querySelector('.su-name-target .su-tag')).color }));
      check(drawn.ref !== drawn.guess && drawn.ref !== 'none' && drawn.guess !== 'none' && drawn.ground !== 'none', `${what}, forced colours: the two shapes keep two colours and the ground line stays (${JSON.stringify(drawn)})`);
      check(drawn.input === 'none' && drawn.step === '1px', `${what}, forced colours: the slider keeps its own drawing and a step button has a line around it`);
    } else {
      const drawn = await page.evaluate(() => ({ art: getComputedStyle(document.querySelector('.fm-art')).forcedColorAdjust, track: getComputedStyle(document.querySelector('.fm-track')).outlineStyle, hue: getComputedStyle(document.querySelector('.fm-hue .fm-track')).backgroundImage, thumb: getComputedStyle(document.querySelector('.fm-thumb')).borderTopStyle }));
      check(drawn.art === 'none' && drawn.track === 'solid' && drawn.hue.includes('gradient') && drawn.thumb === 'solid', `${what}, forced colours: the flag and the tracks keep their colours, with a line where a shadow was (${JSON.stringify(drawn)})`);
    }
    await adopt(run, game);
    await playRound(page, game);
    const view = run.session.view();
    if (game === sizeUp) check(await page.evaluate(() => document.querySelectorAll('.su-ghost path').length > 0 && getComputedStyle(document.querySelector('.su-key i')).borderTopStyle !== 'none'), `${what}, forced colours: the guess is still drawn beside the true size, and the key has its marks`);
    else same(await page.evaluate(() => [...document.querySelectorAll('.fm-seam i')].map((node) => getComputedStyle(node).backgroundColor)), [colour.cssRgb(colour.hslToRgb(view.round.guess)), colour.cssRgb(colour.unpackRgb(view.round.target))], `${what}, forced colours: the two colours of the reveal are the mix and the shade`);
  } finally { await run.context.close(); }
}

// ── run ──────────────────────────────────────────────────────────────────────────────────────
const PARTS = ['walk', 'reduced', 'keys', 'pairs', 'short', 'fingers', 'forced'];
const only = (process.env.ESTIMATE_UI_ONLY ?? '').split(',').map((part) => part.trim()).filter(Boolean);
for (const part of only) if (!PARTS.includes(part)) throw new Error(`ESTIMATE_UI_ONLY: no part "${part}" (known: ${PARTS.join(', ')})`);
const runs = (part) => only.length === 0 || only.includes(part);
const onlyGames = (process.env.ESTIMATE_UI_GAMES ?? '').split(',').map((slug) => slug.trim()).filter(Boolean);
for (const slug of onlyGames) if (!GAMES.some((game) => game.slug === slug)) throw new Error(`ESTIMATE_UI_GAMES: no game "${slug}"`);
const partial = only.length > 0 || onlyGames.length > 0;

const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const jobs = [];
const ran = [];
const part = (name, label, ...list) => { if (runs(name)) { jobs.push(...list); ran.push(label); } };
for (const game of GAMES) {
  if (onlyGames.length && !onlyGames.includes(game.slug)) continue;
  const daily = registry.find((item) => item.slug === game.slug).availableModes.includes('daily');
  check(daily, `${game.slug} is a daily`);
  for (const mode of ['practice', 'daily']) for (const locale of LOCALES) {
    // English at every size; German where its longer words are tightest and on the desktop layout.
    const sizes = locale === 'en' ? VIEWPORTS : [VIEWPORTS[0], VIEWPORTS[1], VIEWPORTS[4]];
    part('walk', `${game.slug} ${mode} ${locale}`, ...sizes.map((viewport) => () => walkthrough(browser, game, mode, viewport, locale)));
  }
  part('reduced', `${game.slug} with reduced motion`, ...[VIEWPORTS[1], VIEWPORTS[4]].map((viewport) => () => reducedMotion(browser, game, viewport)));
  for (const mode of ['practice', 'daily']) part('keys', `${game.slug} ${mode} with the keyboard alone`, () => keyboardOnly(browser, game, mode, VIEWPORTS[4]));
  part('pairs', `${game.slug} with its longest words in both languages (320x568, 360x640, 1280x900)`, ...LOCALES.flatMap((locale) => [{ width: 320, height: 568 }, VIEWPORTS[0], VIEWPORTS[4]].map((viewport) => () => longestWords(browser, game, viewport, locale))));
  part('short', `${game.slug} on short screens (${[...SHORT, ...LOW].map(sized).join(', ')})`, ...SHORT.map((viewport) => () => shortScreen(browser, game, viewport, { first: viewport.height >= 553 && viewport.width >= 360 })), ...LOW.map((viewport) => () => shortScreen(browser, game, viewport, { first: false })));
  part('fingers', `${game.slug} under a finger`, ...[VIEWPORTS[1], SHORT[0]].map((viewport) => () => fingers(browser, game, viewport)));
  part('forced', `${game.slug} under forced colours`, () => forcedColours(browser, game, VIEWPORTS[1]));
}
mkdirSync(SHOTS, { recursive: true });
try {
  await inLanes(jobs, (job) => job());
  // Every kind of Size Up reveal was on screen: a guess on the true outline, one under it and one over it.
  if (runs('walk') && runs('pairs') && (!onlyGames.length || onlyGames.includes('size-up'))) check(looksSeen.near + looksSeen.under + looksSeen.over > 20 && looksSeen.over > 0 && looksSeen.under + looksSeen.near > 0, `size-up: the reveals showed a guess near the true size (${looksSeen.near}), under it (${looksSeen.under}) and over it (${looksSeen.over})`);
} finally {
  await browser.close();
}
if (partial) console.log(`check-estimate-ui: PARTIAL RUN, no pass of this check (only ${[...only, ...onlyGames].join(', ')}): ${checks} checks; ${ran.join(', ')}`);
else console.log(`check-estimate-ui: ${checks} checks at ${VIEWPORTS.map(sized).join(', ')} in English and German; ${ran.join('; ')}; every POST answered or aborted locally`);
