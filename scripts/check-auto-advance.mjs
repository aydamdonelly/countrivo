// Higher or Lower: one tap per round. A pointer call moves on by itself after AUTO_ADVANCE_MS, a
// keyboard call and reduced motion keep the explicit Next, Source and a key press cancel, and
// each reveal sends exactly one "next". Also: the status line waits 400 ms, practice recap rows
// carry no points, a practice result has no name form.
//
// After the review of 21 December 2026: a tap that was on its way to Next never lands on the calls
// or on the result the timer put in its place (SWAP_GUARD_MS, and a press counts only for the
// control it began on); the player can hold a reveal with a tap anywhere else and switch the
// automatic advance off for good; a press held since before the reveal blocks it; help spends the
// round; a click without a real pointer never arms; the status line fades in; the control row
// stands still between question and reveal; the practice result row lines up with its card.
// The control row also stands still between two rounds: a game that counts keeps two value lines
// for a small count without a word, the longest names of the pool are set a step smaller instead
// of taking a third line, and the question keeps the lines its width needs.
//
// Local UI only. The practice route is the only page opened (its GET writes nothing; the daily
// route can store today's board snapshot), and every POST is answered here with a synthetic
// acknowledgement or aborted, so no move, name or usage batch reaches the database.
// Run: PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs node --import tsx scripts/check-auto-advance.mjs
import assert from 'node:assert/strict';
import Module, { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url), load = Module._load;
Module._load = function (name, parent, main) { return name === 'server-only' || name.endsWith('.css') ? {} : load.call(this, name, parent, main); };
// The no-script recap is rendered here as a component; its form actions are never called.
{ const id = require.resolve('../src/app/actions/no-script-games.ts'); require.cache[id] = { id, filename: id, loaded: true, exports: { noScriptMove() {}, noScriptPublish() {} } }; }
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { gameModule: higher, currentAnswer } = require('../src/games/higher-or-lower/module.ts');
const { statTable } = require('../src/lib/game-logic/higher-or-lower/engine.ts');
const { HOL_STATS, cardValue } = require('../src/lib/game-logic/higher-or-lower/stats.ts');
const { higherView } = require('../src/server/quick-sessions.ts');
const { getTodayDateKey } = require('../src/lib/daily-seed.ts');
const { NoScriptGame } = require('../src/features/play/no-script-game.tsx');
Module._load = load;

const base = process.env.COUNTRIVO_QA_BASE ?? 'http://localhost:3290';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('Local QA only.');
if (!process.env.PLAYWRIGHT_MODULE) throw new Error('Set PLAYWRIGHT_MODULE to an existing playwright-core/index.mjs');
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const out = process.env.COUNTRIVO_QA_OUT ?? '.check-render/auto-advance'; mkdirSync(out, { recursive: true });

let checks = 0; const report = [];
function check(value, label) { assert(value, label); checks++; }
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
// React reads a string that starts with $ as a reference ("$7 425" would be chunk 7), so such strings are escaped as $$.
const flight = value => JSON.stringify(value, (_key, item) => (typeof item === 'string' && item.startsWith('$') ? `$${item}` : item));
const respond = (route, value) => route.fulfill({ status: 200, contentType: 'text/x-component', body: `0:{"a":"$@1","f":""}\n1:${flight(value)}\n` });

// The countdown is written twice, once for the timer and once for the fill. They must agree.
const machine = readFileSync(new URL('../src/games/higher-or-lower/auto-advance.ts', import.meta.url), 'utf8');
const AUTO = Number(/export const AUTO_ADVANCE_MS = (\d+);/.exec(machine)?.[1]);
// How long the calls of a pair the timer dealt stay inert. The review asked for 600 to 800 ms.
const GUARD = Number(/export const SWAP_GUARD_MS = (\d+);/.exec(machine)?.[1]);
const css = readFileSync(new URL('../src/features/play/quick-remote.css', import.meta.url), 'utf8');
check(AUTO === 1500, `AUTO_ADVANCE_MS is 1500 (${AUTO})`);
check(GUARD >= 600 && GUARD <= 800, `SWAP_GUARD_MS is between 600 and 800 (${GUARD})`);
check(Number(/--qr-auto-advance:\s*(\d+)ms/.exec(css)?.[1]) === AUTO, 'The fill in quick-remote.css runs for AUTO_ADVANCE_MS');
check(/prefers-reduced-motion:\s*no-preference\)\s*\{[^@]*\[data-auto="armed"\]::before/.test(css), 'The fill exists only where motion is welcome');

/** Public views of one session, from the real engine and the real projection: playing, reveal, playing, … */
const day = getTodayDateKey();
function session(mode, rightCall, calls, seed = 73) {
  let state = higher.create(seed, mode, day); const views = [higherView(state, mode, day)];
  for (let call = 0; call < calls && !higher.done(state); call++) {
    const right = currentAnswer(state);
    state = higher.reduce(state, { t: 'guess', c: rightCall(call) ? right : right === 'higher' ? 'lower' : 'higher' }); views.push(higherView(state, mode, day));
    state = higher.reduce(state, { t: 'advance', ui: true }); views.push(higherView(state, mode, day));
  }
  return views;
}
/**
 * The first session, from seed 73 on, that shows only countries of at most 22 letters. The pool changes with the day,
 * and on some days seed 73 deals "Saint Vincent and the Grenadines": on a desktop its question takes a second line,
 * which moves the buttons between two rounds and would fail the comparisons below for no fault of the board. What a
 * long country does is measured on its own further down.
 */
function plain(mode, rightCall, calls) {
  for (let seed = 73; seed < 473; seed++) {
    const views = session(mode, rightCall, calls, seed);
    if (views.every(view => [view.left, view.right].every(country => !country || country.name.length <= 22))) return views;
  }
  throw new Error('No session without a long country among 400 seeds');
}
const streak = plain('practice', () => true, 6);            // never ends within this check
const lost = plain('practice', call => call < 2, 6);        // right, right, wrong: the result
// A session whose second pair asks about a long country, looked up through the engine for the same reason: a name of
// two lines in the card of a 375 px phone, which makes the tall board.
const tall = Array.from({ length: 400 }, (_, index) => session('practice', () => true, 3, index + 1)).find(views => views[2].phase === 'playing' && views[2].right.name.length >= 20 && views[2].right.name.length <= 22 && views[1].right.name.length <= 22 && views[1].left.name.length <= 22);
check(tall !== undefined, 'Fixtures: a practice session with a long country in its second pair exists');
const daily = plain('daily', call => call !== 4, 10);       // ten calls, then the result
// What the nine statistics print for the whole pool, from the engine's own tables: the premises of the heights the
// board keeps. A count is written with a word ("677 thousand") or, below ten thousand, as a bare whole number.
const pool = HOL_STATS.map(stat => statTable(stat).cards.map(card => ({ name: card.name, value: cardValue(stat, card.value) })));
const worded = value => /\s[A-Za-z]+$/.test(value ?? ''), whole = value => /^\d[\d\s]*$/.test(value ?? ''), counted = value => worded(value) || whole(value);
check(pool.every(cards => cards.every(card => counted(card.value)) || cards.every(card => !counted(card.value))), 'Fixtures: a statistic prints counts for every country or for none, so one value tells for the whole game');
const mixes = cards => cards.some(card => whole(card.value)) && cards.some(card => worded(card.value));
check(pool.some(mixes), 'Fixtures: one statistic prints a small count without a word next to counts with one');
const poolNames = [...new Set(pool.flatMap(cards => cards.map(card => card.name)))].sort((a, b) => b.length - a.length);
const longNames = poolNames.filter(name => name.length > 22), usualNames = poolNames.filter(name => name.length <= 22);
check(poolNames.length >= 190 && longNames.length >= 1 && longNames.length <= 4, `Fixtures: ${poolNames.length} country names, ${longNames.length} of them longer than 22 letters (${longNames.join(', ')})`);
// A practice session of such a statistic, every value in it with a word and every name short. The two cases below
// are made from it: they do not depend on which countries the day's pool happens to deal.
const tableOf = view => pool.find(cards => cards.some(card => card.name === view.left.name && card.value === view.left.value));
const counting = (() => {
  for (let seed = 73; seed < 473; seed++) {
    const views = session('practice', () => true, 3, seed), names = [...new Set(views.flatMap(view => [view.left.name, view.right.name]))], asked = views[2].right.name;
    if (views[2].phase === 'playing' && mixes(tableOf(views[0]) ?? []) && names.every(name => name.length <= 14) && views.slice(0, 5).every(view => [view.left.value, view.right.value].every(value => value === null || worded(value)))
      && names.every(name => name === asked || !name.includes(asked))) return views;
  }
  throw new Error('No practice session of a counting statistic with short names among 400 seeds');
})();
const rewritten = (view, from, to) => JSON.parse(JSON.stringify(view), (_key, item) => (typeof item === 'string' ? item.replaceAll(from, to) : item));
/** `counting` with the country its second pair asks about under another name, in the cards and in every sentence. */
const renamed = name => counting.map(view => rewritten(view, counting[2].right.name, name));
/** `counting` with a small count for the country its first pair reveals: bare in that reveal and through the second pair. */
const smallCount = tableOf(counting[0]).find(card => whole(card.value)).value;   // a figure this statistic really prints
const small = counting.map((view, index) => (index >= 1 && index <= 3 ? rewritten(view, counting[1].right.value, smallCount) : view));
check(small[1].right.value === smallCount && small[2].left.value === smallCount && small[2].right.value === null && worded(small[3].right.value) && small[3].left.value === smallCount,
  `Fixtures: the second pair knows a small count (${small[2].left.name} ${smallCount}, ${small[2].unit}) and reveals one with a word (${small[3].right.name} ${small[3].right.value})`);
