// Higher or Lower in the play frame: one tap per round. A pointer call tells its verdict and then moves on by
// itself after AUTO_ADVANCE_MS; a keyboard call and reduced motion keep the explicit Next; opening Source or
// switching "Auto next" off cancels; each reveal sends exactly one "next".
//
// Kept from the review of 21 December 2026: a tap that was on its way to Next never lands on the calls or on
// the result the timer put in its place (SWAP_GUARD_MS); the automatic advance can be switched off for good; a
// click without a real pointer never arms; the control row stands still between question, reveal and the next
// pair, also under the longest names of the pool; the status line waits before it names a slow answer.
// Changed with the frame (lane decision): a tap anywhere on the stage now goes on at once instead of holding
// the reveal; only Source, the switch and help hold it. The countdown starts with the verdict, not the call.
//
// Local UI only. The practice route is the only page opened (its GET writes nothing), and every POST is
// answered here with a synthetic acknowledgement or aborted, so no move, name or usage batch reaches the database.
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
const { HOL_STATS } = require('../src/lib/game-logic/higher-or-lower/stats.ts');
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

// The countdown is written twice, once for the timer and once for the fill. They must agree.
const machine = readFileSync(new URL('../src/games/higher-or-lower/auto-advance.ts', import.meta.url), 'utf8');
const AUTO = Number(/(?:export )?const AUTO_ADVANCE_MS = (\d+);/.exec(machine)?.[1]);
// How long the calls of a pair the timer dealt stay inert. The review asked for 600 to 800 ms.
const GUARD = Number(/(?:export )?const SWAP_GUARD_MS = (\d+);/.exec(readFileSync(new URL('../src/features/play/press-guard.ts', import.meta.url), 'utf8'))?.[1]);
const css = readFileSync(new URL('../src/games/higher-or-lower/higher-or-lower.css', import.meta.url), 'utf8');
const timing = readFileSync(new URL('../src/games/higher-or-lower/timing.ts', import.meta.url), 'utf8');
const ms = name => Number(new RegExp(`(?:export )?const ${name} = (\\d+);`).exec(timing)?.[1]);
const TICK = ms('TICK_MS'), BREATH = ms('BREATH_MS'), TOLD = BREATH + TICK;
check(AUTO === 1500, `AUTO_ADVANCE_MS is 1500 (${AUTO})`);
check(GUARD >= 600 && GUARD <= 800, `SWAP_GUARD_MS is between 600 and 800 (${GUARD})`);
check(TICK === 600 && /(?:export )?const TOLD_MS = BREATH_MS \+ TICK_MS;/.test(timing), `The number ticks for 600 ms and the verdict follows it (${TICK})`);
check(Number(/--hl-auto-advance:\s*(\d+)ms/.exec(css)?.[1]) === AUTO, 'The fill in higher-or-lower.css runs for AUTO_ADVANCE_MS');
// The one rule that starts the fill stands inside the block for welcome motion (keyframes stand beside their rules there).
const motionAt = css.indexOf('@media (prefers-reduced-motion: no-preference)'), fillAt = css.indexOf('animation: hl-auto-fill'), afterAt = css.indexOf('@media', fillAt);
check(motionAt > 0 && fillAt > motionAt && css.indexOf('animation: hl-auto-fill', fillAt + 1) === -1 && !css.slice(motionAt + 10, fillAt).includes('@media') && afterAt > fillAt
  && /\.hl-controls > \.btn\[data-auto="armed"\]::before \{[^}]*animation: hl-auto-fill var\(--hl-auto-advance\) linear forwards;/.test(css), 'The fill exists only where motion is welcome');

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
/** The first session, from seed 73 on, that shows only countries of at most 22 letters: what a long name does is measured on its own. */
function plain(mode, rightCall, calls) {
  for (let seed = 73; seed < 473; seed++) {
    const views = session(mode, rightCall, calls, seed);
    if (views.every(view => [view.left, view.right].every(country => !country || country.name.length <= 22))) return views;
  }
  throw new Error('No session without a long country among 400 seeds');
}
const streak = plain('practice', () => true, 8);            // never ends within this check
const lost = plain('practice', call => call < 2, 6);        // right, right, wrong: the result
const daily = plain('daily', call => call !== 4, 10);       // ten calls, then the result
check(lost.at(-1).phase === 'finished' && daily.at(-1).phase === 'finished' && daily.length === 21, 'Fixtures end where the check expects');
check(streak.every(view => typeof view.left.value === 'number' && (view.right.value === null) === (view.phase === 'playing')), 'Fixtures: a view carries numbers, and the asked value only once it is revealed');
// The longest names of the pool, from the engine's own tables: the board must hold them without moving its buttons.
const poolNames = [...new Set(HOL_STATS.flatMap(stat => statTable(stat).cards.map(card => card.name)))].sort((a, b) => b.length - a.length);
const longNames = poolNames.filter(name => name.length > 22);
check(poolNames.length >= 190 && longNames.length >= 1 && longNames.length <= 4, `Fixtures: ${poolNames.length} country names, ${longNames.length} of them longer than 22 letters`);
/** `streak` with the country its second pair asks about under another name. */
const renamed = name => { const from = streak[2].right.iso3; return JSON.parse(JSON.stringify(streak), (_key, item) => (item && typeof item === 'object' && item.iso3 === from ? { ...item, name } : item)); };
const run = { id: 991235, displayName: 'guest-a12bc345', gameSlug: 'higher-or-lower', mode: 'practice', dailyDate: null, scoreRaw: 2, scoreMax: 13, scoreSortValue: 2, scoreNormalized: 0.15,
  scoreDisplay: '2 in a row', rankDaily: null, percentile: null, isPersonalBest: false, resultJson: { qaFixture: true }, completedAt: new Date().toISOString(), dailyNameCount: 0,
  leaderboard: { available: true, entries: [], playerCount: 0, gameSlug: 'higher-or-lower', dateKey: day } };
