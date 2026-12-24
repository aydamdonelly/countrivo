// The first screen of a finished daily, in a real browser, with no server and no database: what you did, how
// good that was, how good the others were, your own row with its name field, and the next game. All of it has
// to be on screen at once, on the smallest phones as well as beside the two columns of a wide window.
// The real frame (PlayShell) is bundled with esbuild (tsx's own dependency) and handed to headless Chrome
// through request interception, with the stylesheets of the last local build. Every request is answered from
// disk here or aborted; server actions are replaced by recorders. The players are made up.
// After the first screen: the name on the board the hard way (refused, lost, sent twice, changed, taken off, the
// flag picker), the way to the next game by keyboard, the block of all games so far, a practice result, a name
// under review and a day whose board cannot be read.
// Needs a production build (.next) and PLAYWRIGHT_MODULE.
// Run: PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs node scripts/check-result-frame.mjs
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const require = createRequire(import.meta.url);
if (!existsSync('.next/BUILD_ID')) throw new Error('Build first: this check reads the stylesheets of .next.');
if (!process.env.PLAYWRIGHT_MODULE) throw new Error('Set PLAYWRIGHT_MODULE to an installed playwright-core/index.mjs.');
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const esbuild = createRequire(require.resolve('tsx/package.json'))('esbuild');
const out = '.check-render/result-frame';
mkdirSync(out, { recursive: true });
const ORIGIN = 'https://countrivo-fixture.invalid';   // never resolved: every request is fulfilled below
const DATE = '2026-12-23', NOW = Date.UTC(2026, 11, 23, 16);
const dailies = JSON.parse(readFileSync('src/data/game-registry.json', 'utf8')).filter((game) => game.tier === 'main' && game.availableModes.includes('daily')).map((game) => ({ slug: game.slug, title: game.title }));
const order = dailies.map((daily) => daily.slug);
const SWAP_GUARD = Number(/const SWAP_GUARD_MS = (\d+);/.exec(readFileSync('src/features/play/press-guard.ts', 'utf8'))[1]);
let checks = 0;
const failures = [];
/** Collects instead of stopping, so one run names every size that breaks a rule. */
function check(value, label) { checks++; if (!value) failures.push(label); }

// 1. The fixture page: the real frame around a finished session, below the real header.
const APP = `
import { useEffect } from 'react';
import { LocaleProvider } from '@/i18n/context';
import { ToastProvider } from '@/ui/toast';
import { Header } from '@/ui/header';
import { PlayShell } from '@/features/play/shell/play-shell';
import { PlayDock, PlayStage } from '@/features/play/shell/stage';
import { useGameSession } from '@/features/play/use-session';
const spec = { finished: () => true, commit: async () => ({ success: false }), again: async () => ({ success: false }) };
// The tallest picture a story brings is Blind Pick's list of eight rows; its height comes as a number.
function Finished({ host, story: { tall, ...told } }) {
  const story = tall ? { ...told, picture: <div style={{ height: tall }} /> } : told;
  useEffect(() => { window.__hydratedAt = performance.now(); }, []);
  return <PlayShell host={host} session={useGameSession(host, {}, spec)} started story={story}>{null}</PlayShell>;
}
// A game one tap before its end: the button in the dock commits the last move, and the result takes its place.
const ending = { finished: (view) => view.done, commit: async () => ({ success: true, view: { done: true }, sessionToken: 'fx', revision: 2, run: window.__lastRun }), again: async () => ({ success: false }) };
function Ending({ host: { savedRun, ...host }, story }) {
  const session = useGameSession(host, { done: false }, ending);
  useEffect(() => { window.__lastRun = savedRun; window.__hydratedAt = performance.now(); }, [savedRun]);
  return <PlayShell host={host} session={session} started story={session.finished ? story : null}>
    <PlayStage /><PlayDock><button type="button" className="btn btn-primary btn-block" id="end" onClick={() => session.act('end')}>See result</button></PlayDock>
  </PlayShell>;
}
export function App({ host, story, locale, last }) {
  return <LocaleProvider locale={locale}><ToastProvider><div className="play-site"><Header streak={3} locale={locale} play /><div className="play-page"><main>
    {last ? <Ending host={host} story={story} /> : <Finished host={host} story={story} />}
  </main></div></div></ToastProvider></LocaleProvider>;
}
export { buildDayTable, dayView } from '@/lib/day-table';`;
const STUBS = {
  'next/link': `import { createElement, forwardRef } from 'react';
    export default forwardRef(function Link({ href, prefetch, onNavigate, replace, scroll, transitionTypes, children, ...rest }, ref) { return createElement('a', { ...rest, ref, href: String(href) }, children); });
    export function useLinkStatus() { return { pending: false }; }`,
  'next/navigation': `export function usePathname() { return typeof location === 'undefined' ? '/games/size-up' : location.pathname; }
    export function useRouter() { return { push() {}, replace() {}, refresh() {}, prefetch() {}, back() {} }; }
    export function useSearchParams() { return new URLSearchParams(); }`,
  'server-only': '',
};
const plugin = { name: 'fixture', setup(build) {
  build.onResolve({ filter: /^(next\/link|next\/navigation|server-only)$/ }, (args) => ({ path: args.path, namespace: 'stub' }));
  build.onLoad({ filter: /.*/, namespace: 'stub' }, (args) => ({ contents: STUBS[args.path], loader: 'js', resolveDir: root }));
  build.onLoad({ filter: /\.css$/ }, () => ({ contents: '', loader: 'js' }));
  build.onLoad({ filter: /[\\/]src[\\/]features[\\/]play[\\/]preload-game-host\.ts$/ }, () => ({ contents: 'export function preloadGameHost() { return Promise.resolve(); }', loader: 'js' }));
  // Server actions never run here: a name is answered from the page, everything else resolves to false.
  build.onLoad({ filter: /[\\/]src[\\/]app[\\/]actions[\\/][^\\/]+\.ts$/ }, (args) => ({ loader: 'js', contents: [...readFileSync(args.path, 'utf8').matchAll(/export\s+(?:async\s+)?function\s+(\w+)/g)]
    .map((match) => match[1] === 'publishAnonymousRun' ? 'export async function publishAnonymousRun(...values) { return window.__publish(...values); }'
      : match[1] === 'withdrawLeaderboardName' ? 'export async function withdrawLeaderboardName(...values) { return window.__withdraw(...values); }'
      : `export async function ${match[1]}(...values) { (window.__other ??= []).push(['${match[1]}', values.length]); return false; }`).join('\n') }));
} };
async function bundle(entry, options) {
  const result = await esbuild.build({ stdin: { contents: APP + entry, loader: 'jsx', resolveDir: root, sourcefile: 'result-frame-fixture.jsx' }, bundle: true, write: false, plugins: [plugin], alias: { '@': path.join(root, 'src') },
    jsx: 'automatic', define: { 'process.env.NODE_ENV': '"development"' }, logLevel: 'error', ...options });
  return result.outputFiles[0].text;
}
const client = await bundle(`\nimport { hydrateRoot } from 'react-dom/client';\nwindow.__recoverable = [];\nhydrateRoot(document.getElementById('root'), <App {...JSON.parse(document.getElementById('fx').textContent)} />, { onRecoverableError(error) { window.__recoverable.push(String(error?.message ?? error)); } });`, { platform: 'browser', format: 'iife' });
const serverCode = await bundle(`\nimport { renderToString } from 'react-dom/server';\nexport function render(props) { return renderToString(<App {...props} />); }`, { platform: 'node', format: 'cjs' });
const server = { exports: {} };
new Function('module', 'exports', 'require', serverCode)(server, server.exports, require);
const { buildDayTable, dayView, render } = server.exports;