check(lost.at(-1).phase === 'finished' && daily.at(-1).phase === 'finished' && daily.length === 21, 'Fixtures end where the check expects');
const run = { id: 991235, displayName: 'guest-a12bc345', gameSlug: 'higher-or-lower', mode: 'practice', dailyDate: null, scoreRaw: 2, scoreMax: 13, scoreSortValue: 2, scoreNormalized: 0.15,
  scoreDisplay: '2 in a row', rankDaily: null, percentile: null, isPersonalBest: false, resultJson: { qaFixture: true }, completedAt: new Date().toISOString(), dailyNameCount: 0,
  leaderboard: { available: true, entries: [], playerCount: 0, gameSlug: 'higher-or-lower', dateKey: day } };
// The same result as a daily run: its entry block carries the name field, which a stray tap must not focus.
const dailyRun = { ...run, id: 991236, mode: 'daily', dailyDate: day, rankDaily: null, rankPreview: { rank: 1, playerCount: 1 } };

// Without JavaScript the recap of practice Higher or Lower names no points either; the daily one keeps them.
for (const [mode, views, points] of [['practice', lost, false], ['daily', daily, true]]) {
  const html = renderToStaticMarkup(React.createElement(NoScriptGame, { slug: 'higher-or-lower', token: 'auto-advance-fixture', revision: 0, quick: views.at(-1), run: { ...run, mode } }));
  check(html.includes('How it went') && html.includes('Your guess:') && html.includes('Points:') === points, `No-script recap, ${mode}: ${points ? 'every row keeps its points' : 'no row names points'}`);
}

const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });

/** Opens practice in a fresh context. Every POST stops in this handler. `result` is the run the finished view comes with. */
async function open(views, { viewport = { width: 390, height: 844 }, reducedMotion = 'no-preference', forcedColors = 'none', delay = 150, hasTouch = false, init = null, result = run } = {}) {
  const context = await browser.newContext({ viewport, reducedMotion, forcedColors, hasTouch });
  const page = await context.newPage(); page.setDefaultTimeout(20000);
  if (init) await page.addInitScript(init);
  const server = { revision: 0, log: [], delay, refuseNext: 0, refuseGuess: 0, foreign: 0, errors: [] };
  page.on('pageerror', error => server.errors.push(error.message));
  await page.route('**/*', async route => {
    const request = route.request();
    if (request.method() !== 'POST') return new URL(request.url()).origin === new URL(base).origin ? route.fallback() : route.abort();
    let input = null;
    try { input = request.headers()['next-action'] ? JSON.parse(request.postData() ?? '[]')[0] : null; } catch { input = null; }
    if (!input || typeof input !== 'object' || !input.action) { server.foreign++; return route.abort(); }   // usage batches and anything else
    const entry = { t: input.action.t, outcome: 'pending' }; server.log.push(entry);
    await sleep(server.delay);
    const reply = (success, error) => { const view = views[server.revision];
      return respond(route, { success, error, view, sessionToken: 'auto-advance-fixture', revision: server.revision, run: view.phase === 'finished' ? result : undefined, publishedName: view.phase === 'finished' ? result.displayName : null }); };
    if (input.action.t === 'next' && server.refuseNext > 0) { server.refuseNext--; entry.outcome = 'refused'; return reply(false, 'Connection interrupted. Try this move again.'); }
    if (input.action.t === 'guess' && server.refuseGuess > 0) { server.refuseGuess--; entry.outcome = 'refused'; return reply(false, 'Connection interrupted. Try this move again.'); }
    if (input.action.t !== (views[server.revision].phase === 'playing' ? 'guess' : 'next')) { entry.outcome = 'invalid'; return reply(false, 'Choose a valid move.'); }
    server.revision++; entry.outcome = 'committed'; return reply(true);
  });
  await page.goto(`${base}/games/higher-or-lower/play?mode=practice`, { waitUntil: 'networkidle' });
  /** Waits for the hydrated board and starts the page-side clock for everything the player sees. Again after a reload. */
  const watch = async () => {
    await page.waitForFunction(() => { const node = document.querySelector('.qr-call'); return node && Object.keys(node).some(key => key.startsWith('__reactProps')); });
    await page.evaluate(() => {
      const seen = window.autoAdvance = { armed: [], pressed: [], playing: [], busyNext: [], status: [], live: [], result: [], downs: [], clicks: [], shift: 0, shifts: 0 };
      let armed = false, pressed = false, playing = true, busyNext = false, status = '', live = true, result = false;
      new MutationObserver(() => {
        const now = performance.now(), q = selector => document.querySelector(selector);
        const a = !!q('.qr-call-controls > .btn[data-auto="armed"]'); if (a !== armed) { armed = a; if (a) seen.armed.push(now); }
        const p = !!q('.qr-call[aria-pressed="true"]'); if (p !== pressed) { pressed = p; if (p) seen.pressed.push(now); }
        const g = !!q('.qr-question'); if (g !== playing) { playing = g; if (g) seen.playing.push(now); }
        const b = !!q('.qr-call-controls > .btn[aria-busy="true"]'); if (b !== busyNext) { busyNext = b; if (b) seen.busyNext.push(now); }
        const s = q('.quick-remote .session-status')?.textContent ?? ''; if (s !== status) { status = s; seen.status.push({ at: now, text: s }); }
        // Both calls answer: the first moment a tap on them is a call.
        const calls = [...document.querySelectorAll('.qr-call')], l = calls.length === 2 && calls.every(button => !button.disabled); if (l !== live) { live = l; if (l) seen.live.push(now); }
        const r = !!q('.qr-result'); if (r !== result) { result = r; if (r) seen.result.push(now); }
      }).observe(document.querySelector('.quick-remote'), { subtree: true, childList: true, attributes: true, characterData: true });
      // Where every press and every click landed, before the page handles it.
      const landed = event => { const node = event.target instanceof Element ? event.target.closest('button, a, summary, input') ?? event.target : null;
        return { at: performance.now(), text: (node?.textContent ?? '').trim().slice(0, 24), tag: node?.tagName ?? '', disabled: !!node?.disabled, detail: event.detail }; };
      window.addEventListener('pointerdown', event => seen.downs.push(landed(event)), true);
      window.addEventListener('click', event => seen.clicks.push(landed(event)), true);
      // What moved by itself: layout shifts that no input explains.
      new PerformanceObserver(list => { for (const entry of list.getEntries()) if (!entry.hadRecentInput) { seen.shift += entry.value; seen.shifts++; } }).observe({ type: 'layout-shift' });
    });
  };
  await watch();
  const next = page.locator('.qr-call-controls > .btn');
  const cdp = hasTouch ? await context.newCDPSession(page) : null;
  return {
    page, server, next, watch,
    // A finger where the context has one, else the mouse. Both are real pointers to the page.
    tap: (x, y) => hasTouch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y),
    press: async (x, y) => { if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 7 }] }); else { await page.mouse.move(x, y); await page.mouse.down(); } },
    release: () => cdp ? cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) : page.mouse.up(),
    centre: async selector => { const box = await page.locator(selector).first().boundingBox(); return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; },
    /** Resolves within a frame of the moment the next question is on the page. */
    dealt: () => page.waitForFunction(count => window.autoAdvance.playing.length > count, 0),
    /** Sleeps until the page's own clock reads `at`. */
    until: async at => { const now = await page.evaluate(() => performance.now()); if (at > now) await sleep(at - now); },
    phase: () => page.evaluate(() => document.querySelector('.qr-result') ? 'result' : document.querySelector('.qr-verdict-line') ? 'reveal' : document.querySelector('.qr-question') ? 'question' : 'other'),
    call: index => page.locator('.qr-call').nth(index).click(),                       // a real mouse click: detail 1
    ready: () => page.waitForFunction(() => document.querySelectorAll('.qr-call').length === 2 && [...document.querySelectorAll('.qr-call')].every(button => !button.disabled)),
    reveal: () => page.locator('.qr-verdict-line').waitFor(),
    armed: async () => await page.locator('.qr-call-controls > .btn[data-auto="armed"]').count() === 1,
    sent: type => server.log.filter(entry => entry.t === type).length,
    seen: () => page.evaluate(() => window.autoAdvance),
    fill: () => next.evaluate(button => getComputedStyle(button, '::before').content),
    close: async () => { check(server.errors.length === 0, `No client errors: ${server.errors.join('; ')}`); await context.close(); },
  };
}
const within = (value, low, high) => value >= low && value <= high;
/** In the page, on a practice result: the own row against the board card, and the button that leads to the daily. */
const entryLayout = () => {
  const entry = document.querySelector('.leaderboard-entry'), you = entry.querySelector('.standing-you'), card = document.querySelector('.practice-standing'), button = card.querySelector('.btn');
  const round = value => Math.round(value * 10) / 10, edges = node => { const box = node.getBoundingClientRect(); return `${round(box.left)} ${round(box.right)}`; };
  const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT), tops = new Set();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) { const range = document.createRange(); range.selectNodeContents(node); for (const box of range.getClientRects()) if (box.width > 0) tops.add(Math.round(box.top)); }
  return { rowEdges: edges(you), cardEdges: edges(card), rowParts: [...you.children].map(node => node.className).join(' | '), slots: you.querySelectorAll('.standing-rank, .rank-marker, .standing-flag, .player-flag-none').length,
    entryClass: entry.className, buttonLines: tops.size, buttonLabel: button.innerText.trim(), buttonHeight: button.getBoundingClientRect().height, fits: document.documentElement.scrollWidth <= innerWidth + 1 };
};
// A finger on a phone, a mouse on a desktop: the two ways a stray tap reaches the board.
const pointers = [['touch 375x667', { viewport: { width: 375, height: 667 }, hasTouch: true }], ['mouse 1280x900', { viewport: { width: 1280, height: 900 } }]];