const dailyRun = { ...run, id: 991236, mode: 'daily', dailyDate: day, rankDaily: null, rankPreview: { rank: 1, playerCount: 1 } };

// Without JavaScript the recap of practice Higher or Lower names no points; the daily one keeps them on every row.
for (const [mode, views, points] of [['practice', lost, false], ['daily', daily, true]]) {
  const html = renderToStaticMarkup(React.createElement(NoScriptGame, { slug: 'higher-or-lower', locale: 'en', token: 'auto-advance-fixture', revision: 0, quick: views.at(-1), run: { ...run, mode } }));
  const rows = html.split('hl-review-row').length - 1, scored = html.split('hl-review-points').length - 1;
  check(html.includes('How it went') && rows === views.at(-1).calls.length && scored === (points ? rows : 0), `No-script recap, ${mode}: ${rows} rows, ${points ? 'every row keeps its points' : 'no row names points'}`);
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
    await page.waitForFunction(() => { const node = document.querySelector('.hl-call'); return node && Object.keys(node).some(key => key.startsWith('__reactProps')); });
    await page.evaluate(() => {
      const seen = window.autoAdvance = { armed: [], pressed: [], playing: [], busyNext: [], status: [], live: [], result: [], downs: [], clicks: [], shift: 0, shifts: 0 };
      let armed = false, pressed = false, playing = true, busyNext = false, status = '', live = true, result = false;
      new MutationObserver(() => {
        const now = performance.now(), q = selector => document.querySelector(selector);
        const a = !!q('.hl-controls > .btn[data-auto="armed"]'); if (a !== armed) { armed = a; if (a) seen.armed.push(now); }
        const p = !!q('.hl-call[aria-pressed="true"]'); if (p !== pressed) { pressed = p; if (p) seen.pressed.push(now); }
        const g = !!q('.hl-question'); if (g !== playing) { playing = g; if (g) seen.playing.push(now); }
        const b = !!q('.hl-controls > .btn[aria-busy="true"]'); if (b !== busyNext) { busyNext = b; if (b) seen.busyNext.push(now); }
        const s = q('.play .session-status')?.textContent ?? ''; if (s !== status) { status = s; seen.status.push({ at: now, text: s }); }
        // Both calls answer: the first moment a tap on them is a call.
        const calls = [...document.querySelectorAll('.hl-call')], l = calls.length === 2 && calls.every(button => !button.disabled); if (l !== live) { live = l; if (l) seen.live.push(now); }
        const r = !!q('.result-hero'); if (r !== result) { result = r; if (r) seen.result.push(now); }
      }).observe(document.querySelector('.play'), { subtree: true, childList: true, attributes: true, characterData: true });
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
  const next = page.locator('.hl-controls > .btn');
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
    phase: () => page.evaluate(() => document.querySelector('.result-hero') ? 'result' : document.querySelector('.hl-verdict') ? 'reveal' : document.querySelector('.hl-question') ? 'question' : 'other'),
    call: index => page.locator('.hl-call').nth(index).click(),                       // a real mouse click: detail 1
    ready: () => page.waitForFunction(() => document.querySelectorAll('.hl-call').length === 2 && [...document.querySelectorAll('.hl-call')].every(button => !button.disabled)),
    reveal: () => page.locator('.hl-verdict').waitFor(),
    armed: async () => await page.locator('.hl-controls > .btn[data-auto="armed"]').count() === 1,
    sent: type => server.log.filter(entry => entry.t === type).length,
    seen: () => page.evaluate(() => window.autoAdvance),
    fill: () => next.evaluate(button => getComputedStyle(button, '::before').content),
    close: async () => { check(server.errors.length === 0, `No client errors: ${server.errors.join('; ')}`); await context.close(); },
  };
}
const within = (value, low, high) => value >= low && value <= high;

const box = selector => { const node = document.querySelector(selector).getBoundingClientRect(); return [node.x, node.y, node.width, node.height].map(value => Math.round(value * 10) / 10).join(' '); };
/** After a reveal the frame takes a press as "go on" only 350 ms after the verdict (src/features/play/use-telling.ts). */
const ARM = 400;
const pointers = [['touch 375x667', { viewport: { width: 375, height: 667 }, hasTouch: true }], ['mouse 1280x900', { viewport: { width: 1280, height: 900 } }]];

try {
  for (const viewport of [{ width: 375, height: 667 }, { width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    const size = `${viewport.width}x${viewport.height}`;
    const s = await open(streak, { viewport });
    const row = await s.page.evaluate(box, '.hl-controls'), foot = await s.page.evaluate(box, '.hl-foot');
    await s.call(0);
    check(await s.page.evaluate(() => [...document.querySelectorAll('.hl-call')].filter(button => button.getAttribute('aria-pressed') === 'true').length === 1 && [...document.querySelectorAll('.hl-call')].every(button => button.disabled)
      && document.querySelector('.play .session-status').textContent === '' && document.querySelector('.play .session-notice').dataset.state === 'pending'),
      `${size}: the call is pressed, both calls are closed, and a fast answer names no wait`);
    await s.reveal();
    check(await s.armed(), `${size}: a mouse call arms Next once the verdict is out`);
    const fill = await s.next.evaluate(button => { const animation = button.getAnimations({ subtree: true }).find(item => item.animationName === 'hl-auto-fill'); const timing = animation?.effect.getComputedTiming();
      return { name: animation?.animationName, duration: timing?.duration, timing: timing?.easing, mode: timing?.fill, position: getComputedStyle(button, '::before').position }; });
    check(fill.name === 'hl-auto-fill' && fill.duration === AUTO && fill.timing === 'linear' && fill.mode === 'forwards' && fill.position === 'absolute', `${size}: the fill runs ${AUTO} ms, linear (${JSON.stringify(fill)})`);
    check(await s.page.evaluate(box, '.hl-controls') === row && await s.page.evaluate(box, '.hl-foot') === foot, `${size}: the control row and the line above it stand still between question and reveal`);
    check(await s.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('.play-dock').getBoundingClientRect().bottom <= innerHeight + 0.5 && scrollY === 0), `${size}: the running game fits the window, nothing scrolls`);
    await s.page.screenshot({ path: `${out}/armed-${size}.png` });
    await s.page.locator('.hl-question').waitFor();
    check(await s.page.evaluate(() => { const calls = [...document.querySelectorAll('.hl-call')]; return calls.length === 2 && calls.every(button => button.disabled && button.getAttribute('aria-pressed') === 'false'); }), `${size}: the calls of the pair the timer dealt are closed at first`);
    await s.ready();
    const seen = await s.seen();
    check(s.sent('next') === 1, `${size}: the reveal sent exactly one next`);
    check(within(seen.playing.at(-1) - seen.armed[0], AUTO - 120, AUTO + 900), `${size}: the next pair came ${Math.round(seen.playing.at(-1) - seen.armed[0])} ms after the verdict`);
    check(seen.live.at(-1) - seen.playing.at(-1) >= GUARD - 80, `${size}: its calls answered ${Math.round(seen.live.at(-1) - seen.playing.at(-1))} ms later, not before the guard of ${GUARD} ms`);
    check(await s.page.evaluate(box, '.hl-controls') === row, `${size}: the control row stands still between two rounds`);
    check(seen.shift < 0.01, `${size}: nothing shifted by itself (${seen.shift.toFixed(4)})`);
    // Source holds the reveal.
    await s.call(1); await s.reveal(); check(await s.armed(), `${size}: the second call is armed`);
    await s.page.locator('.hl-source summary').click();
    check(!(await s.armed()) && await s.fill() === 'none' && await s.page.locator('details.hl-source').evaluate(node => node.open), `${size}: opening Source returns Next to its plain state`);
    await sleep(AUTO + 500);
    check(s.sent('next') === 1 && await s.page.locator('.hl-verdict').count() === 1, `${size}: nothing is sent after Source was opened`);
    await s.next.click(); await s.page.locator('.hl-question').waitFor(); await s.ready();
    check(s.sent('next') === 2, `${size}: Next then goes on, once`);
    report.push({ size, fill, row }); await s.close();
  }

  // A tap on the stage goes on at once; a tap while the number still ticks only ends the telling.
  for (const [label, options] of pointers) {
    const s = await open(streak, options);
    let at = await s.centre('.hl-call'); await s.tap(at.x, at.y); await s.reveal(); check(await s.armed(), `${label}: the call is armed`);
    await sleep(ARM); at = await s.centre('.hl-card'); const armedAt = (await s.seen()).armed[0]; await s.tap(at.x, at.y);
    await s.dealt();
    const dealtAt = (await s.seen()).playing.at(-1);
    check(s.sent('next') === 1 && dealtAt - armedAt < AUTO - 200, `${label}: a tap on a country goes on at once, ${Math.round(dealtAt - armedAt)} ms after the verdict, with one next`);
    await s.ready();
    at = await s.centre('.hl-call'); await s.tap(at.x, at.y);
    await s.page.locator('.hl[data-state="telling"]').waitFor(); at = await s.centre('.hl-card'); await s.tap(at.x, at.y);
    await s.reveal(); await sleep(120);
    check(s.sent('next') === 1 && await s.phase() === 'reveal', `${label}: a tap while the number ticks ends the telling and sends nothing`);
    // That tap took the reveal into the player's hands: no countdown runs behind it, the next tap goes on.
    check(!(await s.armed()), `${label}: the reveal a tap ended is not armed`);
    await sleep(AUTO + 300); check(s.sent('next') === 1, `${label}: and nothing goes on by itself`);
    at = await s.centre('.hl-card'); await s.tap(at.x, at.y); await s.page.locator('.hl-question').waitFor(); await s.ready();
    check(s.sent('next') === 2, `${label}: the next tap goes on, once`);
    await s.close();
  }

  // The timer opened the result: a press that was on its way to Next lands on nothing for SWAP_GUARD_MS.
  for (const [label, options] of pointers) {
    const r = await open(lost, options);
    await r.page.evaluate(() => { window.reached = []; document.addEventListener('click', () => window.reached.push(performance.now())); });
    let next = null;
    for (let call = 0; call < 3; call++) { await r.ready(); const at = await r.centre('.hl-call'); await r.tap(at.x, at.y); await r.reveal(); next = await r.centre('.hl-controls > .btn'); if (call < 2) await r.page.locator('.hl-question').waitFor(); }
    const before = await r.page.evaluate(() => window.reached.length);
    await r.page.locator('.result-hero').waitFor();
    await r.tap(next.x, next.y);
    check(await r.page.evaluate(() => window.reached.length) === before && new URL(r.page.url()).pathname.endsWith('/games/higher-or-lower/play'), `${label}: a tap where Next stood reaches nothing on the result the timer opened`);
    await sleep(GUARD + 200);
    await r.page.evaluate(() => document.querySelector('.result-headline').scrollIntoView());
    const headline = await r.centre('.result-headline'); await r.tap(headline.x, headline.y);
    check(await r.page.evaluate(() => window.reached.length) === before + 1, `${label}: after ${GUARD} ms the result takes presses again`);
    check(r.sent('next') === 3, `${label}: three reveals sent three nexts`);
    await r.close();
  }

  // The practice result: a streak in the headline, recap rows without points.
  {
    const r = await open(lost);
    for (let call = 0; call < 3; call++) { await r.ready(); await r.call(0); await r.reveal(); await sleep(ARM); await r.next.click(); if (call < 2) await r.page.locator('.hl-question').waitFor(); }
    await r.page.locator('.result-hero').waitFor();
    const result = await r.page.evaluate(() => ({ headline: document.querySelector('.result-headline').textContent.trim(), rows: document.querySelectorAll('.hl-review-row').length, points: document.querySelectorAll('.hl-review-points').length,
      fits: document.documentElement.scrollWidth <= innerWidth }));
    check(result.headline === '2 in a row' && result.rows === 3 && result.points === 0 && result.fits, `Practice result: "${result.headline}", ${result.rows} recap rows without points`);
    check(r.sent('next') === 3, 'Practice result: an explicit Next per reveal sends one next each');
    await r.page.screenshot({ path: `${out}/practice-result.png`, fullPage: true });
    await r.close();
  }

  // The switch: off for good, across a reload, and on again.
  {
    const s = await open(streak);
    await s.page.locator('.hl-auto').click();
    check(await s.page.locator('.hl-auto').getAttribute('aria-checked') === 'false', 'Switch: Auto next is off');
    // Reloaded before the first call, so the page and the fixture still stand on the same pair.
    await s.page.reload({ waitUntil: 'networkidle' }); await s.watch(); await s.page.locator('.hl-auto[aria-checked="false"]').waitFor();
    check(true, 'Switch off: it is still off after a reload');
    await s.call(0); await s.reveal(); check(!(await s.armed()) && await s.fill() === 'none', 'Switch off: a pointer call does not arm');
    await sleep(AUTO + 400); check(s.sent('next') === 0 && await s.phase() === 'reveal', 'Switch off: the reveal stays');
    await s.next.click(); await s.page.locator('.hl-question').waitFor(); await s.ready();
    await s.page.locator('.hl-auto').click(); check(await s.page.locator('.hl-auto').getAttribute('aria-checked') === 'true', 'Switch: on again');
    const sent = s.sent('next');
    await s.call(0); await s.reveal(); check(await s.armed(), 'Switch on: the call is armed again');
    await s.page.locator('.hl-question').waitFor(); check(s.sent('next') === sent + 1, 'and advances by itself');
    // Switching it off while the countdown runs cancels this reveal too.
    await s.ready(); await s.call(0); await s.reveal(); await s.page.locator('.hl-auto').click();
    check(!(await s.armed()), 'Switch: switching it off cancels a running countdown');
    await sleep(AUTO + 400); check(s.sent('next') === sent + 1, 'and nothing is sent');
    await s.page.locator('.hl-auto').click(); await s.close();
  }

  // A click without a real pointer never arms (a screen reader, a script): the explicit Next stays.
  {
    const s = await open(streak);
    await s.page.evaluate(() => document.querySelector('.hl-call').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, button: 0 })));
    await s.reveal(); check(!(await s.armed()), 'A click without a pointer makes the call but does not arm');
    await sleep(AUTO + 300); check(s.sent('next') === 0, 'and nothing advances by itself');
    await s.close();
  }

  // Keyboard: the call moves focus to Next, nothing advances by itself, Enter goes on once.
  {
    const s = await open(streak);
    await s.page.locator('.hl-call').first().focus(); await s.page.keyboard.press('Enter'); await s.reveal();
    check(!(await s.armed()), 'A keyboard call does not arm');
    await s.page.waitForFunction(() => document.activeElement?.closest('.hl-controls')?.textContent === 'Next');
    check(true, 'A keyboard call moves focus to Next');
    await sleep(AUTO + 300); check(s.sent('next') === 0, 'A keyboard reveal waits for the player');
    await s.page.keyboard.press('Enter'); await s.page.locator('.hl-question').waitFor(); await s.ready();
    await s.page.waitForFunction(() => document.activeElement?.classList.contains('hl-call'));
    check(s.sent('next') === 1, 'Keyboard Next advances once and focus lands on a call');
    await s.page.evaluate(() => document.activeElement?.blur()); await s.page.keyboard.press('ArrowUp'); await s.reveal();
    check(s.sent('guess') === 2 && !(await s.armed()), 'Arrow up makes the call "higher" and does not arm');
    await s.close();
  }

  // Reduced motion and forced colours: no countdown and no switch, the explicit Next as before.
  for (const [label, options] of [['Reduced motion', { reducedMotion: 'reduce' }], ['Forced colours', { forcedColors: 'active' }]]) {
    const s = await open(streak, options);
    await s.call(0); await s.reveal();
    check(!(await s.armed()) && await s.fill() === 'none', `${label}: a pointer call does not arm`);
    check(await s.page.locator('.hl-auto').evaluate(node => getComputedStyle(node).display === 'none'), `${label}: no switch either, there is nothing to switch`);
    await sleep(AUTO + 300); check(s.sent('next') === 0, `${label}: nothing advances by itself`);
    await s.next.click(); await s.page.locator('.hl-question').waitFor(); check(s.sent('next') === 1, `${label}: Next works as before`);
    await s.close();
  }

  // A refused next restores the reveal with a plain Next; Try again goes on.
  {
    const s = await open(streak);
    s.server.refuseNext = 1;
    await s.call(0); await s.reveal(); await s.page.locator('.play .session-notice [role="alert"]').waitFor();
    check(await s.page.locator('.hl-verdict').count() === 1 && !(await s.armed()) && await s.next.isEnabled(), 'A refused next restores the reveal with a plain, enabled Next');
    await sleep(AUTO + 300); check(s.sent('next') === 1, 'A refused next is not sent again by the timer');
    await s.page.getByRole('button', { name: 'Try again', exact: true }).click(); await s.page.locator('.hl-question').waitFor(); await s.ready();
    check(s.sent('next') === 2, 'Try again sends it once more and the next pair opens');
    // A refused call opens the calls again, unpressed.
    s.server.refuseGuess = 1; await s.call(0); await s.page.locator('.play .session-notice [role="alert"]').waitFor();
    check(await s.page.evaluate(() => [...document.querySelectorAll('.hl-call')].every(button => !button.disabled && button.getAttribute('aria-pressed') === 'false')), 'A refused call leaves two open, unpressed calls');
    await s.close();
  }

  // A slow answer: the status line waits, then names the wait over the dock, which stands still.
  {
    const s = await open(streak, { delay: 1200 });
    const dock = await s.page.evaluate(box, '.play-dock'), row = await s.page.evaluate(box, '.hl-controls');
    const floats = () => s.page.evaluate(() => Math.abs(document.querySelector('.play .session-notice').getBoundingClientRect().bottom - document.querySelector('.play-dock').getBoundingClientRect().top) <= 1);
    await s.call(0); await sleep(200);
    check(await s.page.locator('.play .session-status').textContent() === '', 'A slow answer shows no status text in its first 250 ms');
    await s.page.waitForFunction(() => document.querySelector('.play .session-status').textContent !== '');
    check(await s.page.locator('.play .session-status').textContent() === 'Checking your call…' && await floats() && await s.page.evaluate(box, '.play-dock') === dock && await s.page.evaluate(box, '.hl-controls') === row,
      'The status line then names the wait right above the dock, and the buttons stand still');
    await s.reveal(); check(await s.page.locator('.play .session-status').textContent() === '', 'The status line is empty again with the verdict');
    await s.close();
  }

  // Ten daily calls: every round armed, ten nexts, the row never moves, the recap keeps its points.
  {
    const s = await open(daily, { result: dailyRun });
    const rowTop = () => s.page.evaluate(() => Math.round(document.querySelector('.hl-controls').getBoundingClientRect().top * 10) / 10), rows = [];
    let labels = '';
    for (let call = 0; call < 10; call++) { await s.ready(); rows.push(await rowTop()); await s.call(call % 2); await s.reveal(); rows.push(await rowTop()); check(await s.armed(), `Round ${call + 1} is armed`); labels += (await s.next.textContent()).trim() + ' ';
      if (call < 9) await s.page.locator('.hl-question').waitFor(); }
    await s.page.locator('.result-hero').waitFor();
    check(s.sent('next') === 10 && s.sent('guess') === 10 && s.server.log.every(entry => entry.outcome === 'committed'), 'Ten calls sent ten guesses and ten nexts, each committed once');
    check(new Set(rows).size === 1, `The control row stood still through ten rounds (${[...new Set(rows)].join(', ')})`);
    check(labels.trim() === `${'Next '.repeat(9)}See result`, `The last reveal names the result (${labels.trim()})`);
    check(await s.page.locator('.hl-review-row').count() === 10 && await s.page.locator('.hl-review-points').count() === 10, 'Daily recap rows keep their points');
    await s.close();
  }

  // The longest names of the pool, in the asked card of a small phone and a desktop: nothing wider than the page,
  // at most two lines, and the buttons where they were.
  for (const viewport of [{ width: 360, height: 640 }, { width: 375, height: 667 }, { width: 1280, height: 900 }]) {
    const size = `${viewport.width}x${viewport.height}`;
    for (const name of longNames) {
      const s = await open(renamed(name), { viewport });
      const row = await s.page.evaluate(box, '.hl-controls');
      await s.call(0); await s.reveal(); await sleep(ARM); await s.next.click(); await s.page.locator('.hl-question').waitFor(); await s.ready();
      const asked = await s.page.evaluate(() => { const node = document.querySelectorAll('.hl-name')[1], range = document.createRange(); range.selectNodeContents(node);
        return { name: node.textContent, lines: new Set([...range.getClientRects()].filter(item => item.width > 0).map(item => Math.round(item.top))).size, overflow: document.documentElement.scrollWidth - innerWidth,
          inside: node.getBoundingClientRect().right <= node.closest('.hl-card').getBoundingClientRect().right + 0.5, tall: Math.round(document.querySelector('.play-dock').getBoundingClientRect().bottom - innerHeight) }; });
      check(asked.name === name && asked.overflow <= 0 && asked.inside && asked.lines <= 2 && asked.tall <= 0, `${size}: the card names ${name} in ${asked.lines} line(s), nothing wider or taller than the window (${JSON.stringify(asked)})`);
      check(await s.page.evaluate(box, '.hl-controls') === row, `${size}: ${name} leaves the control row where it was`);
      await s.page.screenshot({ path: `${out}/long-${size}-${name.replace(/\W+/g, '-').toLowerCase()}.png` });
      await s.close();
    }
  }
  writeFileSync(`${out}/report.json`, JSON.stringify({ checks, AUTO, GUARD, TOLD, report }, null, 2) + '\n');
  console.log(`check-auto-advance: ${checks} checks passed; every POST answered by fixtures, nothing written`);
} finally {
  await Promise.race([browser.close(), sleep(5000)]);
}
process.exit(0);