// 2. The stylesheets of the game's page, in order, from the build's own manifest, and those of the frame, which arrive with the game's own code.
globalThis.__RSC_MANIFEST = {};
new Function(readFileSync('.next/server/app/(en)/(play)/games/[slug]/page_client-reference-manifest.js', 'utf8'))();
const sheets = Object.entries(Object.values(globalThis.__RSC_MANIFEST)[0].entryCSSFiles).find(([key]) => key.endsWith('/games/[slug]/page'))[1].map((entry) => entry.path);
const RULES = ['.result-hero', '.today-row', '.next-game-card', '.all-games', '.play-table', '.rank-num'];
for (const file of readdirSync('.next/static/chunks').filter((name) => name.endsWith('.css')).sort()) {
  const sheet = `static/chunks/${file}`;
  if (!sheets.includes(sheet) && RULES.some((rule) => readFileSync(path.join('.next', sheet), 'utf8').includes(rule))) sheets.push(sheet);
}
const built = sheets.map((sheet) => readFileSync(path.join('.next', sheet), 'utf8')).join('\n');
for (const rule of RULES) if (!built.includes(rule)) throw new Error(`This build has no ${rule} rules: build again.`);
const fontClass = built.match(/\.([\w-]+__variable)\{--font-erode/)?.[1] ?? '';

// 3. The made-up day: `others` players finished the game on screen, some of them a second one, all with a name.
const NAMES = ['Tomasz', 'Priya', 'Yuki', 'Saoirse', 'Kofi', 'Mara', 'Jonas', 'Lena', 'Ayo', 'Ines', 'Luca', 'Noor', 'Emil', 'Zoe', 'Hugo', 'Amara', 'Pavel', 'Rosa', 'Idris', 'Maximiliane Schoenfeld'];
const FLAGS = ['PL', 'IN', 'JP', 'IE', 'GH', 'DE', 'AT', 'DE', 'NG', 'PT', 'IT', 'JO', 'DK', 'FR', 'BR', 'KE', 'CZ', 'ES', 'MA', 'CH'];
const SLUG = 'size-up', SCORE = 392;
const MOST = 'The Democratic Republic of the Congo, 128% off';
function fixture({ others, name = null, long = false, tall = 0, locale = 'en', done = [], mode = 'daily', hidden = false, unread = false, crowd = true }) {
  const runs = [];
  for (let i = 0; i < others; i++) {
    const player = { player: `p${i}`, name: NAMES[i % NAMES.length], iso2: FLAGS[i % FLAGS.length], at: new Date(NOW - (i + 1) * 60000).toISOString() };
    const score = 210 + (i * 67) % 330;
    runs.push({ ...player, slug: SLUG, sort: score, display: `${score} of 600` });
    if (i % 2) runs.push({ ...player, slug: 'pinpoint', sort: 700 + i, display: `${700 + i} of 1,200` });
  }
  const mine = { player: 'me', name, iso2: null, at: new Date(NOW).toISOString() };
  for (const slug of done) runs.push({ ...mine, slug, sort: 5, display: '5 of 13' });
  // A practice result stands on no board: the day is the one the others made.
  if (mode === 'daily') runs.push({ ...mine, slug: SLUG, sort: SCORE, display: `${SCORE} of 600` });
  const table = buildDayTable(runs, order, DATE, 'me');
  const yesterday = buildDayTable(NAMES.slice(0, 8).map((row, i) => ({ player: `y${i}`, name: row, iso2: FLAGS[i], at: '2026-12-22T12:00:00Z', slug: SLUG, sort: 300 + i * 20, display: `${300 + i * 20} of 600` })), order, '2026-12-22', 'me');
  const seen = dayView(table, order, SLUG, yesterday), own = seen.board.rows.find((row) => row.you);
  // A day that cannot be read: the server sends the result without the table.
  const day = unread ? null : seen;
  const run = { id: 7, gameSlug: SLUG, dateKey: DATE, mode, edition: '1', scoreRaw: SCORE, scoreMax: 600, scoreDisplay: `${SCORE} of 600`, scoreSortValue: SCORE, displayName: name ?? 'guest-00000000', placeCountry: null, rankDaily: unread || hidden ? null : own?.rank ?? null, dailyNameCount: mode === 'daily' && day ? day.board.players : undefined, day: mode === 'daily' && day ? day : undefined,
    moderationHidden: hidden || undefined, crowd: crowd ? { total: 812, percent: 41, top: false, bars: [6, 14, 38, 71, 100, 83, 55, 31, 12, 6], you: 4, low: 'Under 240', high: '560 or more' } : undefined };
  const host = { slug: SLUG, title: 'Size Up', mode, dateKey: DATE, edition: '1', seed: 0, log: '', startedAt: new Date(NOW).toISOString(), viewer: { userId: null, handle: null }, resetAt: NOW + 21600000, serverNow: NOW, friendsToday: null, friendCount: 0, friendScores: [],
    streakBefore: 0, shots: null, practiceBest: null, dailies, shotToday: [...done], dayScores: Object.fromEntries(done.map((slug) => [slug, slug === 'geo-wordle' ? 'X/6' : '5 of 13'])), day, savedRun: run, publishedName: name };
  const story = locale === 'de'
    ? { headline: long ? 'Demokratische Republik Kongo, 128 % daneben' : 'Paraguay, 4 % daneben', line: 'Deine beste Größe. Drei von fünf saßen.', figure: { value: String(SCORE), of: 'von 600' }, won: true, share: 'Countrivo', tall }
    : { headline: long ? MOST : 'Paraguay, 4% off', line: 'Your closest size. Three of five were close.', figure: { value: String(SCORE), of: 'of 600' }, won: true, share: 'Countrivo', tall };
  return { host, story, locale };
}
function html(props, scripts) {
  return `<!doctype html><html lang="${props.locale}" class="${fontClass}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>fixture</title>${sheets.map((sheet) => `<link rel="stylesheet" href="/_next/${sheet}">`).join('')}</head>`
    + `<body><div id="root">${render(props)}</div><script id="fx" type="application/json">${JSON.stringify(props).replace(/</g, '\\u003c')}</script>${scripts ? '<script src="/fx/client.js"></script>' : ''}</body></html>`;
}

// How the made-up server answers a name: window.__answer is 'ok', 'refuse' (the server says no) or 'offline' (the request is lost);
// window.__delay holds the answer back. An answer never carries the block of all games: the real one does not either.
const REFUSAL = 'That name cannot be used. Try another one.';
const INIT = `window.__cls = []; window.__published = []; window.__withdrawn = []; window.__other = []; window.__answer = 'ok'; window.__delay = 0;
  const answer = async (run) => {
    const how = window.__answer;
    if (window.__delay) await new Promise((done) => setTimeout(done, window.__delay));
    if (how === 'offline') throw new Error('Failed to fetch');
    if (how === 'refuse') return { success: false, error: ${JSON.stringify(REFUSAL)} };
    const fx = JSON.parse(document.getElementById('fx').textContent);
    return run({ ...fx.host.savedRun, crowd: undefined });
  };
  window.__publish = (id, name, place) => { window.__published.push([id, name, place]); return answer((run) => ({ success: true, publishedName: name.trim(), run: { ...run, displayName: name.trim(), placeCountry: place || null } })); };
  window.__withdraw = (id) => { window.__withdrawn.push(id); return answer((run) => ({ success: true, run: { ...run, displayName: 'guest-00000000', placeCountry: null } })); };
  try { window.__moved = []; new PerformanceObserver((list) => { for (const entry of list.getEntries()) { window.__cls.push(entry.value); for (const source of entry.sources ?? []) window.__moved.push((source.node?.className || source.node?.nodeName || '?') + ' ' + Math.round(source.previousRect.top) + '>' + Math.round(source.currentRect.top) + ' h' + Math.round(source.previousRect.height) + '>' + Math.round(source.currentRect.height)); } }).observe({ type: 'layout-shift', buffered: true }); } catch {}`;
const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
async function open(viewport, props, { reduced = false, forced = false, remembered = null } = {}) {
  const phone = viewport.width < 1024;
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone, reducedMotion: reduced ? 'reduce' : 'no-preference', forcedColors: forced ? 'active' : 'none' });
  await context.addInitScript(INIT);
  if (remembered) await context.addInitScript((name) => { if (!sessionStorage.getItem('fx-seeded')) { localStorage.setItem('countrivo_leaderboard_name', JSON.stringify(name)); sessionStorage.setItem('fx-seeded', '1'); } }, remembered);
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const trouble = [];
  page.on('console', (message) => { if (message.type() === 'error' || message.type() === 'warning') trouble.push(message.text().slice(0, 200)); });
  page.on('pageerror', (error) => trouble.push(error.message));
  await page.route('**/*', (route) => {
    const request = route.request(), url = new URL(request.url());
    if (request.method() !== 'GET' || url.origin !== ORIGIN) { trouble.push(`left the fixture: ${request.method()} ${url.origin}${url.pathname}`); return route.abort('blockedbyclient'); }
    if (url.pathname === `/games/${SLUG}`) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html(props, true) });
    if (url.pathname === '/fx/client.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: client });
    const file = url.pathname.startsWith('/_next/static/') ? path.join('.next', decodeURIComponent(url.pathname.slice(7))) : path.join('public', decodeURIComponent(url.pathname));
    if (!path.resolve(file).startsWith(root) || !existsSync(file) || !statSync(file).isFile()) return route.fulfill({ status: 404, body: '' });
    return file.endsWith('.css') ? route.fulfill({ status: 200, contentType: 'text/css', body: readFileSync(file, 'utf8') }) : route.fulfill({ path: file });
  });
  await page.goto(`${ORIGIN}/games/${SLUG}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__hydratedAt !== undefined);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  return { context, page, trouble };
}

/** The boxes that make up the first screen, once the page stands where the frame puts it: a phone starts at the result itself. */
const firstScreen = (page, phone) => page.evaluate((scrolls) => {
  const hero = document.querySelector('.result-hero');
  if (scrolls) hero.scrollIntoView({ block: 'start', behavior: 'instant' });
  const box = (selector) => { const node = document.querySelector(selector); if (!node) return null; const r = node.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), height: Math.round(r.height), shown: r.width > 0 && r.height > 0 }; };
  const wide = [...document.querySelectorAll('.play *')].filter((node) => { const r = node.getBoundingClientRect(); return r.width > 0 && r.right > innerWidth + 1 && getComputedStyle(node).position !== 'absolute'; }).map((node) => node.className?.toString().slice(0, 40)).slice(0, 4);
  return { vh: innerHeight, vw: innerWidth, pageWidth: document.documentElement.scrollWidth, wide,
    headline: box('.result-headline'), place: box('.result-place'), score: box('.result-score'), dots: box('.result-hero .score-dots'), all: box('.result-hero .all-games'),
    own: box('.today-rows .today-row[data-you]'), field: box('.today-join .name-field'), add: box('.today-join .name-add'), flag: box('.today-join .name-flag'), leader: box('.today-rows .today-row'),
    dock: scrolls ? Math.round(document.querySelector('.play-next').getBoundingClientRect().top) : innerHeight, next: box('.next-game-card'), go: box('.next-game-go'), order: [...document.querySelectorAll('.play-table, .play-board, .play-next, .play-rest')].map((node) => node.className).join(' ') };
}, phone);
const inside = (box, vh) => !!box?.shown && box.top >= -1 && box.bottom <= vh + 1;

const PHONES = [{ width: 390, height: 664 }, { width: 375, height: 667 }, { width: 393, height: 852 }, { width: 360, height: 640 }];
const WIDE = [{ width: 1440, height: 900 }, { width: 1280, height: 720 }, { width: 1100, height: 800 }, { width: 1024, height: 768 }];
/** Four pages at a time: every case has a browser context of its own. */
async function each(cases, run) {
  const queue = [...cases];
  await Promise.all(Array.from({ length: 4 }, async () => { for (let next = queue.shift(); next; next = queue.shift()) await run(...next); }));
}
try {
  await each([...PHONES, ...WIDE].flatMap((viewport) => [0, 2, 8, 30].map((others) => [viewport, others])), async (viewport, others) => {
    const phone = viewport.width < 1024, size = `${viewport.width}x${viewport.height}, ${others} others`;
    const { context, page, trouble } = await open(viewport, fixture({ others, done: others === 8 ? ['higher-or-lower', 'geo-wordle'] : [] }));
    const repaired = await page.evaluate(() => window.__recoverable);
    check(repaired.length === 0, `${size}: the server HTML hydrates as it is (${repaired.join(' | ').slice(0, 160)})`);
    const s = await firstScreen(page, phone);
    await page.screenshot({ path: `${out}/${viewport.width}x${viewport.height}-${others}.png` });
    for (const [name, box] of [['the headline', s.headline], ['the place', s.place], ['the result', s.score], ['the name field', s.field], ['the Add button', s.add]]) check(inside(box, Math.min(s.vh, s.dock)), `${size}: ${name} is on the first screen and not under the next game (${JSON.stringify(box)}, next game from ${s.dock})`);
    // The smallest phone may cut the lower edge of the next game, never its button.
    check(inside(s.go, s.vh), `${size}: the way to the next game is on the first screen (${JSON.stringify(s.go)}, ${s.vh} high)`);
    check(others >= 3 ? !!s.dots?.shown && !s.all : !!s.all?.shown && !s.dots, `${size}: ${others >= 3 ? 'one dot per player of today' : 'every result so far stands in for an empty day'}`);
    check([s.field, s.add, s.flag].every((box) => box && box.height >= 44) && s.next.height >= 44, `${size}: targets are at least 44 px high`);
    check(s.pageWidth <= s.vw && s.wide.length === 0, `${size}: nothing runs out sideways (${s.pageWidth} of ${s.vw}: ${s.wide.join(', ')})`);
    check(s.order === 'play-table play-board play-next play-rest', `${size}: result, board, next game, the rest: in this order for a screen reader (${s.order})`);
    check((await page.evaluate(() => window.__cls.reduce((sum, value) => sum + value, 0))) < 0.01, `${size}: nothing moves after the first paint (${(await page.evaluate(() => window.__moved)).slice(0, 6).join(' | ')})`);
    // The board beside the game is a short list, never a box that scrolls: leaders, who is left out as a number,
    // the rows around yours, and a button that opens the rest in place. Every place is there for a screen reader.
    const list = await page.evaluate(() => {
      const board = document.querySelector('.play-board .today'), rows = board.querySelector('.today-rows'), seen = (node) => node.getBoundingClientRect().height > 0;
      const lines = [...rows.children].filter(seen), more = [...board.querySelectorAll('.today-more')].filter(seen);
      return { lines: lines.length, scrolls: getComputedStyle(rows).overflowY !== 'visible' || rows.scrollHeight > rows.clientHeight + 1, gaps: lines.filter((line) => line.matches('.today-gap')).map((line) => line.textContent),
        own: lines.findIndex((line) => line.matches('[data-you]')), more: more.map((node) => node.textContent), bottom: board.getBoundingClientRect().bottom, vh: innerHeight,
        places: lines.filter((line) => line.matches('.today-row')).map((line) => /^Place \d+, /.test(line.textContent)), labelled: rows.querySelectorAll('.today-row [aria-label^="Place"]').length,
        title: document.querySelector('.today-join .name-title')?.textContent ?? '', titleFor: document.querySelector('.today-join .name-title')?.htmlFor === document.querySelector('.today-join .name-field')?.id, labels: document.querySelector('.today-join .name-field')?.labels.length };
    });
    const most = phone ? 3 : viewport.height >= 860 ? 14 : viewport.height >= 760 ? 10 : 8;
    check(!list.scrolls, `${size}: the list of the board does not scroll inside itself`);
    check(list.lines <= most && list.own >= 0, `${size}: at most ${most} lines, yours among them (${list.lines}, yours at ${list.own})`);
    if (!phone) check(list.bottom <= list.vh, `${size}: the whole board, with its name row, ends inside the window (${Math.round(list.bottom)} of ${list.vh})`);
    if (others === 30) check((phone || list.gaps.length >= 1) && list.gaps.every((gap) => /^\d+ more$/.test(gap)) && list.more.join() === 'Show all 31', `${size}: who is left out is counted, and one button shows all 31 (${list.gaps.join(', ')}; ${list.more.join()})`);
    else if (!phone && others + 1 <= most) check(list.gaps.length === 0 && list.more.length === 0 && list.lines === others + 1, `${size}: a short board is shown whole, with nothing to open (${list.lines} lines)`);
    else if (!phone) check(list.lines === most && list.gaps.length >= 1 && list.more.join() === `Show all ${others + 1}`, `${size}: a board longer than the window has room for is the short list of ${most} lines (${list.lines}; ${list.more.join()})`);
    check(list.places.every(Boolean) && list.labelled === 0, `${size}: every row says its place in words a screen reader reads with the row`);
    check(list.title === 'Put your name on the board' && list.titleFor && list.labels === 1, `${size}: the name row says what it is for, as the one label of its field (${list.title}, ${list.labels})`);
    if (others === 30) {
      await page.locator('.play-board .today-more').click();
      const opened = await page.evaluate(() => { const board = document.querySelector('.play-board .today'), rows = board.querySelector('.today-rows'); return { rows: [...rows.children].filter((node) => node.matches('.today-row') && node.getBoundingClientRect().height > 0).length, gaps: [...rows.children].filter((node) => node.matches('.today-gap') && node.getBoundingClientRect().height > 0).length, word: board.querySelector('.today-more').textContent, pressed: board.querySelector('.today-more').getAttribute('aria-expanded'), scrolls: rows.scrollHeight > rows.clientHeight + 1 }; });
      check(opened.rows === 31 && opened.gaps === 0 && opened.word === 'Show less' && opened.pressed === 'true' && !opened.scrolls, `${size}: the button opens all 31 rows in place, and the page scrolls, not the list (${JSON.stringify(opened)})`);
    }
    check(trouble.length === 0, `${size}: no error, no warning (${trouble.join(' | ')})`);
    await context.close();
  });

  // A second tap on "See result", or a double click, comes down on what stands there by then. On a phone that is the
  // next game: it must not open before the player has seen this result (src/features/play/press-guard.ts).
  await each([[PHONES[0]], [PHONES[3]], [WIDE[0]], [WIDE[1]]], async (viewport) => {
    const phone = viewport.width < 1024, size = `${viewport.width}x${viewport.height}, second tap`;
    const { context, page } = await open(viewport, { ...fixture({ others: 8 }), last: true });
    const tap = ({ x, y }) => phone ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
    const middle = (selector) => page.locator(selector).evaluate((node) => { const r = node.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await page.evaluate(() => { window.__reached = []; document.addEventListener('click', (event) => { window.__reached.push(event.target.closest('a, button')?.className ?? 'the page'); event.preventDefault(); }); });
    await tap(await middle('#end'));
    await page.locator('.play-next .next-game-card').waitFor();
    const go = await middle('.play-next .next-game-go');
    await tap(go);
    const early = await page.evaluate(() => window.__reached);
    check(early.length === 1 && /btn-primary/.test(early[0]), `${size}: a tap on the next game right after the result came reaches nothing (${early.slice(1).join(', ')})`);
    await page.waitForTimeout(SWAP_GUARD + 150);
    await tap(go);
    const meant = await page.evaluate(() => window.__reached);
    check(meant.length === 2 && /next-game-card/.test(meant[1]), `${size}: after ${SWAP_GUARD} ms the same tap opens the next game (${meant.slice(1).join(', ')})`);
    await context.close();
  });

  // The name: typed in your own row, answered in place, and the row still in view with the focus on it.
  await each([[PHONES[0]], [WIDE[0]]], async (viewport) => {
    const { context, page } = await open(viewport, fixture({ others: 8 }));
    await page.locator('.today-join .name-field').fill('Ada');
    await page.locator('.today-join .name-field').press('Enter');
    await page.waitForFunction(() => !document.querySelector('.today-join'));
    const after = await page.evaluate(() => { const row = document.querySelector('.today-row[data-you]'), r = row.getBoundingClientRect(); return { text: row.innerText.replace(/\s+/g, ' '), top: r.top, bottom: r.bottom, vh: innerHeight, focus: document.activeElement === row, sent: window.__published, crowd: !!document.querySelector('.all-games') }; });
    const size = `${viewport.width}x${viewport.height}`;
    check(after.sent.length === 1 && after.sent[0][0] === 7 && after.sent[0][1] === 'Ada', `${size}: one name is sent once (${JSON.stringify(after.sent)})`);
    check(/Ada/.test(after.text) && after.top >= 0 && after.bottom <= after.vh, `${size}: the row carries the name and stays in view (${after.text}, ${Math.round(after.top)} to ${Math.round(after.bottom)} of ${after.vh})`);
    check(after.focus, `${size}: the focus of the form goes to the row`);
    check(after.crowd, `${size}: a name takes nothing away from the result`);
    await page.screenshot({ path: `${out}/${size}-named.png` });
    await context.close();
  });

  // The longest headline there is, German, reduced motion and forced colours: the same rules, one phone and one window.
  // ---- A laptop window: the longest headline beside the tallest picture, and the way to the next game still in view ----
  await each([[{ width: 1280, height: 720 }, 'en'], [{ width: 1280, height: 720 }, 'de'], [{ width: 1366, height: 650 }, 'en'], [{ width: 1366, height: 650 }, 'de'], [{ width: 1536, height: 730 }, 'de']], async (viewport, locale) => {
    const size = `${viewport.width}x${viewport.height}, longest story${locale === 'de' ? ', German' : ''}`;
    const { context, page } = await open(viewport, fixture({ others: 8, long: true, tall: 288, locale }));
    const s = await firstScreen(page, false);
    // The words in the empty name field ("Your name", "Dein Name") are read whole, beside the wider German button as well.
    const room = await page.evaluate(() => { const field = document.querySelector('.today-join .name-field'), style = getComputedStyle(field), pen = document.createElement('canvas').getContext('2d'); pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      return field.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - pen.measureText(field.placeholder).width; });
    check(room >= 0, `${size}: the words in the name field are not cut (${room.toFixed(1)} px of room)`);
    await page.screenshot({ path: `${out}/${viewport.width}x${viewport.height}-longest${locale === 'de' ? '-de' : ''}.png` });
    for (const [name, box] of [['the headline', s.headline], ['the place', s.place], ['the result', s.score], ['the name field', s.field], ['the way to the next game', s.go]]) check(inside(box, s.vh), `${size}: ${name} is on the first screen (${JSON.stringify(box)}, ${s.vh} high)`);
    await context.close();
  });

  const special = [['long name', { others: 8, long: true }, {}], ['German', { others: 8, locale: 'de' }, {}], ['German, long name', { others: 8, long: true, locale: 'de' }, {}], ['reduced motion', { others: 8 }, { reduced: true }], ['forced colours', { others: 8 }, { forced: true }], ['named', { others: 8, name: 'Ada' }, {}]];
  await each(special.flatMap((entry) => [PHONES[0], WIDE[2]].map((viewport) => [viewport, ...entry])), async (viewport, label, props, options) => {
      const phone = viewport.width < 1024, size = `${viewport.width}x${viewport.height}, ${label}`;
      const { context, page, trouble } = await open(viewport, fixture(props), options);
      const s = await firstScreen(page, phone);
      await page.screenshot({ path: `${out}/${viewport.width}x${viewport.height}-${label.replace(/[^a-zA-Z]+/g, '-').toLowerCase()}.png` });
      check(inside(s.headline, s.vh) && inside(s.place, s.vh) && s.own.top + 36 <= Math.min(s.vh, s.dock), `${size}: headline, place and your row are on the first screen (${JSON.stringify([s.headline, s.place, s.own])}, next game from ${s.dock})`);
      // A headline over three lines may push the next game's card down, its top edge still has to show.
      check(props.long && phone ? s.next.top < s.vh - 24 : inside(s.go, s.vh), `${size}: the next game is in reach (${JSON.stringify(s.go)}, ${s.vh} high)`);
      check(props.name ? !s.field : inside(s.field, Math.min(s.vh, s.dock)) || props.long, `${size}: ${props.name ? 'a player with a name is not asked again' : 'the name field is on the first screen'}`);
      check(s.pageWidth <= s.vw && s.wide.length === 0, `${size}: nothing runs out sideways (${s.wide.join(', ')})`);
      check(trouble.length === 0, `${size}: no error, no warning (${trouble.join(' | ')})`);
      await context.close();
  });

  // ---- The name, the hard way -------------------------------------------------------------------------------
  // Everything a player can do with the name field of the own row, and what the board looks like after each step.
  const OFFLINE = 'Connection lost. Your result is safe. Try again.', REMOVE_OFFLINE = 'Connection lost. Your name is still there. Try again.';
  const board = (page) => page.evaluate(() => {
    const list = document.querySelector('.play-board .today-rows'), rows = list ? [...list.querySelectorAll(':scope > .today-row')] : [], own = rows.filter((row) => row.matches('[data-you]'));
    const field = document.querySelector('.today-join .name-field'), error = document.querySelector('.today-join .name-error'), add = document.querySelector('.today-join .name-add');
    return { rows: rows.length, own: own.length, at: rows.indexOf(own[0]), text: own[0]?.innerText.replace(/\s+/g, ' ') ?? '', names: rows.map((row) => row.querySelector('.today-name b')?.textContent ?? ''),
      field: field ? { value: field.value, disabled: field.disabled, invalid: field.getAttribute('aria-invalid'), focused: document.activeElement === field, max: field.maxLength } : null,
      error: error ? { text: error.textContent, role: error.getAttribute('role'), shown: error.getBoundingClientRect().height > 0 } : null,
      add: add ? { text: add.textContent, disabled: add.disabled, busy: add.getAttribute('aria-busy') } : null,
      sent: window.__published, withdrawn: window.__withdrawn, other: window.__other, remembered: localStorage.getItem('countrivo_leaderboard_name'), flag: localStorage.getItem('countrivo_leaderboard_flag'),
      fits: document.documentElement.scrollWidth <= innerWidth, crowd: !!document.querySelector('.result-hero :is(.all-games, .score-dots)') };
  });
  const others = (state) => state.names.filter((_, index) => index !== state.at).join('|');
  /** Is this element what a finger would hit at its own middle, inside the window? */
  const reachable = (locator) => locator.evaluate((node) => { const r = node.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.top >= 0 && r.bottom <= innerHeight && !!top && (node === top || node.contains(top)); });

  await each([[PHONES[0]], [PHONES[3]], [WIDE[0]]], async (viewport) => {
    const size = `${viewport.width}x${viewport.height}, name`;
    const { context, page, trouble } = await open(viewport, fixture({ others: 8 }), { remembered: 'Previous Name' });
    const field = page.locator('.today-join .name-field'), add = page.locator('.today-join .name-add');
    await page.waitForFunction(() => document.querySelector('.today-join .name-field')?.value === 'Previous Name');
    const start = await board(page);
    check(start.sent.length === 0 && start.other.length === 0, `${size}: the name this browser remembers is offered in the field and never sent by itself (${JSON.stringify(start.sent)})`);
    check(!start.field.focused, `${size}: the result does not put the focus, and a phone's keyboard, into the field`);
    check(start.own === 1 && /\bYou\b/.test(start.text) && !/guest-/.test(start.text), `${size}: your row says You, not the made-up guest name (${start.text})`);
    check(start.field.max === 20, `${size}: a name has at most twenty letters`);

    // The server says no.
    await page.evaluate(() => { window.__answer = 'refuse'; });
    await field.fill('Ada Lovelace');
    await field.press('Enter');
    await page.locator('.today-join .name-error[role="alert"]').waitFor();
    const refused = await board(page);
    check(refused.error.text === REFUSAL && refused.error.shown, `${size}: a refused name shows the server's sentence under the field (${refused.error.text})`);
    check(refused.field.value === 'Ada Lovelace' && !refused.field.disabled && refused.field.invalid === 'true', `${size}: the refused name stays in the field, which is marked and can be typed in (${JSON.stringify(refused.field)})`);
    check(refused.field.focused, `${size}: the field has the focus again, so the name can be changed at once`);
    check(refused.own === 1 && refused.at === start.at && refused.rows === start.rows && others(refused) === others(start) && !/Ada/.test(refused.text), `${size}: a refused name changes no row of the board`);
    check(refused.remembered === '"Previous Name"', `${size}: a refused name is not remembered (${refused.remembered})`);
    check(await reachable(page.locator('.today-join .name-error')) || viewport.width >= 1024, `${size}: the sentence is in view, not under the next game`);
    check(refused.fits, `${size}: the sentence does not widen the page`);
    await page.screenshot({ path: `${out}/${viewport.width}x${viewport.height}-name-refused.png` });

    // Typing takes the sentence away; the request is lost.
    await field.press('End'); await page.keyboard.type('!'); await page.keyboard.press('Backspace');
    const typed = await board(page);
    check(typed.error.text === '' && typed.error.role === null && typed.field.invalid === null, `${size}: typing takes the sentence away again`);
    await page.evaluate(() => { window.__answer = 'offline'; });
    await add.click();
    await page.locator('.today-join .name-error[role="alert"]').waitFor();
    const lost = await board(page);
    check(lost.error.text === OFFLINE, `${size}: a lost request says that the result is safe (${lost.error.text})`);
    check(lost.field.value === 'Ada Lovelace' && lost.own === 1 && lost.at === start.at && lost.remembered === '"Previous Name"', `${size}: a lost request keeps the typed name and the row`);
    check(lost.sent.length === 2 && lost.sent.every((call) => call[0] === 7), `${size}: the second try is for the same result (${JSON.stringify(lost.sent)})`);

    // A slow answer: pressed three times, sent once.
    await page.evaluate(() => { window.__answer = 'ok'; window.__delay = 700; });
    await field.press('Enter');
    await page.waitForFunction(() => document.querySelector('.today-join .name-add')?.getAttribute('aria-busy') === 'true');
    const waiting = await board(page);
    check(waiting.add.text === 'Adding' && waiting.add.disabled && waiting.field.disabled, `${size}: while the name is out the button says so and neither it nor the field takes a press (${JSON.stringify(waiting.add)})`);
    await page.evaluate(() => { document.querySelector('.today-join .name-add').click(); document.querySelector('.today-join form').requestSubmit(); });
    await page.waitForFunction(() => !document.querySelector('.today-join'));
    const done = await board(page);
    check(done.sent.length === 3 && done.sent[2][0] === 7 && done.sent[2][1] === 'Ada Lovelace', `${size}: three presses during one answer send one name (${JSON.stringify(done.sent)})`);
    check(done.own === 1 && done.rows === start.rows && done.at === start.at && others(done) === others(start), `${size}: the name takes the place of the form in the same row: nobody is listed twice, nobody moves (${done.at} of ${done.rows}, before ${start.at} of ${start.rows})`);
    check(/Ada Lovelace/.test(done.text) && /\bYou\b/.test(done.text), `${size}: the row carries the name and still says that it is you (${done.text})`);
    check(done.remembered === '"Ada Lovelace"', `${size}: only an answered name is remembered (${done.remembered})`);
    check(done.crowd && done.fits, `${size}: the result keeps what it showed`);
    check(done.withdrawn.length === 0 && done.other.length === 0, `${size}: nothing else was asked of the server (${JSON.stringify(done.other)})`);
    check(trouble.length === 0, `${size}: no error, no warning (${trouble.join(' | ')})`);
    await context.close();
  });

  // A name of one letter, no name: the browser says so and nothing is sent.
  await each([[PHONES[0]]], async (viewport) => {
    const { context, page } = await open(viewport, fixture({ others: 8 }));
    const field = page.locator('.today-join .name-field');
    await field.click(); await page.keyboard.type('A'); await page.keyboard.press('Enter');
    await page.waitForTimeout(150);
    const short = await board(page);
    check(short.sent.length === 0 && short.field?.value === 'A' && await field.evaluate((node) => node.validity.tooShort), `a name of one letter is not sent (${JSON.stringify(short.sent)})`);
    await page.keyboard.press('Backspace'); await page.keyboard.press('Enter');
    await page.waitForTimeout(150);
    const empty = await board(page);
    check(empty.sent.length === 0 && empty.field?.value === '' && await field.evaluate((node) => node.validity.valueMissing), 'an empty field is not sent: the result is saved without a name anyway');
    await page.keyboard.type('Wolfeschlegelsteinhausenbergerdorff');
    check((await field.inputValue()).length === 20, 'the field stops at twenty letters');
    await context.close();
  });

  // Changing the name and taking it off: the sheet behind "Change my name".
  await each([[PHONES[0]], [WIDE[0]]], async (viewport) => {
    const size = `${viewport.width}x${viewport.height}, named`, phone = viewport.width < 1024;
    const { context, page, trouble } = await open(viewport, fixture({ others: 8, name: 'Ada' }));
    const change = page.getByRole('button', { name: 'Change my name', exact: true }), sheet = page.getByRole('dialog', { name: 'Your name on the boards', exact: true });
    const start = await board(page);
    check(start.field === null && /Ada/.test(start.text), `${size}: a named player sees the name, no field`);
    check(await change.evaluate((node) => node.getBoundingClientRect().height >= 44), `${size}: Change my name is a 44 px target`);
    await change.click(); await sheet.waitFor();
    const input = sheet.locator('.name-field');
    await page.waitForFunction(() => document.activeElement?.matches('.name-sheet .name-field'));
    check(await input.inputValue() === 'Ada', `${size}: the sheet starts with the public name and the focus in it`);
    check(await sheet.getByText('No account. Only your name and your flag are public', { exact: false }).isVisible(), `${size}: the sheet says what becomes public`);
    if (phone) check(await page.evaluate(() => { const bar = document.querySelector('.play-next').getBoundingClientRect(), top = document.elementFromPoint(bar.left + bar.width / 2, Math.min(innerHeight - 2, bar.top + bar.height / 2)); return !!top?.closest('.sheet-scrim'); }), `${size}: the open sheet lies over the next game, not under it`);
    check(await sheet.locator('button, input').evaluateAll((nodes) => nodes.every((node) => node.getBoundingClientRect().height >= 44)), `${size}: every control of the sheet is 44 px high`);
    await page.screenshot({ path: `${out}/${viewport.width}x${viewport.height}-name-sheet.png` });
    await page.keyboard.press('Escape'); await sheet.waitFor({ state: 'detached' });
    await change.click(); await sheet.waitFor();
    await input.fill('Never Sent');
    await sheet.getByRole('button', { name: 'Keep it', exact: true }).click(); await sheet.waitFor({ state: 'detached' });
    const kept = await board(page);
    check(kept.sent.length === 0 && kept.withdrawn.length === 0 && /Ada/.test(kept.text) && !/Never Sent/.test(kept.text), `${size}: Escape and Keep it close the sheet and send nothing, whatever was typed`);
    check(await change.evaluate((node) => document.activeElement === node), `${size}: the focus is back on Change my name`);

    // A new name: lost once, then answered.
    await change.click(); await sheet.waitFor();
    check(await input.inputValue() === 'Ada', `${size}: a sheet opened again starts with the public name, not with what was thrown away`);
    await input.fill('Bea');
    await page.evaluate(() => { window.__answer = 'offline'; });
    await sheet.getByRole('button', { name: 'Save', exact: true }).click();
    await sheet.getByRole('alert').waitFor();
    const lost = await board(page);
    check((await sheet.getByRole('alert').textContent()) === OFFLINE && await input.inputValue() === 'Bea' && /Ada/.test(lost.text), `${size}: a lost change stays open with the new name in the field, and the board still says Ada`);
    check(await input.evaluate((node) => document.activeElement === node), `${size}: the focus is back in the sheet's field after the lost change`);
    await page.evaluate(() => { window.__answer = 'ok'; });
    await sheet.getByRole('button', { name: 'Save', exact: true }).click(); await sheet.waitFor({ state: 'detached' });
    const renamed = await board(page);
    check(renamed.sent.length === 2 && renamed.sent[1][0] === 7 && renamed.sent[1][1] === 'Bea', `${size}: the change is sent for the same result (${JSON.stringify(renamed.sent)})`);
    check(/Bea/.test(renamed.text) && !/Ada/.test(renamed.text) && renamed.own === 1 && renamed.at === start.at && renamed.rows === start.rows && others(renamed) === others(start), `${size}: the same row carries the new name, nobody else moves (${renamed.text})`);

    // Taking the name off: lost once, then answered.
    await change.click(); await sheet.waitFor();
    await page.evaluate(() => { window.__answer = 'offline'; });
    await sheet.getByRole('button', { name: 'Remove my name', exact: true }).click();
    await sheet.getByRole('alert').waitFor();
    const stays = await board(page);
    check((await sheet.getByRole('alert').textContent()) === REMOVE_OFFLINE && /Bea/.test(stays.text), `${size}: a lost removal says that the name is still there, and it is`);
    await page.evaluate(() => { window.__answer = 'ok'; });
    await sheet.getByRole('button', { name: 'Remove my name', exact: true }).click(); await sheet.waitFor({ state: 'detached' });
    await page.locator('.today-join .name-field').waitFor();
    const removed = await board(page);
    check(removed.withdrawn.length === 2 && removed.withdrawn.every((id) => id === 7) && removed.sent.length === 2, `${size}: only the press on Remove takes the name off (${JSON.stringify(removed.withdrawn)})`);
    check(removed.own === 1 && removed.at === start.at && removed.rows === start.rows && /\bYou\b/.test(removed.text) && !/Bea|guest-/.test(removed.text) && removed.field !== null, `${size}: the row stands where it stood, says You and offers the field again (${removed.text})`);
    check(await change.count() === 0, `${size}: without a name there is nothing to change`);
    check(removed.fits && trouble.length === 0, `${size}: no overflow, no error, no warning (${trouble.join(' | ')})`);
    await context.close();
  });

  // The flag: chosen in a sheet, shown in the row, sent with the name and never before it.
  await each([[PHONES[0]], [WIDE[2]]], async (viewport) => {
    const size = `${viewport.width}x${viewport.height}, flag`;
    const { context, page, trouble } = await open(viewport, fixture({ others: 8 }));
    const ask = page.locator('.today-join').getByRole('button', { name: 'Choose your flag', exact: true });
    check(await ask.isVisible(), `${size}: no flag is chosen for the player: the button still asks`);
    await ask.click();
    const sheet = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: 'Your flag', exact: true }) }), search = sheet.locator('input[type=search]');
    await sheet.waitFor();
    await page.waitForFunction(() => document.activeElement?.matches('input[type=search]'));
    const total = await sheet.locator('.fp-az button.fp-row').count(), locked = await sheet.locator('.fp-az button.fp-row:disabled').count();
    check(total === 196 && locked === 1, `${size}: the list holds 196 countries from A to Z, one of them locked (${total}, ${locked} locked)`);
    check(await search.getAttribute('placeholder') === `Search ${total} countries`, `${size}: the search is focused and says how many countries it searches`);
    check(await sheet.getByRole('button', { name: 'Keep my flag private', exact: true }).getAttribute('aria-pressed') === 'true', `${size}: no flag is the default`);
    await search.fill('Cote d ivoire');
    check((await sheet.locator('.fp-row .fp-name').first().textContent()) === 'Ivory Coast', `${size}: the search knows other names of a country and ignores accents`);
    await search.fill('usa');
    check((await sheet.locator('.fp-row .fp-name').first().textContent()) === 'United States', `${size}: the search takes USA`);
    await search.fill('isr');
    const closed = sheet.locator('.fp-row', { hasText: 'Israel' }).first();
    check(await closed.isDisabled(), `${size}: a locked flag is listed and cannot be chosen`);
    await page.keyboard.press('Enter');
    check(await sheet.isVisible() && await ask.count() === 1, `${size}: Enter does not choose a locked flag`);
    await search.fill('xyzq');
    check(await sheet.getByText('No country matches ‘xyzq’.', { exact: true }).isVisible(), `${size}: a search without a match says so`);
    await search.fill('germ'); await page.keyboard.press('Enter');
    await sheet.waitFor({ state: 'detached' });
    const chosen = page.locator('.today-join').getByRole('button', { name: 'Flag: Germany', exact: true });
    check(await chosen.evaluate((node) => document.activeElement === node), `${size}: choosing closes the sheet and gives the focus back to the flag button`);
    check(await chosen.locator('img').evaluate((image) => new URL(image.currentSrc || image.src).pathname.startsWith('/clay-flags/de')), `${size}: the button shows the chosen flag`);
    let state = await board(page);
    check(state.sent.length === 0 && state.other.length === 0 && state.flag === null, `${size}: a flag alone sends nothing and is not remembered yet (${JSON.stringify(state.other)})`);
    await chosen.click(); await sheet.waitFor(); await page.keyboard.press('Escape'); await sheet.waitFor({ state: 'detached' });
    check(await chosen.isVisible(), `${size}: Escape closes the picker and keeps the flag`);
    await page.locator('.today-join .name-field').fill('Cy');
    await page.locator('.today-join .name-field').press('Enter');
    await page.waitForFunction(() => !document.querySelector('.today-join'));
    state = await board(page);
    check(state.sent.length === 1 && state.sent[0][1] === 'Cy' && state.sent[0][2] === 'DEU', `${size}: the flag goes out with the name (${JSON.stringify(state.sent)})`);
    check(await page.locator('.play-board .today-row[data-you] img').evaluateAll((images) => images.some((image) => new URL(image.currentSrc || image.src).pathname.startsWith('/clay-flags/de'))), `${size}: your row shows the flag beside the name`);
    check(state.flag === '"DEU"', `${size}: an answered flag is remembered for the next game (${state.flag})`);
    check(trouble.length === 0, `${size}: no error, no warning (${trouble.join(' | ')})`);
    await context.close();
  });

  // ---- The next game by keyboard, and the bar it stands in ---------------------------------------------------
  await each([...PHONES.slice(0, 2), WIDE[0], WIDE[3]].map((viewport) => [viewport]), async (viewport) => {
    const size = `${viewport.width}x${viewport.height}, keyboard`, phone = viewport.width < 1024;
    const { context, page } = await open(viewport, fixture({ others: 8 }));
    const want = await page.locator('.play-next').getAttribute('data-next');
    check(order.includes(want) && want !== SLUG, `${size}: the frame names the next game (${want})`);
    const bar = await page.evaluate(() => { const node = document.querySelector('.play-next'), s = getComputedStyle(node), r = node.getBoundingClientRect(); return { position: s.position, bottom: Math.round(r.bottom), vh: innerHeight, edge: s.boxShadow !== 'none' || parseFloat(s.borderTopWidth) > 0 }; });
    check(phone ? bar.position === 'sticky' && bar.bottom === bar.vh && bar.edge : bar.position !== 'sticky' && bar.position !== 'fixed', `${size}: ${phone ? 'the next game stands at the lower edge of a small window, with an edge of its own' : 'in a wide window the next game stands in the page, nothing floats'} (${JSON.stringify(bar)})`);
    await page.locator('.today-join .name-field').focus();
    if (phone) check(await reachable(page.locator('.today-join .name-field')), `${size}: the focused name field is not under the next game`);
    const path = [];
    let hit = null;
    for (let presses = 1; presses <= 14 && !hit; presses++) {
      await page.keyboard.press('Tab');
      const at = await page.evaluate(() => { const node = document.activeElement, r = node.getBoundingClientRect(), s = getComputedStyle(node), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { tag: node.tagName, cls: String(node.className).slice(0, 40), href: node.getAttribute('href'), next: !!node.closest('.play-next') && node.matches('a[href]'), shown: r.width > 0 && r.height > 0, inView: r.top >= 0 && r.bottom <= innerHeight, onTop: !!top && (node === top || node.contains(top) || top.contains(node)), ring: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2, height: Math.round(r.height) }; });
      path.push(at);
      if (at.next) hit = { ...at, presses };
    }
    check(!!hit, `${size}: Tab leads from the name field to the next game (${path.map((step) => `${step.tag}.${step.cls}`).join(' > ')})`);
    check(path.every((step) => step.shown && step.inView && step.onTop), `${size}: every stop on the way is in view and not covered (${path.filter((step) => !(step.shown && step.inView && step.onTop)).map((step) => `${step.tag}.${step.cls}`).join(', ')})`);
    check(path.every((step) => step.ring), `${size}: every stop shows a focus ring of at least 2 px (${path.filter((step) => !step.ring).map((step) => `${step.tag}.${step.cls}`).join(', ')})`);
    if (hit) {
      check(hit.presses <= 8, `${size}: the next game is at most eight presses of Tab from the name field (${hit.presses})`);
      check(hit.href === `/games/${want}` && hit.height >= 44, `${size}: the link leads to today's ${want} and is 44 px high (${hit.href}, ${hit.height})`);
      // The fixture has no second page: the request for it is the proof.
      const [asked] = await Promise.all([page.waitForRequest((request) => request.isNavigationRequest(), { timeout: 5000 }).catch(() => null), page.keyboard.press('Enter')]);
      check(!!asked && new URL(asked.url()).pathname === `/games/${want}`, `${size}: Enter opens it (${asked?.url()})`);
    }
    await context.close();
  });

  // In forced colours the bar keeps an edge and the field a border.
  await each([[PHONES[0]]], async (viewport) => {
    const { context, page } = await open(viewport, fixture({ others: 8 }), { forced: true });
    const seen = await page.evaluate(() => { const bar = getComputedStyle(document.querySelector('.play-next')), field = getComputedStyle(document.querySelector('.today-join .name-field'));
      return { bar: parseFloat(bar.borderTopWidth) > 0 && bar.borderTopStyle !== 'none' || bar.outlineStyle !== 'none', field: parseFloat(field.borderTopWidth) > 0 && field.borderTopStyle !== 'none' || field.outlineStyle !== 'none' }; });
    check(seen.bar, 'forced colours: the next game at the lower edge has a drawn edge, a shadow is not painted there');
    check(seen.field, 'forced colours: the name field has a drawn border');
    await context.close();
  });

  // ---- All games so far: the block under a result on a quiet day -----------------------------------------------
  await each([[PHONES[0], 'en', false], [PHONES[3], 'de', false], [WIDE[0], 'en', false], [PHONES[0], 'en', true], [WIDE[2], 'en', true]], async (viewport, locale, forced) => {
    const size = `${viewport.width}x${viewport.height}, all games${locale === 'de' ? ', German' : ''}${forced ? ', forced colours' : ''}`;
    const { context, page } = await open(viewport, fixture({ others: 1, locale }), { forced });
    if (viewport.width < 1024) await page.evaluate(() => document.querySelector('.result-hero').scrollIntoView({ block: 'start', behavior: 'instant' }));
    const b = await page.evaluate(() => {
      const block = document.querySelector('.result-hero .all-games'), line = block.querySelector('.all-games-line'), chart = block.querySelector('.all-games-chart'), bars = [...chart.querySelectorAll('i')], you = bars.filter((bar) => bar.matches('[data-you]'));
      const box = (node) => { const r = node.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; };
      const paint = (node) => getComputedStyle(node.querySelector('s')).backgroundColor, label = you[0]?.querySelector('b');
      return { count: document.querySelectorAll('.all-games').length, line: line.textContent, lineHeight: box(line).height, lineStyle: getComputedStyle(line).fontVariantNumeric, label: chart.getAttribute('aria-label'), role: chart.getAttribute('role'), bars: bars.length, you: you.length, at: bars.indexOf(you[0]),
        heights: bars.map((bar) => Math.round(box(bar.querySelector('s')).height)), widths: bars.map((bar) => box(bar.querySelector('s')).width), youPaint: you[0] ? paint(you[0]) : null, otherPaint: paint(bars.find((bar) => !bar.matches('[data-you]'))), ground: getComputedStyle(document.querySelector('.play-table')).backgroundColor,
        youOpacity: you[0] ? getComputedStyle(you[0].querySelector('s')).opacity : null, word: label?.textContent, wordBox: label ? box(label) : null, chartBox: box(chart), block: box(block), hero: box(document.querySelector('.result-hero')), ends: [...block.querySelectorAll('.all-games-ends span')].map((node) => node.textContent), vh: innerHeight, vw: innerWidth, fits: document.documentElement.scrollWidth <= innerWidth };
    });
    const words = locale === 'de' ? { line: 'Besser als 41 % von 812 Spielen an allen Tagen', you: 'Du', ends: ['Unter 240', '560 oder mehr'], label: 'Alle Ergebnisse von Unter 240 bis 560 oder mehr. Deins liegt in Spalte 5 von 10.' } : { line: 'Better than 41% of 812 games on all days', you: 'You', ends: ['Under 240', '560 or more'], label: 'All results from Under 240 to 560 or more. Yours is in column 5 of 10.' };
    check(b.count === 1, `${size}: the block is on the page once (${b.count})`);
    check(b.line === words.line && b.lineHeight <= 21 && /tabular-nums/.test(b.lineStyle), `${size}: it reads "${words.line}" on one line in tabular numerals ("${b.line}", ${b.lineHeight}px)`);
    check(b.role === 'img' && b.label === words.label, `${size}: the chart has its spoken sentence (${b.label})`);
    check(b.bars === 10 && b.you === 1 && b.at === 4 && b.word === words.you, `${size}: ten columns, one of them yours, marked "${words.you}" (${b.bars}, ${b.you}, column ${b.at + 1})`);
    check(b.widths.every((width) => width >= 4) && b.heights[4] === Math.max(...b.heights) && b.heights[0] < b.heights[2] && b.heights[2] < b.heights[4] && b.heights.every((height) => height >= 1), `${size}: every column is drawn and as tall as its share (${b.heights.join(', ')})`);
    check(b.youPaint !== b.otherPaint && b.youPaint !== b.ground && b.otherPaint !== b.ground && b.youOpacity === '1', `${size}: your column is painted in another colour than the rest, and both differ from the ground (${b.youPaint}, ${b.otherPaint}, ${b.ground})`);
    check(b.wordBox.left >= b.chartBox.left - 1 && b.wordBox.right <= b.chartBox.right + 1 && b.wordBox.bottom <= b.chartBox.bottom, `${size}: "${words.you}" stands inside the chart, over its column`);
    check(b.ends.join('|') === words.ends.join('|'), `${size}: both ends of the scale are named (${b.ends.join(', ')})`);
    check(b.block.height <= 110 && b.block.left >= b.hero.left - 1 && b.block.right <= b.hero.right + 1 && b.block.top >= 0 && b.block.bottom <= b.vh, `${size}: the block is compact (${Math.round(b.block.height)}px), inside the result and on the first screen`);
    check(b.fits, `${size}: nothing runs out sideways`);
    await page.screenshot({ path: `${out}/${viewport.width}x${viewport.height}-all-games${locale === 'de' ? '-de' : ''}${forced ? '-forced' : ''}.png` });
    await context.close();
  });

  // ---- A practice result, a name under review, a day whose board cannot be read ----------------------------------
  await each([[PHONES[0]], [WIDE[0]]], async (viewport) => {
    const size = `${viewport.width}x${viewport.height}, practice`;
    const { context, page, trouble } = await open(viewport, fixture({ others: 8, mode: 'practice' }), { remembered: 'Previous Name' });
    await page.waitForTimeout(200);
    const s = await page.evaluate(() => ({ forms: document.querySelectorAll('.play form, .play input, .play .today-join').length, own: document.querySelectorAll('.play .today-row[data-you]').length, text: document.querySelector('.play').innerText, sent: window.__published.length + window.__withdrawn.length, other: window.__other,
      again: [...document.querySelectorAll('.play-next button')].map((node) => ({ text: node.textContent, height: node.getBoundingClientRect().height, off: node.disabled, inView: node.getBoundingClientRect().bottom <= innerHeight })), daily: [...document.querySelectorAll('.play-next a[href]')].map((node) => node.getAttribute('href')), fits: document.documentElement.scrollWidth <= innerWidth }));
    check(s.forms === 0 && s.own === 0, `${size}: a practice result has no name field and no row on today's board (${s.forms} fields, ${s.own} rows)`);
    check(!/guest-/.test(s.text) && !/Previous Name/.test(s.text), `${size}: it shows neither a guest name nor the remembered one`);
    check(s.sent === 0, `${size}: nothing of a practice result is published`);
    check(s.again.length === 1 && s.again[0].text === 'One more' && s.again[0].height >= 44 && !s.again[0].off && s.again[0].inView, `${size}: One more is one 44 px button on the first screen (${JSON.stringify(s.again)})`);
    check(s.daily.length >= 1 && s.daily.every((href) => /^\/games\/[a-z-]+$/.test(href)), `${size}: a daily that is still open is offered beside it (${s.daily.join(', ')})`);
    check(s.fits && trouble.length === 0, `${size}: no overflow, no error, no warning (${trouble.join(' | ')})`);
    await page.screenshot({ path: `${out}/${viewport.width}x${viewport.height}-practice.png` });
    await context.close();
  });

  await each([[PHONES[0]], [WIDE[0]]], async (viewport) => {
    const size = `${viewport.width}x${viewport.height}`;
    {
      const { context, page, trouble } = await open(viewport, fixture({ others: 8, name: 'Ada', hidden: true }));
      const state = await board(page);
      const mark = await page.locator('.play-board .today-row[data-you]').evaluate((row) => ({ small: row.querySelector('.today-name small')?.textContent ?? '', medal: row.querySelectorAll('.rank-medal').length }));
      check(mark.small === 'name under review', `${size}: a name under review says so in your row (${mark.small})`);
      check(state.own === 1 && state.field === null, `${size}: under review the row stays and asks for no second name`);
      check(trouble.length === 0, `${size}, under review: no error, no warning (${trouble.join(' | ')})`);
      await page.screenshot({ path: `${out}/${size}-under-review.png` });
      await context.close();
    }
    {
      const { context, page, trouble } = await open(viewport, fixture({ others: 8, unread: true }));
      const s = await firstScreen(page, viewport.width < 1024);
      const text = await page.evaluate(() => ({ board: document.querySelector('.play-board').innerText.replace(/\s+/g, ' '), rows: document.querySelectorAll('.play-board .today-row').length, place: document.querySelector('.result-place')?.innerText ?? '', medals: document.querySelectorAll('.play-board .rank-medal, .result-hero .rank-medal').length }));
      check(text.board.includes('Today’s board cannot be read right now. Your result is safe.'), `${size}: a board that cannot be read says so and that the result is safe (${text.board.slice(0, 120)})`);
      check(text.rows === 0 && text.medals === 0 && !/\b(1st|2nd|3rd|\d+th|#\d+|place \d+)\b/i.test(`${text.place} ${text.board}`), `${size}: without the board nobody is promised a place (${text.place})`);
      check(inside(s.headline, s.vh) && inside(s.score, s.vh) && inside(s.go, s.vh), `${size}: the result and the next game are there all the same`);
      check(s.pageWidth <= s.vw && trouble.length === 0, `${size}, unread board: no overflow, no error, no warning (${trouble.join(' | ')})`);
      await page.screenshot({ path: `${out}/${size}-unread-board.png` });
      await context.close();
    }
  });

  // ---- The chain of nine beside the game: no result runs into the name of its game --------------------------------
  await each(WIDE.flatMap((viewport) => [[viewport, 'en'], [viewport, 'de']]), async (viewport, locale) => {
    const size = `${viewport.width}x${viewport.height}, chain${locale === 'de' ? ', German' : ''}`;
    const { context, page } = await open(viewport, fixture({ others: 8, locale, done: ['higher-or-lower', 'geo-wordle', 'pinpoint'] }));
    // The chain stands beside the game from 1200 px on; below that the frame has two columns and no chain.
    const shown = await page.locator('.play-chain').evaluate((node) => getComputedStyle(node).display !== 'none');
    check(shown === (viewport.width >= 1200), `${size}: the chain is ${viewport.width >= 1200 ? 'shown' : 'left out'} at this width`);
    if (!shown) { await context.close(); return; }
    const rows = await page.locator('.play-chain .chain-list > li').evaluateAll((items) => items.map((item) => {
      const name = item.querySelector('.chain-name'), side = item.querySelector('.chain-side'), link = item.querySelector('.chain-link');
      const range = document.createRange(); range.selectNodeContents(name.firstChild ?? name);
      const words = range.getBoundingClientRect(), value = side.getBoundingClientRect(), box = link.getBoundingClientRect();
      return { name: name.firstChild?.textContent ?? '', side: side.innerText.replace(/\s+/g, ' '), gap: Math.round(value.left - words.right), inside: value.right <= box.right + 1 && words.left >= box.left - 1, height: Math.round(box.height), cut: getComputedStyle(name).overflowX !== 'visible' && name.scrollWidth > name.clientWidth + 1 };
    }));
    check(rows.length === order.length, `${size}: the chain lists all nine games (${rows.length})`);
    const missed = rows.find((row) => /X\/6|not found|nicht gefunden/.test(row.side));
    check(!!missed, `${size}: the fixture has a game that was not found (${rows.map((row) => row.side).join(' | ')})`);
    check(rows.every((row) => row.gap >= 4 && row.inside && !row.cut), `${size}: every result stands clear of its game's name (${rows.filter((row) => !(row.gap >= 4 && row.inside && !row.cut)).map((row) => `${row.name} / ${row.side}: ${row.gap}px${row.inside ? '' : ', outside its row'}${row.cut ? ', name cut' : ''}`).join(', ')})`);
    check(rows.every((row) => row.height >= 44), `${size}: every row of the chain is a 44 px target`);
    if (viewport === WIDE[0]) await page.locator('.play-chain').screenshot({ path: `${out}/${viewport.width}x${viewport.height}-chain${locale === 'de' ? '-de' : ''}.png` });
    await context.close();
  });

  // ---- The ninth game of the day: the day is done -----------------------------------------------------------------
  await each([[PHONES[0], 'en'], [PHONES[3], 'de'], [WIDE[0], 'en'], [WIDE[3], 'de']], async (viewport, locale) => {
    const size = `${viewport.width}x${viewport.height}, day done${locale === 'de' ? ', German' : ''}`;
    const { context, page, trouble } = await open(viewport, fixture({ others: 8, locale, done: order.filter((slug) => slug !== SLUG) }));
    const s = await firstScreen(page, viewport.width < 1024);
    const d = await page.evaluate(() => { const card = document.querySelector('.play-next .day-done-card'); if (!card) return null;
      const box = (node) => { const r = node.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, height: r.height, shown: r.width > 0 && r.height > 0 }; };
      // The button carries a long and a short label; a narrow phone shows the short one, a screen reader hears the long one.
      const shares = [...document.querySelectorAll('.play button, .play a')].filter((node) => /^(Share your day|Deinen Tag teilen)/.test(node.textContent.trim()));
      return { title: card.querySelector('.next-game-copy > b').textContent, standing: card.querySelector('.next-game-copy > .num')?.textContent ?? '', marks: card.querySelectorAll('.day-marks i, .day-marks li, .day-marks span[data-on], .day-marks [data-on]').length,
        shares: shares.length, share: shares[0] ? { ...box(shares[0]), primary: shares[0].classList.contains('btn-primary'), inCard: card.contains(shares[0]) } : null, primaries: document.querySelectorAll('.play .btn-primary').length,
        // In the card, or as rows under the board where a low phone has no room for them in the docked card: shown once either way.
        more: [...document.querySelectorAll('.play .day-done-more a')].map((node) => [node.getAttribute('href'), Math.round(node.getBoundingClientRect().height)]).filter((link) => link[1] > 0), next: document.querySelectorAll('.play-next .next-game-card').length, text: card.innerText.replace(/\s+/g, ' '), vh: innerHeight }; });
    check(!!d, `${size}: after the ninth game the day-done card takes the place of the next game`);
    if (d) {
      check(d.title === (locale === 'de' ? 'Alle neun gespielt' : 'All nine played') && d.next === 0, `${size}: it says that all nine are played and offers no tenth (${d.title})`);
      check((locale === 'de' ? /^\d+\. von \d+ · [\d.]+ Punkte$/ : /^\d+(st|nd|rd|th) of \d+ · [\d,]+ points$/).test(d.standing), `${size}: it names the place of the day and its points (${d.standing})`);
      check(d.shares === 1 && d.share.inCard && d.share.primary && d.primaries === 1, `${size}: sharing the day is the one share and the one primary button of the screen (${d.shares} shares, ${d.primaries} primaries)`);
      check(d.share.shown && d.share.height >= 44 && d.share.top >= 0 && d.share.bottom <= d.vh, `${size}: the share button is a 44 px target on the first screen (${Math.round(d.share.top)} to ${Math.round(d.share.bottom)} of ${d.vh})`);
      check(d.more.map((link) => link[0]).join(' ') === `${locale === 'de' ? '/de' : ''}/weekly ${locale === 'de' ? '/de' : ''}/party ${locale === 'de' ? '/de' : ''}/practice` && d.more.every((link) => link[1] >= 44), `${size}: the place of the week, a party and practice are one 44 px link each (${JSON.stringify(d.more)})`);
      check(locale === 'de' ? /Neue Spiele in/.test(d.text) && !/New games|Share your day|Practice/.test(d.text) : /New games in/.test(d.text), `${size}: it counts down to the new games in the page's language (${d.text.slice(0, 140)})`);
    }
    check(inside(s.headline, s.vh) && inside(s.score, s.vh), `${size}: the result of the ninth game is on the first screen as well`);
    check(s.pageWidth <= s.vw && s.wide.length === 0 && trouble.length === 0, `${size}: no overflow, no error, no warning (${s.wide.join(', ')} ${trouble.join(' | ')})`);
    await page.screenshot({ path: `${out}/${viewport.width}x${viewport.height}-day-done${locale === 'de' ? '-de' : ''}.png` });
    await context.close();
  });
} finally { await browser.close(); }

if (failures.length) { console.error(`check-result-frame: ${failures.length} of ${checks} rules broken:\n${failures.map((line) => `  ${line}`).join('\n')}`); assert.fail(failures[0]); }
console.log(`check-result-frame: ${checks} checks passed at ${PHONES.length + WIDE.length} sizes; pictures in ${out}; no server, no database, nothing left the fixture.`);