try {
  for (const viewport of [{ width: 375, height: 667 }, { width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    const size = `${viewport.width}x${viewport.height}`;
    const s = await open(streak, { viewport });
    // Where the buttons and everything under them stand. The first question on the page is the server's own pair, the
    // fixture's pairs begin with the first answer: positions are compared from the first reveal on.
    const rowOf = () => s.page.evaluate(() => { const round = value => Math.round(value * 10) / 10, box = node => { const r = node.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(round).join(' '); };
      const row = document.querySelector('.qr-call-controls'), buttons = [...row.querySelectorAll('button')]; const first = buttons[0].getBoundingClientRect(), last = buttons.at(-1).getBoundingClientRect();
      const under = document.querySelector('.qr-under'), notice = document.querySelector('.quick-remote .session-notice');
      return { row: box(row), span: [first.x, first.y, last.right - first.x, first.height].map(round).join(' '), under: box(under), toggle: box(document.querySelector('.qr-auto')),
        notice: box(notice), noticeIn: notice.parentElement === under, noticeBottom: notice.getBoundingClientRect().bottom, inner: innerHeight }; });
    const toggle = s.page.getByRole('switch', { name: 'Auto next', exact: true });
    check(await toggle.getAttribute('aria-checked') === 'true' && await toggle.evaluate(node => { const box = node.getBoundingClientRect(); return node.tagName === 'BUTTON' && box.height >= 44 && box.width >= 44; }),
      `${size}: the Auto next switch is there before the first call, on, a 44 px target`);
    // A long country must not move the buttons when the timer deals the next pair: tall phones keep the room for it.
    const room = { '375x667': 'question 72px, name 48px', '390x844': 'question 72px, name 48px', '1280x900': 'question 26px, name 0px' }[size];
    const kept = await s.page.evaluate(() => `question ${getComputedStyle(document.querySelector('.qr-prompt')).minHeight}, name ${getComputedStyle(document.querySelector('.qr-country .t-h3')).minHeight}`);
    check(kept === room, `${size}: the board keeps room for a long country (${kept})`);
    await s.call(0);
    check(await s.page.evaluate(() => document.querySelector('.qr-call').getAttribute('aria-pressed') === 'true' && [...document.querySelectorAll('.qr-call')].every(button => button.disabled)
      && document.querySelector('.quick-remote .session-status').textContent === '' && document.querySelector('.quick-remote .session-notice').dataset.state === 'pending'),
      `${size}: the tapped call is pressed at once and no status text appears`);
    await s.reveal();
    check(await s.armed(), `${size}: a pointer call starts the countdown on Next`);
    const fill = await s.next.evaluate(button => { const style = getComputedStyle(button, '::before');
      const animations = button.getAnimations({ subtree: true }).filter(animation => animation.animationName === 'qr-auto-fill');
      return { name: style.animationName, duration: parseFloat(style.animationDuration) * 1000, timing: style.animationTimingFunction, mode: style.animationFillMode, position: style.position,
        count: animations.length, pseudo: animations[0]?.effect.pseudoElement, iterations: animations[0]?.effect.getTiming().iterations,
        properties: [...new Set((animations[0]?.effect.getKeyframes() ?? []).flatMap(frame => Object.keys(frame).filter(key => !['offset', 'computedOffset', 'easing', 'composite'].includes(key))))],
        label: button.textContent, busy: button.getAttribute('aria-busy'), named: button.getAttribute('aria-label'), disabled: button.disabled, height: button.getBoundingClientRect().height }; });
    check(fill.name === 'qr-auto-fill' && fill.duration === AUTO && fill.timing === 'linear' && fill.mode === 'forwards' && fill.position === 'absolute', `${size}: the fill runs ${AUTO} ms, linear (${JSON.stringify(fill)})`);
    check(fill.count === 1 && fill.pseudo === '::before' && fill.iterations === 1 && fill.properties.join() === 'transform', `${size}: the fill is one finite transform animation on ::before`);
    check(fill.label === 'Next' && fill.busy === null && fill.named === null && !fill.disabled && fill.height >= 44, `${size}: the armed button is still an enabled button named Next`);
    const revealed = await rowOf();
    await sleep(AUTO / 2); await s.page.screenshot({ path: `${out}/armed-${size}.png` });
    await s.page.locator('.qr-question').waitFor();
    // The pair nobody asked for at this moment is dealt inert: a tap on its way to Next finds nothing to press.
    check(await s.page.evaluate(() => { const calls = [...document.querySelectorAll('.qr-call')]; return calls.length === 2 && calls.every(button => button.disabled && button.getAttribute('aria-pressed') === 'false'); }), `${size}: the calls of the pair the timer dealt are disabled, none of them pressed`);
    await s.page.screenshot({ path: `${out}/dealt-${size}.png` });
    await s.ready();
    let seen = await s.seen();
    check(within(seen.live[0] - seen.playing[0], GUARD - 50, GUARD + 400), `${size}: they come to life ${Math.round(seen.live[0] - seen.playing[0])} ms after the pair appeared`);
    check(within(seen.playing[0] - seen.armed[0], AUTO - 100, AUTO + 400), `${size}: the next pair opens ${Math.round(seen.playing[0] - seen.armed[0])} ms after the reveal`);
    // What is left to move by itself is the score in the progress row changing a digit (about 0.0001): far below the 0.03 a
    // round the review measured, and below what an empty box of the row under the buttons would add by changing its place.
    const asked = await rowOf();
    check(asked.row === revealed.row && asked.span === revealed.span && seen.shift < 0.001, `${size}: the calls it dealt stand exactly where Next stood, nothing under them moved by itself (${revealed.span} | ${asked.span}, shift ${seen.shift.toFixed(5)} in ${seen.shifts})`);
    check(asked.under === revealed.under && asked.toggle === revealed.toggle && asked.notice === revealed.notice && await toggle.evaluate(node => node.getBoundingClientRect().bottom <= innerHeight), `${size}: the row under the buttons, its switch and the line of the notice stay put, the switch on the first screen (${revealed.toggle} | ${asked.toggle})`);
    // The status line of a slow request stands in that row, so a phone shows it whole (it used to hang over the bottom edge at 375x667).
    check(asked.noticeIn && revealed.noticeIn && asked.noticeBottom <= asked.inner && revealed.noticeBottom <= revealed.inner, `${size}: the notice stands in the row under the buttons, on the first screen (${asked.notice} of ${asked.inner})`);
    check(s.sent('next') === 1 && s.sent('guess') === 1, `${size}: exactly one next was sent`);
    check(seen.status.length === 0, `${size}: fast answers never show the status line (${JSON.stringify(seen.status)})`);
    // Round two: Source cancels, and plain Next has the geometry of armed Next.
    await s.call(1); await s.reveal(); check(await s.armed(), `${size}: round two is armed`);
    const again = await rowOf();
    check(again.row === asked.row && again.span === asked.span, `${size}: Next stands exactly where the two calls stood (${asked.span} | ${again.span})`);
    check(again.under === asked.under && again.toggle === asked.toggle && again.notice === asked.notice, `${size}: the reveal moves nothing under the buttons (${asked.toggle} | ${again.toggle})`);
    const boxes = () => s.page.evaluate(() => ['.qr-call-controls > .btn', '.qr-call-controls', '.qr-pair', '.qr-verdict-line', '.qr-info summary'].map(selector => { const box = document.querySelector(selector).getBoundingClientRect(); return [box.x, box.y, box.width, box.height].map(value => Math.round(value * 10) / 10).join(' '); }).join(' | '));
    const armedBoxes = await boxes();
    await s.page.locator('.qr-info summary').click();
    check(!(await s.armed()) && await s.fill() === 'none' && await s.page.locator('.qr-info details').evaluate(node => node.open), `${size}: opening Source returns Next to its plain state`);
    check(await boxes() === armedBoxes, `${size}: the countdown moves nothing (${armedBoxes})`);
    await s.page.screenshot({ path: `${out}/source-${size}.png` });
    await sleep(AUTO + 400);
    check(s.sent('next') === 1 && await s.page.locator('.qr-verdict-line').count() === 1, `${size}: nothing is sent after Source was opened`);
    await s.next.click(); await s.page.locator('.qr-question').waitFor(); await s.ready();
    check(s.sent('next') === 2, `${size}: Next still advances`);
    check(await s.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${size}: no horizontal overflow`);
    report.push({ size, advancedAfterMs: Math.round(seen.playing[0] - seen.armed[0]), fill });
    await s.close();

    // A wrong practice call: the reveal moves into the result by itself, and the result has no points and no name form.
    const r = await open(lost, { viewport });
    for (let call = 0; call < 3; call++) { await r.ready(); await r.call(call % 2); await r.reveal(); if (call < 2) await r.page.locator('.qr-question').waitFor(); }
    await r.page.locator('.qr-result .leaderboard-entry').waitFor();
    const result = await r.page.evaluate(() => { const rows = [...document.querySelectorAll('.qr-history-row')], entry = document.querySelector('.leaderboard-entry');
      return { rows: rows.length, tracks: rows.map(row => getComputedStyle(row).gridTemplateColumns.split(' ').length).join(), cells: rows.map(row => row.children.length).join(), points: document.querySelectorAll('.qr-history-row .t-score').length,
        plus: rows.some(row => row.textContent.includes('+')), unscored: document.querySelector('.qr-history').dataset.points, title: entry.querySelector('.standing-title').textContent, controls: entry.querySelectorAll('input, form, button').length,
        text: entry.textContent, own: entry.querySelector('.standing-you .standing-label').textContent, standing: !!document.querySelector('.practice-standing'), fits: document.documentElement.scrollWidth <= innerWidth + 1 }; });
    const layout = await r.page.evaluate(entryLayout);
    seen = await r.seen();
    check(r.sent('guess') === 3 && r.sent('next') === 3 && r.server.log.every(entry => entry.outcome === 'committed'), `${size}: three taps played three rounds into the result (${JSON.stringify(r.server.log)})`);
    check(seen.busyNext.length === 1 && within(seen.busyNext[0] - seen.armed[2], AUTO - 100, AUTO + 400), `${size}: the last reveal waited its ${AUTO} ms too`);
    check(result.rows === 3 && result.tracks === '2,2,2' && result.cells === '2,2,2' && result.points === 0 && !result.plus && result.unscored === 'none', `${size}: practice recap rows show no points (${JSON.stringify(result)})`);
    check(result.title === 'Your saved result' && result.controls === 0 && result.own === 'You' && !result.text.includes('guest-') && !result.text.includes('Add'), `${size}: a practice result has no name form and calls the row You`);
    check(result.standing && result.fits, `${size}: the daily board block stays and the result fits`);
    check(layout.rowEdges === layout.cardEdges, `${size}: the You row is exactly as wide as the board card under it (${layout.rowEdges} | ${layout.cardEdges})`);
    check(layout.slots === 0 && layout.rowParts === 'standing-label | standing-score num', `${size}: the practice row has no place and no flag slot (${layout.rowParts})`);
    check(layout.entryClass.includes('name-private') && !layout.entryClass.includes('name-published'), `${size}: a practice entry is marked private, never published (${layout.entryClass})`);
    check(layout.buttonLines === 1 && layout.buttonLabel === 'Play today’s Higher or Lower to join' && layout.buttonHeight >= 44, `${size}: the way to the daily board is one line (${layout.buttonLines}: ${layout.buttonLabel})`);
    await r.page.screenshot({ path: `${out}/practice-result-${size}.png`, fullPage: true });
    await r.close();
  }

  // ------------------------------------------------------------------------------------------------------------------
  // Review C-01. Next and the two calls take turns in one place. A tap that was on its way to Next when the timer
  // dealt the next pair must not become a call on a pair nobody has read.
  for (const [label, options] of pointers) {
    const s = await open(streak, options);
    let at = await s.centre('.qr-call'); await s.tap(at.x, at.y); await s.reveal();
    check(await s.armed(), `${label}: the call is armed`);
    const spot = await s.next.boundingBox();                                                 // where Next is, and where the taps will go
    await s.dealt();
    let seen = await s.seen(); const dealt = seen.playing[0], revealed = seen.armed[0];
    // As soon as the pair is there (about 1.6 s after the reveal), then 1.75 s after it as in the review, then twice more inside the guard.
    const taps = [[0, 0.25], [250, 0.75], [400, 0.25], [GUARD - 110, 0.75]];
    for (const [after, part] of taps) { await s.until(dealt + after); await s.tap(spot.x + spot.width * part, spot.y + spot.height / 2); }
    await s.until(dealt + GUARD + 80); seen = await s.seen();
    const stray = seen.downs.filter(down => down.at > dealt);
    check(stray.length === taps.length && stray.every(down => /^(Higher|Lower)$/.test(down.text) && down.disabled && down.at - dealt < GUARD),
      `${label}: four taps where Next was, ${stray.map(down => `${Math.round(down.at - revealed)} ms`).join(', ')} after the reveal, land on calls that are not live yet (${stray.map(down => down.text).join(' ')})`);
    check(stray[0].at - dealt < 200 && within(stray[1].at - revealed, AUTO + 150, AUTO + 450), `${label}: the first came ${Math.round(stray[0].at - dealt)} ms after the pair, the second ${Math.round(stray[1].at - revealed)} ms after the reveal`);
    check(s.sent('guess') === 1 && s.sent('next') === 1 && await s.phase() === 'question', `${label}: none of them is a call (${JSON.stringify(s.server.log.map(entry => entry.t))})`);
    check(within(seen.live[0] - dealt, GUARD - 50, GUARD + 400), `${label}: the calls answer ${Math.round(seen.live[0] - dealt)} ms after the pair appeared`);
    // The guard ends: 250 ms after it, the same tap in the same place is a call.
    await s.until(Math.max(dealt + GUARD + 250, seen.live[0] + 120)); await s.tap(spot.x + spot.width * 0.25, spot.y + spot.height / 2); await s.reveal();
    check(s.sent('guess') === 2 && s.sent('next') === 1, `${label}: after the guard a tap on a call is a call again`);
    report.push({ lateTaps: label, afterRevealMs: stray.map(down => Math.round(down.at - revealed)), afterDealMs: stray.map(down => Math.round(down.at - dealt)), liveAfterMs: Math.round(seen.live[0] - dealt) });
    await s.close();
  }
  // A press that begins while the dealt calls are inert and ends on a live one: the browser clicks the live call, the board drops it.
  for (const [label, options] of pointers) {
    const s = await open(streak, options);
    const first = await s.centre('.qr-call'); await s.tap(first.x, first.y); await s.reveal();
    const spot = await s.next.boundingBox(), at = { x: spot.x + spot.width * 0.25, y: spot.y + spot.height / 2 };   // the left call of the pair to come
    await s.dealt();
    const dealt = (await s.seen()).playing[0];
    await s.until(dealt + GUARD - 200); await s.press(at.x, at.y); await s.until(dealt + GUARD + 400); await s.release(); await sleep(500);
    const seen = await s.seen(), clicked = seen.clicks.filter(click => click.at > dealt);
    check(clicked.length === 1 && /^(Higher|Lower)$/.test(clicked[0].text) && !clicked[0].disabled && clicked[0].detail === 1, `${label}: a press begun on an inert call and released ${Math.round(clicked[0]?.at - dealt)} ms after the deal clicks a live call (${JSON.stringify(clicked)})`);
    check(s.sent('guess') === 1 && s.sent('next') === 1 && await s.phase() === 'question', `${label}: and commits nothing, because it began before the call was live`);
    const again = await s.centre('.qr-call'); await s.tap(again.x, again.y); await s.reveal();
    check(s.sent('guess') === 2, `${label}: the next whole tap is a call`);
    await s.close();
  }
  // The last round: the timer opens the result, and the tap that was on its way must not press Share or focus the name field.
  for (const [label, options] of pointers) {
    const mouse = !options.hasTouch;
    const r = await open(lost, { ...options, result: dailyRun, init: () => { window.shares = 0; Object.defineProperty(Navigator.prototype, 'share', { configurable: true, writable: true, value: () => { window.shares += 1; return Promise.resolve(); } }); } });
    for (let call = 0; call < 3; call++) { await r.ready(); const at = await r.centre('.qr-call'); await r.tap(at.x, at.y); await r.reveal(); if (call < 2) { const next = await r.centre('.qr-call-controls > .btn'); await r.tap(next.x, next.y); await r.page.locator('.qr-question').waitFor(); } }
    check(await r.armed(), `${label}: the last reveal is armed`);
    await r.page.waitForFunction(() => window.autoAdvance.result.length > 0);
    let seen = await r.seen(); const opened = seen.result[0];
    const share = r.page.getByRole('button', { name: 'Share result', exact: true }), field = r.page.locator('.qr-result .join-name');
    const hit = async locator => { const box = await locator.boundingBox(); await r.tap(box.x + box.width / 2, box.y + box.height / 2); };
    await r.until(opened + 120); await hit(share);
    if (mouse) { await r.until(opened + 300); await hit(field); }
    await r.until(opened + GUARD - 250); await hit(share);
    await r.until(opened + GUARD - 60); seen = await r.seen();
    const stray = seen.downs.filter(down => down.at > opened);
    check(stray.length === (mouse ? 3 : 2) && stray.every(down => down.text === 'Share result' || down.tag === 'INPUT') && stray.every(down => down.at - opened < GUARD - 100),
      `${label}: taps ${stray.map(down => `${Math.round(down.at - opened)} ms`).join(', ')} after the result opened land on ${[...new Set(stray.map(down => down.text || 'the name field'))].join(' and ')}`);
    check(await r.page.evaluate(() => window.shares) === 0 && await share.textContent() === 'Share result', `${label}: none of them shares anything`);
    if (mouse) check(await field.evaluate(node => document.activeElement !== node), `${label}: and the name field is not focused`);
    check(new URL(r.page.url()).pathname === '/games/higher-or-lower/play' && await r.phase() === 'result', `${label}: the result stays where it is`);
    // 250 ms after the guard the same controls answer.
    await r.until(opened + GUARD + 250);
    if (mouse) { await hit(field); check(await field.evaluate(node => document.activeElement === node), `${label}: after the guard the name field takes focus`); }
    await hit(share); await r.page.waitForFunction(() => window.shares === 1);
    check(true, `${label}: after the guard Share result shares`);
    await r.close();
  }
  // The practice result on the two narrow phones: the short label, still one line, the row still on its card.
  for (const viewport of [{ width: 320, height: 568 }, { width: 360, height: 740 }]) {
    const size = `${viewport.width}x${viewport.height}`;
    const r = await open(lost, { viewport });
    for (let call = 0; call < 3; call++) { await r.ready(); await r.call(0); await r.reveal(); await r.next.click(); if (call < 2) await r.page.locator('.qr-question').waitFor(); }
    await r.page.locator('.qr-result .leaderboard-entry').waitFor();
    const layout = await r.page.evaluate(entryLayout);
    check(layout.buttonLines === 1 && layout.buttonLabel === 'Play today’s Higher or Lower' && layout.buttonHeight >= 44, `${size}: the way to the daily board is one line with the short label (${layout.buttonLines}: ${layout.buttonLabel})`);
    check(layout.rowEdges === layout.cardEdges && layout.fits, `${size}: the You row is as wide as the board card and the result fits (${layout.rowEdges} | ${layout.cardEdges})`);
    await r.page.locator('.leaderboard-entry').scrollIntoViewIfNeeded(); await r.page.screenshot({ path: `${out}/practice-result-${size}.png` });
    await r.close();
  }

  // ------------------------------------------------------------------------------------------------------------------
  // Review C-02. The time limit can be held with a tap anywhere but on Next, and switched off for good.
  { // The switch.
    const s = await open(streak);
    const toggle = s.page.getByRole('switch', { name: 'Auto next', exact: true });
    await s.call(0); await s.reveal(); check(await s.armed() && await toggle.isVisible(), 'The switch stays beside Source during the reveal');
    await sleep(300); await toggle.click();
    check(await toggle.getAttribute('aria-checked') === 'false' && !(await s.armed()) && await s.fill() === 'none', 'Switching off during the countdown returns Next to its plain state');
    check(await s.page.evaluate(() => localStorage.getItem('countrivo_hol_auto_next')) === 'false', 'The choice is stored on this device');
    await sleep(AUTO + 400); check(s.sent('next') === 0 && await s.phase() === 'reveal', 'Switched off: that reveal stays');
    await s.next.click(); await s.page.locator('.qr-question').waitFor(); await s.ready();
    await s.call(1); await s.reveal(); check(!(await s.armed()) && await s.fill() === 'none', 'Switched off: a pointer call starts no countdown');
    await sleep(AUTO + 400); check(s.sent('next') === 1 && await s.phase() === 'reveal', 'Switched off: nothing advances by itself');
    await s.next.click(); await s.page.locator('.qr-question').waitFor(); await s.ready();
    // A new visit: the first HTML shows the switch on, the stored choice arrives with hydration.
    await s.page.reload({ waitUntil: 'networkidle' }); await s.watch(); await s.page.locator('.qr-auto[aria-checked="false"]').waitFor();
    await s.call(0); await s.reveal(); check(!(await s.armed()), 'The choice is remembered after a reload');
    await sleep(AUTO + 400); check(s.sent('next') === 2 && await s.phase() === 'reveal', 'and still holds the reveal');
    await toggle.click();
    check(await toggle.getAttribute('aria-checked') === 'true' && !(await s.armed()) && await s.page.evaluate(() => localStorage.getItem('countrivo_hol_auto_next')) === 'true', 'Switching on does not arm a reveal that is already on screen');
    await sleep(AUTO + 400); check(s.sent('next') === 2, 'so nothing is sent');
    await s.next.click(); await s.page.locator('.qr-question').waitFor(); await s.ready();
    await s.call(0); await s.reveal(); check(await s.armed(), 'Switched on again: the next pointer call counts down');
    await s.page.locator('.qr-question').waitFor(); check(s.sent('next') === 4, 'and advances by itself');
    await s.close();
  }
  { // A finger on the pair holds the reveal.
    const s = await open(streak, pointers[0][1]);
    let at = await s.centre('.qr-call'); await s.tap(at.x, at.y); await s.reveal(); check(await s.armed(), 'Hold: the call is armed');
    await sleep(400); at = await s.centre('.qr-country'); await s.tap(at.x, at.y);
    check(!(await s.armed()) && await s.fill() === 'none', 'A tap on the pair during the countdown holds the reveal: Next returns to its plain state');
    await sleep(AUTO + 300); check(s.sent('next') === 0 && await s.phase() === 'reveal' && await s.next.isEnabled(), 'and the reveal stays until the player moves on');
    at = await s.centre('.qr-call-controls > .btn'); await s.tap(at.x, at.y); await s.page.locator('.qr-question').waitFor(); await s.ready();
    const seen = await s.seen();
    check(s.sent('next') === 1 && seen.live[0] - seen.playing[0] < 400, `Next by hand deals calls that answer at once (${Math.round(seen.live[0] - seen.playing[0])} ms): the guard is for the timer only`);
    await s.close();
  }
  { // The same with a mouse on the verdict.
    const s = await open(streak, pointers[1][1]);
    await s.call(0); await s.reveal(); check(await s.armed(), 'Hold with a mouse: the call is armed');
    await sleep(400); await s.page.locator('.qr-verdict-line').click();
    check(!(await s.armed()), 'A click on the verdict during the countdown holds the reveal');
    await sleep(AUTO + 300); check(s.sent('next') === 0 && await s.phase() === 'reveal', 'and nothing is sent');
    await s.close();
  }

  // ------------------------------------------------------------------------------------------------------------------
  // Review C-05. A press that began before the reveal and is still down at the deadline: the board does not change
  // under it, and letting go commits nothing.
  for (const [label, options] of pointers) {
    const s = await open(streak, options); s.server.delay = 600;
    const at = await s.centre('.qr-call'); await s.tap(at.x, at.y); await sleep(150); await s.press(at.x + 40, at.y + 2);
    await s.reveal(); s.server.delay = 150;
    await sleep(AUTO + 600);
    check(s.sent('next') === 0 && await s.phase() === 'reveal', `${label}: a press held since before the reveal blocks the advance`);
    await s.release(); await sleep(600);
    check(s.sent('next') === 0 && s.sent('guess') === 1 && await s.phase() === 'reveal' && !(await s.armed()), `${label}: letting go commits nothing and leaves a plain Next (${JSON.stringify(s.server.log.map(entry => entry.t))})`);
    const next = await s.centre('.qr-call-controls > .btn'); await s.tap(next.x, next.y); await s.page.locator('.qr-question').waitFor();
    check(s.sent('next') === 1, `${label}: Next by hand still advances`);
    await s.close();
  }
  { // A mouse button that goes down on Next during the countdown and stays down: the board waits, and the release is the click on Next.
    const s = await open(streak, pointers[1][1]);
    await s.call(0); await s.reveal(); check(await s.armed(), 'Held on Next: the call is armed');
    const armedAt = (await s.seen()).armed[0], at = await s.centre('.qr-call-controls > .btn');
    await s.until(armedAt + 700); await s.press(at.x, at.y);
    await s.until(armedAt + AUTO + 500);
    check(s.sent('next') === 0 && await s.phase() === 'reveal' && !(await s.armed()), 'A press on Next that is still down at the deadline keeps the reveal under it');
    await s.release(); await s.dealt(); await s.ready();
    const seen = await s.seen();
    check(s.sent('next') === 1 && seen.live[0] - seen.playing[0] < 400, `Its release is one click on Next, and the pair it asked for is live at once (${Math.round(seen.live[0] - seen.playing[0])} ms)`);
    await s.close();
  }

  // ------------------------------------------------------------------------------------------------------------------
  // Review C-06. Help opened during the countdown spends the round, also when it is closed again before the deadline.
  {
    const s = await open(streak);
    await s.call(0); await s.reveal(); check(await s.armed(), 'Help: the call is armed');
    const armedAt = (await s.seen()).armed[0];
    await s.until(armedAt + 450); await s.page.getByRole('button', { name: 'How to play Higher or Lower', exact: true }).click();
    check(!(await s.armed()) && await s.page.locator('.game-help-panel').evaluate(node => node.matches(':popover-open')), 'Opening help during the countdown returns Next to its plain state');
    await s.until(armedAt + AUTO - 250); await s.page.getByRole('button', { name: 'Close help', exact: true }).click();
    const closedAt = await s.page.evaluate(() => performance.now());
    check(closedAt - armedAt < AUTO && await s.page.locator('.game-help-panel').evaluate(node => !node.matches(':popover-open')), `Help is closed again ${Math.round(closedAt - armedAt)} ms into the countdown`);
    await s.until(armedAt + AUTO + 600);
    check(s.sent('next') === 0 && await s.phase() === 'reveal' && await s.next.isEnabled(), 'The reveal the player came back to is still there');
    await s.close();
  }

  // ------------------------------------------------------------------------------------------------------------------
  // Review C-03. Only a real pointer arms. A click that merely claims to be the first of a pointer gesture does not.
  {
    const s = await open(streak);
    await s.page.evaluate(() => document.querySelector('.qr-call').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, button: 0 })));
    await s.reveal();
    check(s.sent('guess') === 1 && !(await s.armed()) && await s.fill() === 'none', 'A scripted click with detail 1 makes the call and starts no countdown');
    await sleep(AUTO + 400); check(s.sent('next') === 0 && await s.phase() === 'reveal', 'and never advances by itself');
    await s.next.click(); await s.page.locator('.qr-question').waitFor(); await s.ready();
    // A real press somewhere else just before it is no evidence either.
    await s.page.locator('.qr-stat').click(); await s.page.evaluate(() => document.querySelector('.qr-call').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, button: 0 })));
    await s.reveal(); check(!(await s.armed()), 'A scripted click after a real press elsewhere starts no countdown');
    await s.close();
  }
  { // The other way round: a click that belongs to no press is never taken for a stray tap, so nothing that activates without a pointer is locked out.
    const s = await open(streak);
    await s.call(0); await s.reveal(); check(await s.armed(), 'Pressless Next: the call before it was a real click and is armed');
    await sleep(800);
    await s.page.evaluate(() => document.querySelector('.qr-call-controls > .btn').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, button: 0 })));
    await s.dealt(); const seen = await s.seen();
    check(s.sent('next') === 1 && seen.playing[0] - seen.armed[0] < AUTO - 200, `A click on Next that comes without a press, ${Math.round(seen.playing[0] - seen.armed[0])} ms after the reveal a real tap opened, moves on`);
    await s.ready(); check(seen.live.length === 0 && (await s.seen()).live[0] - seen.playing[0] < 400, 'and the pair it asked for is live at once');
    await s.close();
  }

  // ------------------------------------------------------------------------------------------------------------------
  // A short screen (an iPhone SE in a browser with its bars showing): the compact board, and an error that is never out of sight.
  // With the switch its line may stay under the fold; without one (reduced motion) the error line is all there is.
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const size = reducedMotion === 'reduce' ? '375x553, reduced motion' : '375x553';
    const s = await open(tall, { viewport: { width: 375, height: 553 }, hasTouch: true, reducedMotion });
    const kept = await s.page.evaluate(() => `question ${getComputedStyle(document.querySelector('.qr-prompt')).minHeight}, name ${getComputedStyle(document.querySelector('.qr-country .t-h3')).minHeight}`);
    const row = () => s.page.evaluate(() => { const box = document.querySelector('.qr-call-controls').getBoundingClientRect(); return `${box.x} ${box.y} ${box.width} ${box.height}`; });
    check(kept === 'question 48px, name 24px', `${size}: a short screen keeps the compact board (${kept})`);
    // One round by hand, so that the pair on the board is the fixture's and a refused call answers with the same view.
    let at = await s.centre('.qr-call'); await s.tap(at.x, at.y); await s.reveal(); at = await s.centre('.qr-call-controls > .btn'); await s.tap(at.x, at.y); await s.page.locator('.qr-question').waitFor(); await s.ready();
    const before = await row();
    // The premise of this case: where the notice stands, an error with its 48 px button would not be on screen whole.
    const natural = await s.page.locator('.quick-remote .session-notice').evaluate(node => ({ top: node.getBoundingClientRect().top, inner: innerHeight }));
    check(natural.top + 48 > natural.inner, `${size}: the place of the notice reaches below the fold here (from ${natural.top} of ${natural.inner})`);
    s.server.refuseGuess = 1; at = await s.centre('.qr-call'); await s.tap(at.x, at.y);
    await s.page.locator('.quick-remote .session-notice [role="alert"]').waitFor();
    const error = await s.page.evaluate(() => { const box = document.querySelector('.quick-remote .session-notice').getBoundingClientRect(), retry = document.querySelector('.session-error .btn').getBoundingClientRect(), toggle = document.querySelector('.qr-auto');
      return { top: box.top, bottom: box.bottom, retry: retry.bottom, toggle: getComputedStyle(toggle).display === 'none' ? null : toggle.getBoundingClientRect().top, inner: innerHeight, scrollY }; });
    check(error.top >= 0 && error.bottom <= error.inner + 0.5 && error.retry <= error.inner + 0.5 && error.scrollY === 0, `${size}: the error and Try again are on screen without a scroll (${JSON.stringify(error)})`);
    check(Math.abs(error.bottom - error.inner) <= 0.5 && (reducedMotion === 'reduce' ? error.toggle === null : error.toggle >= error.inner - 0.5),
      `${size}: it holds on to the bottom edge${reducedMotion === 'reduce' ? ', and there is no switch line to hide' : ', and only the line of the switch under it stays out of sight'}`);
    check(await row() === before, `${size}: and the calls did not move`);
    await s.page.screenshot({ path: `${out}/short-screen-error${reducedMotion === 'reduce' ? '-reduced' : ''}.png` });
    await s.page.getByRole('button', { name: 'Try again', exact: true }).click(); await s.reveal();
    check(s.sent('guess') === 3 && s.server.log.filter(entry => entry.t === 'guess' && entry.outcome === 'committed').length === 2 && s.server.log.filter(entry => entry.outcome === 'refused').length === 1, `${size}: Try again makes the call once (${JSON.stringify(s.server.log)})`);
    await s.close();
  }

  // ------------------------------------------------------------------------------------------------------------------
  // The notice under the buttons. A slow answer names itself in the row of the switch, where every screen shows it
  // whole; an error takes a line of its own right under the buttons; and no button moves for either.
  for (const [label, options] of [...pointers, ['touch 390x844', { viewport: { width: 390, height: 844 }, hasTouch: true }]]) {
    const s = await open(streak, options);
    const hit = async selector => { const at = await s.centre(selector); await s.tap(at.x, at.y); };
    const place = () => s.page.evaluate(() => { const round = value => Math.round(value * 10) / 10;
      const r = selector => { const node = document.querySelector(selector); if (!node) return null; const box = node.getBoundingClientRect(); return { left: round(box.left), right: round(box.right), top: round(box.top), bottom: round(box.bottom) }; };
      const status = document.querySelector('.quick-remote .session-status'), range = document.createRange(); range.selectNodeContents(status);
      return { controls: r('.qr-call-controls'), under: r('.qr-under'), status: r('.quick-remote .session-status'), text: status.textContent, statusLines: new Set([...range.getClientRects()].filter(box => box.width > 0).map(box => Math.round(box.top))).size,
        toggle: r('.qr-auto'), notice: r('.quick-remote .session-notice'), retry: r('.session-error .btn'), source: r('.qr-info summary'), inner: innerHeight, scrollY }; });
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const named = () => s.page.waitForFunction(() => document.querySelector('.quick-remote .session-status').textContent !== '');
    const refusal = () => s.page.locator('.quick-remote .session-notice [role="alert"]').waitFor();
    // One round by hand, so that the pair on the board is the fixture's and a refused call answers with the same view.
    await hit('.qr-call'); await s.reveal(); await hit('.qr-call-controls > .btn'); await s.page.locator('.qr-question').waitFor(); await s.ready();
    const idle = await place();
    s.server.delay = 1200; await hit('.qr-call'); await named();
    const slow = await place();
    check(slow.text === 'Confirming your choice…' && slow.statusLines === 1 && slow.status.top >= slow.under.top && slow.status.bottom <= slow.under.bottom && slow.status.bottom <= slow.inner && slow.status.left === slow.under.left && slow.status.right <= slow.toggle.left,
      `${label}: a slow call names itself on one line in the row under the buttons, left of the switch and on screen (${JSON.stringify(slow.status)} of ${slow.inner})`);
    check(same(slow.controls, idle.controls) && same(slow.toggle, idle.toggle) && same(slow.under, idle.under), `${label}: and it moves neither the calls nor the switch`);
    await s.reveal();
    // A slow Next by hand: the next pair is there at once, and the line names the wait where Source just stood.
    check((await place()).source !== null, `${label}: Source stands in that row while the reveal rests`);
    await hit('.qr-call-controls > .btn'); await named();
    const opening = await place();
    check(opening.text === 'Opening the next round…' && opening.statusLines === 1 && opening.status.bottom <= opening.inner && opening.status.right <= opening.toggle.left && opening.source === null && same(opening.toggle, idle.toggle) && same(opening.controls, idle.controls),
      `${label}: a slow Next names itself in the same place (${JSON.stringify(opening.status)})`);
    await s.ready(); s.server.delay = 150;
    // A refused call: the error takes the first line of that block, as wide as the buttons, and the switch moves under it.
    s.server.refuseGuess = 1; await hit('.qr-call'); await refusal();
    const failed = await place();
    check(failed.notice.top === failed.under.top && same({ top: failed.under.top, left: failed.under.left, right: failed.under.right }, { top: idle.under.top, left: idle.under.left, right: idle.under.right })
      && failed.notice.left === failed.controls.left && failed.notice.right === failed.controls.right && failed.notice.bottom <= failed.inner && failed.retry.bottom <= failed.inner && failed.scrollY === 0,
      `${label}: an error stands on a line of its own right under the buttons and as wide as they are, on screen without a scroll (${JSON.stringify(failed.notice)} under ${JSON.stringify(failed.controls)})`);
    check(same(failed.controls, idle.controls) && failed.toggle.top >= failed.notice.bottom - 0.5 && failed.toggle.right === idle.toggle.right && (failed.toggle.top + failed.toggle.bottom) / 2 < failed.inner,
      `${label}: the calls did not move for it, and the switch stands under it, its middle still on screen (${JSON.stringify(failed.toggle)} of ${failed.inner})`);
    await s.page.screenshot({ path: `${out}/error-line-${label.replace(/\s/g, '-')}.png` });
    await hit('.session-error .btn'); await s.reveal();
    const rest = await place();
    check(rest.retry === null && same(rest.toggle, idle.toggle) && same(rest.under, idle.under) && rest.source !== null && rest.source.left === rest.under.left && rest.source.top === rest.under.top && !(await s.armed()),
      `${label}: the retry puts the row back, Source and the switch in it, and starts no countdown`);
    // A refused Next on that reveal: the same line under Next, Source and the switch under it.
    s.server.refuseNext = 1; await hit('.qr-call-controls > .btn'); await refusal();
    const refused = await place();
    check(refused.notice.top === refused.under.top && refused.under.top === rest.under.top && same(refused.controls, rest.controls) && refused.notice.bottom <= refused.inner && refused.retry.bottom <= refused.inner
      && refused.source !== null && refused.source.top >= refused.notice.bottom - 0.5 && refused.toggle.top >= refused.notice.bottom - 0.5,
      `${label}: a refused Next shows the same line under Next, Source and the switch under it (${JSON.stringify(refused.notice)})`);
    const order = await s.page.evaluate(() => [...document.querySelectorAll('.qr-under button, .qr-under summary')].map(node => node.textContent.trim()).join(' | '));
    check(order === 'Try again | Source | Auto next', `${label}: the keyboard reaches them in the order they are seen (${order})`);
    await hit('.session-error .btn'); await s.page.locator('.qr-question').waitFor(); await s.ready();
    const after = await place();
    check(after.retry === null && same(after.toggle, idle.toggle) && same(after.under, idle.under), `${label}: and the row is back where it was once that retry went through`);
    check(s.server.log.filter(entry => entry.outcome === 'refused').length === 2 && s.server.log.every(entry => entry.outcome === 'committed' || entry.outcome === 'refused') && s.sent('guess') === 4 && s.sent('next') === 4,
      `${label}: two refusals, each retried once (${s.server.log.map(entry => `${entry.t}:${entry.outcome}`).join(' ')})`);
    await s.close();
  }

  { // Keyboard keeps explicit Next.
    const s = await open(streak);
    await s.page.locator('.qr-call').first().focus(); await s.page.keyboard.press('Enter'); await s.reveal();
    check(!(await s.armed()) && await s.fill() === 'none', 'A keyboard call does not start the countdown');
    check(await s.page.evaluate(() => document.activeElement?.closest('.qr-call-controls')?.textContent === 'Next'), 'A keyboard call still moves focus to Next');
    await sleep(AUTO + 400); check(s.sent('next') === 0, 'A keyboard call never advances by itself');
    await s.page.keyboard.press('Enter'); await s.page.locator('.qr-question').waitFor(); await s.ready();
    check(s.sent('next') === 1 && await s.page.evaluate(() => document.activeElement?.classList.contains('qr-call')), 'Keyboard Next advances once and focus lands on a call');
    await s.call(0); await s.reveal(); check(await s.armed(), 'A later pointer call is armed again');
    await sleep(300); await s.page.keyboard.press('Tab');
    check(!(await s.armed()), 'A key press during the countdown returns Next to its plain state');
    await sleep(AUTO + 400); check(s.sent('next') === 1, 'and nothing is sent');
    await s.close();
  }
  { // Reduced motion keeps explicit Next.
    const s = await open(streak, { reducedMotion: 'reduce' });
    await s.call(0); await s.reveal();
    check(!(await s.armed()) && await s.fill() === 'none', 'Reduced motion: no countdown and no fill');
    check(await s.page.locator('.qr-auto').evaluate(node => getComputedStyle(node).display === 'none'), 'Reduced motion: no switch either, there is nothing to switch');
    await sleep(AUTO + 400); check(s.sent('next') === 0, 'Reduced motion: nothing advances by itself');
    await s.next.click(); await s.page.locator('.qr-question').waitFor(); check(s.sent('next') === 1, 'Reduced motion: Next works as before');
    await s.close();
  }
  { // Forced colours would hide the fill, so there is no countdown either.
    const s = await open(streak, { forcedColors: 'active' });
    await s.call(0); await s.reveal();
    check(!(await s.armed()), 'Forced colours: no countdown');
    check(await s.page.locator('.qr-auto').evaluate(node => getComputedStyle(node).display === 'none'), 'Forced colours: no switch either');
    await sleep(AUTO + 400); check(s.sent('next') === 0, 'Forced colours: nothing advances by itself');
    await s.close();
  }
  { // Tapping Next during the countdown.
    const s = await open(streak);
    await s.call(0); await s.reveal(); await sleep(300); await s.next.click(); await s.page.locator('.qr-question').waitFor(); await s.ready();
    const seen = await s.seen();
    check(seen.playing[0] - seen.armed[0] < AUTO - 300, `Tapping Next advances at once (${Math.round(seen.playing[0] - seen.armed[0])} ms)`);
    await sleep(AUTO + 400); check(s.sent('next') === 1 && s.sent('guess') === 1, 'The timer adds no second next after a tap');
    await s.close();
  }
  { // A refused automatic next is never retried by the timer.
    const s = await open(streak); s.server.refuseNext = 1;
    await s.call(0); await s.reveal(); await s.page.locator('.quick-remote .session-notice [role="alert"]').waitFor();
    check(await s.page.locator('.qr-verdict-line').count() === 1 && !(await s.armed()) && await s.next.isEnabled(), 'A refused next restores the reveal with a plain, enabled Next');
    await s.page.screenshot({ path: `${out}/refused-next.png` });
    await sleep(AUTO + 400); check(s.sent('next') === 1, 'The timer does not retry');
    await s.page.getByRole('button', { name: 'Try again', exact: true }).click(); await s.page.locator('.qr-question').waitFor(); await s.ready();
    check(s.sent('next') === 2 && s.server.log.filter(entry => entry.outcome === 'committed' && entry.t === 'next').length === 1, 'Try again advances exactly once');
    await s.close();
  }
  { // The status line waits 400 ms.
    const s = await open(streak, { delay: 1000 });
    const idle = (await s.page.locator('.quick-remote .session-notice').boundingBox()).height;
    await s.call(0); await sleep(250);
    check(await s.page.locator('.quick-remote .session-status').textContent() === '', 'A slow answer shows no status text in its first 250 ms');
    await s.page.waitForFunction(() => document.querySelector('.quick-remote .session-status').textContent !== '');
    check(await s.page.locator('.quick-remote .session-status').textContent() === 'Confirming your choice…' && (await s.page.locator('.quick-remote .session-notice').boundingBox()).height === idle, 'The status line then names the wait inside its reserved row');
    // Review C-04. It fades in, slowly at first: an answer that arrives a moment after the 400 ms takes it away before it was really visible.
    const fade = await s.page.locator('.quick-remote .session-status').evaluate(node => { const animation = node.getAnimations().find(item => item.animationName === 'session-status-in'); if (!animation) return null;
      const timing = animation.effect.getTiming(), properties = [...new Set(animation.effect.getKeyframes().flatMap(frame => Object.keys(frame).filter(key => !['offset', 'computedOffset', 'easing', 'composite'].includes(key))))];
      animation.pause(); const at = ms => { animation.currentTime = ms; return Number(getComputedStyle(node).opacity); };
      const opacity = [0, 35, 60, 110, timing.duration].map(at); animation.finish();
      return { duration: timing.duration, easing: getComputedStyle(node).animationTimingFunction, fill: timing.fill, properties, opacity, settled: Number(getComputedStyle(node).opacity) }; });
    check(fade && fade.duration >= 200 && fade.duration <= 300 && fade.easing === 'ease-in' && fade.fill === 'both' && fade.properties.join() === 'opacity', `The status line fades in, opacity only (${JSON.stringify(fade)})`);
    check(fade.opacity[0] === 0 && fade.opacity[1] < 0.05 && fade.opacity[2] < 0.12 && fade.opacity[3] < 0.3 && fade.opacity[4] === 1 && fade.settled === 1, `A label that lived 35, 60 or 110 ms reached ${fade.opacity.slice(1, 4).map(value => `${Math.round(value * 100)}%`).join(', ')} opacity`);
    await s.page.screenshot({ path: `${out}/slow-status.png` });
    await s.reveal(); const seen = await s.seen();
    check(seen.status.length === 2 && within(seen.status[0].at - seen.pressed[0], 350, 650) && seen.status[1].text === '', `The line appears ${Math.round(seen.status[0].at - seen.pressed[0])} ms after the tap and clears with the answer`);
    await s.close();
  }
  { // Reduced motion: the status line simply appears.
    const s = await open(streak, { reducedMotion: 'reduce', delay: 800 });
    await s.call(0); await s.page.waitForFunction(() => document.querySelector('.quick-remote .session-status').textContent !== '');
    check(await s.page.locator('.quick-remote .session-status').evaluate(node => getComputedStyle(node).animationName === 'none' && getComputedStyle(node).opacity === '1'), 'Reduced motion: the status line does not fade');
    await s.reveal(); await s.close();
  }
  { // A finger.
    const s = await open(streak, { hasTouch: true });
    const box = await s.page.locator('.qr-call').first().boundingBox(); await s.page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await s.reveal(); check(await s.armed(), 'A touch tap starts the countdown');
    await s.page.locator('.qr-question').waitFor(); await s.ready(); check(s.sent('next') === 1, 'A touch round sends one next');
    await s.close();
  }
  { // Ten daily-shaped rounds on the practice route: the last one reads Result and moves into the result the same way.
    const s = await open(daily); let labels = '', moved = null; const rows = [];
    const rowTop = () => s.page.evaluate(() => Math.round(document.querySelector('.qr-call-controls').getBoundingClientRect().top * 10) / 10);
    for (let call = 0; call < 10; call++) { await s.ready(); rows.push(await rowTop()); await s.call(call % 2); await s.reveal(); rows.push(await rowTop()); check(await s.armed(), `Round ${call + 1} is armed`); labels += (await s.next.textContent())[0]; if (call === 9) { moved = await s.seen(); await sleep(AUTO / 2); await s.page.screenshot({ path: `${out}/last-round.png` }); } if (call < 9) await s.page.locator('.qr-question').waitFor(); }
    await s.page.locator('.qr-result').waitFor();
    check(labels === 'NNNNNNNNNR', `Nine Next, then Result (${labels})`);
    // Review C-07. Nine automatic advances: within every round Next stands where the calls stood, and what moved by itself over the whole game stays far below the 0.288 the review measured.
    check(rows.every((top, index) => index < 2 || index % 2 === 0 || top === rows[index - 1]), `From the second round on, where question and reveal are both the fixture's, the reveal leaves the buttons where they were (${rows.join(' ')})`);
    check(moved.shift < 0.01, `Nine automatic advances shifted the layout by ${moved.shift.toFixed(4)} in ${moved.shifts} steps`);
    report.push({ tenRounds: { controlRowTop: rows, unexplainedShift: Number(moved.shift.toFixed(4)), shifts: moved.shifts } });
    check(s.sent('guess') === 10 && s.sent('next') === 10 && s.server.log.every(entry => entry.outcome === 'committed'), 'Ten taps, ten automatic next requests, each committed once');
    check(await s.page.locator('.qr-history-row .t-score').count() === 10 && !(await s.page.locator('.qr-history').getAttribute('data-points')), 'Daily recap rows keep their points');
    await s.close();
  }
  // C-07, between two rounds. What follows opens the board with made sessions (see `counting`) and compares where the
  // buttons stand at the first reveal, at the question the timer deals after it and at the reveal of that question.
  const rounds = async (views, viewport, touch) => {
    const s = await open(views, { viewport, hasTouch: touch });
    const measure = () => s.page.evaluate(() => { const round = value => Math.round(value * 10) / 10, lines = node => Math.round(node.getBoundingClientRect().height / parseFloat(getComputedStyle(node).lineHeight));
      const name = document.querySelectorAll('.qr-country .t-h3')[1], prompt = document.querySelector('.qr-prompt'), shown = prompt.querySelector('p:not(.qr-prompt-room)') ?? prompt.querySelector('p');
      const values = [...document.querySelectorAll('.qr-value')];   // their layout height below: a revealed value is still scaling in
      return { row: round(document.querySelector('.qr-call-controls').getBoundingClientRect().top), nameLines: lines(name), nameFont: parseFloat(getComputedStyle(name).fontSize), nameStep: name.getAttribute('data-long'),
        promptLines: lines(shown), promptKept: parseFloat(getComputedStyle(prompt).minHeight), promptTall: round(prompt.getBoundingClientRect().height),
        values: values.map(node => `${node.getAttribute('data-lines') ?? 1}:${node.offsetHeight}`).join(' '), overflow: document.documentElement.scrollWidth - innerWidth }; });
    const act = async () => { const at = await s.centre('.qr-call'); if (touch) await s.tap(at.x, at.y); else await s.call(0); };
    await act(); await s.reveal(); const first = await measure();
    await s.dealt(); await s.ready(); const asked = await measure(); const shift = (await s.seen()).shift;   // the timer dealt the second pair
    await act(); await s.reveal(); const revealed = await measure();
    return { s, first, asked, revealed, shift };
  };
  for (const [width, height] of [[375, 667], [390, 844]]) { // A small count without a word between counts with one.
    const { s, first, asked, revealed, shift } = await rounds(small, { width, height }, true), size = `${width}x${height}`;
    check(first.values === asked.values && asked.values === revealed.values && /^2:(\d+) 2:\1$/.test(asked.values), `${size}: a game that counts keeps two value lines in both cards, for a figure without a word and for the hidden value (${first.values} | ${asked.values} | ${revealed.values})`);
    check(asked.row === first.row && shift < 0.001, `${size}: the pair with the small count is dealt without moving the buttons (${first.row} ${asked.row}, shift ${shift.toFixed(4)})`);
    check(revealed.row === asked.row, `${size}: its reveal, a value with a word beside the small count, leaves Next where the calls stood (${asked.row} ${revealed.row})`);
    report.push({ smallCount: { size, pair: `${small[2].left.name} ${smallCount} / ${small[3].right.name} ${small[3].right.value}`, row: [first.row, asked.row, revealed.row], values: asked.values } });
    await s.close();
  }
  // The names of the pool that are longer than 22 letters, each in the card and in the question of the second pair.
  // Phones: two name lines at most, set a step smaller where the width asks for it, and the buttons do not move at
  // all. 768 px keeps the second question line. What is left: the one question that needs a line more than its slot.
  // Each size with the room its question keeps: three lines on a phone up to 479 px wide, two on a tablet, one from 1024 px.
  const longest = longNames[0], still = [[375, 667, true, 72], [390, 844, true, 72], [413, 900, true, 72], [440, 956, true, 72], [479, 900, true, 72], [768, 1024, false, 48]], left = [[360, 800, true, 72], [1280, 900, false, 26]];
  for (const name of longNames) for (const [width, height, touch, kept] of name === longest ? [...still, ...left] : [[360, 800, true, 72], [375, 667, true, 72]]) {
    const { s, first, asked, revealed, shift } = await rounds(renamed(name), { width, height }, touch), size = `${width}x${height}`, phone = width < 768;
    check(await s.page.locator('.qr-country .t-h3').nth(1).textContent() === name && asked.overflow <= 0, `${size}: the card names ${name}, nothing wider than the page`);
    check(asked.promptKept === kept && first.promptKept === kept, `${size}: the question keeps ${kept} px (${asked.promptKept})`);
    if (phone) check(asked.nameLines === 2 && revealed.nameLines === 2 && asked.nameFont >= 13, `${size}: ${name} stands on two lines at ${asked.nameFont} px (${asked.nameLines} lines, step ${asked.nameStep})`);
    if (still.some(([w, h]) => w === width && h === height) || name !== longest && width >= 375)
      check(asked.row === first.row && revealed.row === asked.row && shift < 0.001, `${size}: ${name} moves the buttons by nothing, neither between two rounds nor within its own (${first.row} ${asked.row} ${revealed.row}; question ${asked.promptLines} lines in ${asked.promptKept} px, shift ${shift.toFixed(4)})`);
    else check(Math.abs(asked.row - first.row) <= 26 && revealed.row === asked.row, `${size}: ${name} moves the buttons by ${Math.abs(asked.row - first.row)} px between two rounds, one line at most, and by nothing within its round (question ${asked.promptLines} lines in ${asked.promptKept} px)`);
    report.push({ longName: { size, name, nameLines: asked.nameLines, nameFont: asked.nameFont, questionLines: asked.promptLines, questionKept: asked.promptKept, row: [first.row, asked.row, revealed.row] } });
    // Every other name of the pool at its own size: none needs a third line in this card.
    if (phone && name === longest) {
      const tallest = await s.page.evaluate(names => { const node = document.querySelectorAll('.qr-country .t-h3')[1]; node.removeAttribute('data-long'); const line = parseFloat(getComputedStyle(node).lineHeight);
        return names.map(text => { node.textContent = text; return [text, Math.round(node.getBoundingClientRect().height / line)]; }).filter(([, lines]) => lines > 2).map(([text]) => text); }, usualNames);
      check(tallest.length === 0, `${size}: every name of the pool up to 22 letters fits two lines at its own size (${usualNames.length} names${tallest.length ? `; not ${tallest.join(', ')}` : ''})`);
    }
    await s.close();
  }
  writeFileSync(`${out}/report.json`, JSON.stringify({ checks, fixture: 'Practice route only; every POST answered locally or aborted. No runs, names or usage events written.', report }, null, 2) + '\n');
  console.log(`Auto-advance: ${checks} checks passed; practice route only, all POSTs intercepted, no writes.`);
} finally { await browser.close(); }
