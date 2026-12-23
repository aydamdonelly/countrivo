// The sticky "Up next" bar under a finished daily: its rules in a real browser, with no server and no
// database. The real result components are bundled with esbuild (tsx's own dependency) and handed to
// headless Chrome through request interception, together with the stylesheets of the last local build.
// Every request is answered from disk here or aborted; server actions are replaced by recorders.
// Needs a production build (.next) and PLAYWRIGHT_MODULE.
// Run: PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs node scripts/check-next-dock.mjs
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import postcss from 'postcss';

const root = process.cwd();
const require = createRequire(import.meta.url);
if (!existsSync('.next/BUILD_ID')) throw new Error('Build first: this check reads the stylesheets of .next.');
if (!process.env.PLAYWRIGHT_MODULE) throw new Error('Set PLAYWRIGHT_MODULE to an installed playwright-core/index.mjs.');
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const esbuild = createRequire(require.resolve('tsx/package.json'))('esbuild');
const out = '.check-render/next-dock';
mkdirSync(out, { recursive: true });
const ORIGIN = 'https://countrivo-fixture.invalid';   // never resolved: every request is fulfilled below
const NOW = Date.UTC(2026, 11, 21, 16);
const order = JSON.parse(readFileSync('src/data/game-registry.json', 'utf8')).filter((game) => game.tier === 'main' && game.availableModes.includes('daily'));
const slugs = order.map((game) => game.slug);
const titleOf = Object.fromEntries(order.map((game) => [game.slug, game.title]));
let checks = 0;
function check(value, label) { assert(value, label); checks++; }

// 1. The fixture page: the play frame, the shared result screen and a stand-in for the name form.
const APP = `
import { useEffect, useState } from 'react';
import { ResultPanel } from '@/ui/result-panel';
import { PlayFrame } from '@/features/play/play-frame';
import { Sheet } from '@/ui/sheet';
import { UsageObserver } from '@/ui/usage-observer';
import { dailyProgress } from '@/features/play/daily-progress';
function Entry() {
  const [open, setOpen] = useState(false);
  return <div className="leaderboard-entry">
    <form className="join-panel" onSubmit={(event) => event.preventDefault()}><div className="join-row">
      <button type="button" className="join-flag" aria-label="Add a country flag" onClick={() => setOpen(true)}>Flag</button>
      <input className="join-name" aria-label="Your name on the board (optional)" maxLength={20} />
    </div></form>
    <ol>{Array.from({ length: 7 }, (_, index) => <li key={index} style={{ minHeight: 57 }}>Row {index + 1}</li>)}</ol>
    <Sheet open={open} onClose={() => setOpen(false)} labelledBy="fx-sheet"><h2 id="fx-sheet">Your flag</h2><input aria-label="Search countries" /></Sheet>
  </div>;
}
export function App({ slug, done, dailies, now }) {
  const title = dailies.find((daily) => daily.slug === slug).title;
  const progress = dailyProgress({ dailies, shotToday: done, dayScores: Object.fromEntries(done.map((item) => [item, '1'])), dateKey: '2026-12-21', activity: undefined }, slug, '3');
  useEffect(() => { window.__hydratedAt = performance.now(); }, []);
  return <><UsageObserver /><PlayFrame slug={slug} title={title} mode="daily"><div className="cv-js-game">
    <ResultPanel mode="daily" game={title} slug={slug} score="3" dateKey="2026-12-21" primaryAction={<Entry />} daily={{ ...progress, resetAt: now + 21600000, serverNow: now }}
      review={<details open><summary>Answers</summary>{Array.from({ length: 6 }, (_, index) => <p key={index} style={{ minHeight: 64 }}>Round {index + 1}</p>)}</details>} feedback={<p id="fx-last">Last line</p>} />
  </div></PlayFrame></>;
}`;
const STUBS = {
  'next/link': `import { createElement, forwardRef } from 'react';
    export default forwardRef(function Link({ href, prefetch, onNavigate, replace, scroll, children, onClick, ...rest }, ref) {
      return createElement('a', { ...rest, ref, href: String(href), onClick(event) { if (onClick) onClick(event); if (!event.defaultPrevented && onNavigate) { let stop = false; onNavigate({ preventDefault() { stop = true; } }); if (stop) event.preventDefault(); } } }, children);
    });
    export function useLinkStatus() { return { pending: false }; }`,
  'next/navigation': `export function usePathname() { return typeof location === 'undefined' ? globalThis.__fxPath : location.pathname; }`,
  'server-only': '',
};
const plugin = { name: 'fixture', setup(build) {
  build.onResolve({ filter: /^(next\/link|next\/navigation|server-only)$/ }, (args) => ({ path: args.path, namespace: 'stub' }));
  build.onLoad({ filter: /.*/, namespace: 'stub' }, (args) => ({ contents: STUBS[args.path], loader: 'js', resolveDir: root }));
  build.onLoad({ filter: /\.css$/ }, () => ({ contents: '', loader: 'js' }));
  build.onLoad({ filter: /[\\/]src[\\/]features[\\/]play[\\/]preload-game-host\.ts$/ }, () => ({ contents: 'export function preloadGameHost(slug) { if (typeof window !== "undefined") (window.__warm ??= []).push(slug); return Promise.resolve(); }', loader: 'js' }));
  // Server actions never run here: each export becomes a recorder that resolves to false.
  build.onLoad({ filter: /[\\/]src[\\/]app[\\/]actions[\\/][^\\/]+\.ts$/ }, (args) => ({ loader: 'js', contents: [...readFileSync(args.path, 'utf8').matchAll(/export\s+(?:async\s+)?function\s+(\w+)/g)].map((match) => `export async function ${match[1]}() { return false; }`).join('\n') }));
} };
async function bundle(entry, options) {
  const result = await esbuild.build({ stdin: { contents: APP + entry, loader: 'jsx', resolveDir: root, sourcefile: 'next-dock-fixture.jsx' }, bundle: true, write: false, plugins: [plugin], alias: { '@': path.join(root, 'src') },
    jsx: 'automatic', define: { 'process.env.NODE_ENV': '"development"' }, logLevel: 'error', ...options });
  return result.outputFiles[0].text;
}
const client = await bundle(`\nimport { hydrateRoot } from 'react-dom/client';\nwindow.__recoverable = [];\nhydrateRoot(document.getElementById('root'), <App {...JSON.parse(document.getElementById('fx').textContent)} />, { onRecoverableError(error) { window.__recoverable.push(String(error)); } });`, { platform: 'browser', format: 'iife' });
const serverCode = await bundle(`\nimport { renderToString } from 'react-dom/server';\nexport function render(props, pathname) { globalThis.__fxPath = pathname; return renderToString(<App {...props} />); }`, { platform: 'node', format: 'cjs' });
const server = { exports: {} };
new Function('module', 'exports', 'require', serverCode)(server, server.exports, require);

// 2. The stylesheets the play route really loads, in order, from the build's own manifest.
globalThis.__RSC_MANIFEST = {};
new Function(readFileSync('.next/server/app/(play)/games/[slug]/play/page_client-reference-manifest.js', 'utf8'))();
const sheets = Object.entries(Object.values(globalThis.__RSC_MANIFEST)[0].entryCSSFiles).find(([key]) => key.endsWith('/play/page'))[1].map((entry) => entry.path);
if (!sheets.some((sheet) => readFileSync(path.join('.next', sheet), 'utf8').includes('.next-dock'))) throw new Error('This build has no .next-dock rules: build again after changing src/ui/daily-next.css.');
const fontClass = sheets.map((sheet) => readFileSync(path.join('.next', sheet), 'utf8').match(/\.([\w-]+__variable)\{--font-erode/)?.[1]).find(Boolean) ?? '';
const isLegacy = (rule) => rule.type === 'atrule' && rule.name === 'supports' && rule.params.replace(/\s/g, '') === 'not(color:color-mix(insrgb,red,blue))';
function legacyOnly(css) { const copies = postcss.parse(css).nodes.filter(isLegacy); return copies.length ? copies.flatMap((rule) => rule.nodes.map((node) => node.toString())).join('\n') : css; }
function modernOnly(css) { const sheet = postcss.parse(css); sheet.nodes.filter(isLegacy).forEach((rule) => rule.remove()); return sheet.toString(); }
/** The media conditions (spaces removed) under which the built CSS hides the bar and reserves its room. */
function barConditions(css) {
  const hide = new Set(), room = new Set();
  postcss.parse(css).walkDecls((decl) => {
    const rule = decl.parent, media = rule.parent?.type === 'atrule' && rule.parent.name === 'media' ? rule.parent.params.replace(/\s+/g, '') : '';
    if (rule.type !== 'rule' || !rule.selector.includes('next-dock')) return;
    if (decl.prop === 'display' && decl.value === 'none') hide.add(media);
    if (decl.prop === 'padding-bottom' || decl.prop === 'scroll-padding-bottom') room.add(media);
  });
  return { hide: [...hide], room: [...room] };
}
function html(slug, done, scripts) {
  const props = { slug, done, now: NOW, dailies: order.map((game) => ({ slug: game.slug, title: game.title })) };
  return `<!doctype html><html lang="en" class="${fontClass}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>fixture</title>${sheets.map((sheet) => `<link rel="stylesheet" href="/_next/${sheet}">`).join('')}</head>`
    + `<body><div id="root">${server.exports.render(props, `/games/${slug}/play`)}</div><script id="fx" type="application/json">${JSON.stringify(props).replace(/</g, '\\u003c')}</script>${scripts ? '<script src="/fx/client.js"></script>' : ''}</body></html>`;
}

const INIT = `window.__tl = []; window.__cls = [];
  document.addEventListener('DOMContentLoaded', () => { const dock = document.querySelector('.next-dock'); if (dock) new MutationObserver(() => window.__tl.push({ t: performance.now(), shown: dock.hasAttribute('data-shown') })).observe(dock, { attributes: true }); });
  try { new PerformanceObserver((list) => window.__cls.push(...list.getEntries().map((entry) => entry.value))).observe({ type: 'layout-shift', buffered: true }); } catch {}`;
const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
async function open(viewport, { slug = 'geo-wordle', done = [], reduced = false, legacy = false, scripts = true, forced = false } = {}) {
  const phone = viewport.width < 1024;
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2, isMobile: phone, hasTouch: phone, reducedMotion: reduced ? 'reduce' : 'no-preference', forcedColors: forced ? 'active' : 'none', javaScriptEnabled: scripts });
  await context.addInitScript(INIT);
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const trouble = [];
  page.on('console', (message) => { if (message.type() === 'error' || message.type() === 'warning') trouble.push(message.text().slice(0, 200)); });
  page.on('pageerror', (error) => trouble.push(error.message));
  await page.route('**/*', (route) => {
    const request = route.request(), url = new URL(request.url());
    if (request.method() !== 'GET' || url.origin !== ORIGIN) { trouble.push(`left the fixture: ${request.method()} ${url.origin}${url.pathname}`); return route.abort('blockedbyclient'); }
    const play = url.pathname.match(/^\/games\/([a-z-]+)\/play$/);
    if (play && url.searchParams.has('fx')) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html(play[1], (url.searchParams.get('done') ?? '').split(',').filter(Boolean), scripts) });
    if (play) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: `<!doctype html><title>arrived</title><p id="arrived">${play[1]}</p>` });
    if (url.pathname === '/fx/client.js') return route.fulfill({ status: 200, contentType: 'text/javascript', body: client });
    const file = url.pathname.startsWith('/_next/static/') ? path.join('.next', decodeURIComponent(url.pathname.slice(7))) : path.join('public', decodeURIComponent(url.pathname));
    if (!path.resolve(file).startsWith(root) || !existsSync(file) || !statSync(file).isFile()) return route.fulfill({ status: 404, body: '' });
    if (file.endsWith('.css')) return route.fulfill({ status: 200, contentType: 'text/css', body: legacy ? legacyOnly(readFileSync(file, 'utf8')) : readFileSync(file, 'utf8') });
    return route.fulfill({ path: file });
  });
  await page.goto(`${ORIGIN}/games/${slug}/play?mode=daily&fx=1${done.length ? `&done=${done.join(',')}` : ''}`, { waitUntil: 'load' });
  if (scripts) {
    await page.waitForFunction(() => window.__hydratedAt !== undefined);
    // React reports a server and client mismatch it had to repair here, not in the console.
    const repaired = await page.evaluate(() => window.__recoverable);
    check(repaired.length === 0, `${viewport.width}x${viewport.height} ${slug}: the server HTML hydrates as it is (${repaired.join(' | ').slice(0, 200)})`);
  }
  return { context, page, trouble };
}
const state = (page) => page.evaluate(() => {
  const dock = document.querySelector('.next-dock'), inline = document.querySelector('.daily-result-next > a.next-card');
  const style = dock ? getComputedStyle(dock) : null, box = dock?.getBoundingClientRect(), card = inline?.getBoundingClientRect();
  const visible = card ? Math.max(0, Math.min(card.bottom, innerHeight - (box?.height ?? 0)) - Math.max(card.top, 0)) : 0;
  const active = document.activeElement;
  return { has: !!dock, shown: !!dock?.hasAttribute('data-shown'), cut: !!dock?.hasAttribute('data-cut'), visibility: style?.visibility, display: style?.display, transform: style?.transform, transition: style?.transitionProperty, z: Number(style?.zIndex),
    top: box?.top, bottom: box?.bottom, height: box?.height, ratio: card ? visible / card.height : 0, visiblePx: visible, vh: innerHeight, vw: innerWidth, pageHeight: document.documentElement.scrollHeight, pageWidth: document.documentElement.scrollWidth,
    room: getComputedStyle(document.body).paddingBottom, attribute: document.documentElement.hasAttribute('data-next-dock'), focus: active?.closest('.next-dock') ? 'bar' : active === inline ? 'inline' : active?.tagName };
});
const rest = (page, ms = 380) => page.waitForTimeout(ms);
/** Resolves the moment the bar is marked as cut; with no transition its computed style is already final then. */
const cut = async (page) => { await page.waitForFunction(() => document.querySelector('.next-dock').hasAttribute('data-cut')); return state(page); };
const toInline = (page) => page.evaluate(() => document.querySelector('.daily-result-next > a.next-card').scrollIntoView({ block: 'center' }));
const top = (page) => page.evaluate(() => scrollTo(0, 0));

async function phone(viewport, options = {}) {
  const label = `${viewport.width}x${viewport.height}${options.reduced ? ' reduced motion' : ''}${options.legacy ? ' legacy CSS' : ''}`;
  const { context, page, trouble } = await open(viewport, options);
  const shot = (step) => page.screenshot({ path: `${out}/${label.replace(/ /g, '-')}-${step}.png` });
  // First frames: in the DOM, hidden, room already reserved, one link repeated.
  let s = await state(page);
  check(s.has && !s.shown && !s.cut && s.visibility === 'hidden', `${label}: hidden right after hydration`);
  check(s.transform === (options.reduced ? 'none' : 'matrix(1, 0, 0, 1, 0, 84)'), `${label}: at rest ${options.reduced ? 'in place and invisible' : 'one bar height down'} (${s.transform})`);
  check(s.room === '84px' && s.attribute, `${label}: 84 px are reserved under the page from the start (${s.room})`);
  const pair = await page.evaluate(() => { const inline = document.querySelector('.daily-result-next > a.next-card'), bar = document.querySelector('.daily-result-next > .next-dock > a.next-card'); bar.focus(); const focused = document.activeElement === bar;
    return { bars: document.querySelectorAll('.next-dock').length, adjacent: inline.nextElementSibling === bar.parentElement, href: [inline.getAttribute('href'), bar.getAttribute('href')], name: [inline.getAttribute('aria-label'), bar.getAttribute('aria-label')], copy: [inline.querySelector('.next-copy').textContent, bar.querySelector('.next-copy').textContent], focused, warmed: window.__warm ?? [] }; });
  check(pair.bars === 1 && pair.adjacent && pair.href[0] === pair.href[1] && pair.name[0] === pair.name[1] && pair.copy[0] === pair.copy[1], `${label}: one bar right after the inline card with the same link, name and copy`);
  check(!pair.focused, `${label}: the hidden bar's link cannot take focus`);
  check(pair.warmed.length === 1, `${label}: the next game's host is warmed once, by the inline card (${pair.warmed})`);
  const pageHeight = s.pageHeight;
  // Arrival about 900 ms after the result is on screen, without moving anything.
  await page.waitForFunction(() => window.__tl.some((entry) => entry.shown));
  const after = await page.evaluate(() => Math.round(window.__tl.find((entry) => entry.shown).t - window.__hydratedAt));
  check(after >= 850 && after <= 1500, `${label}: shown ${after} ms after hydration`);
  await rest(page);
  s = await state(page);
  check(s.shown && s.visibility === 'visible' && Math.abs(s.bottom - s.vh) < 0.5 && Math.abs(s.height - 84) < 0.5 && s.z === 40, `${label}: visible, flush with the bottom edge, 84 px high, z 40`);
  check(s.pageHeight === pageHeight && s.pageWidth <= s.vw, `${label}: the page keeps its size and does not overflow sideways`);
  check((await page.evaluate(() => window.__cls)).length === 0, `${label}: no layout shift`);
  const bar = await page.evaluate(() => { const size = (selector) => { const box = document.querySelector(`.next-dock ${selector}`).getBoundingClientRect(); return [Math.round(box.width), Math.round(box.height)]; }; const cut = (selector) => { const node = document.querySelector(`.next-dock ${selector}`); return node.scrollWidth > node.clientWidth; };
    return { card: size('.next-card'), go: size('.next-go'), plate: size('.next-plate'), cut: cut('.next-copy b') || cut('.next-copy span'), kicker: document.querySelector('.next-dock small').textContent }; });
  check(bar.card[1] === 64 && bar.go.join() === '44,44' && bar.plate.join() === '44,44' && !bar.cut && bar.kicker === 'Up next', `${label}: card 64 high, plate and arrow 44, copy not cut (${JSON.stringify(bar)})`);
  await shot('1-bar');
  // A pending tap: "Opening" takes the kicker's place inside the kicker's own box, so neither card, the bar
  // nor the page changes size. The attribute is set by hand; the stubbed link never reports a pending state.
  for (const [name, selector] of [['bar', '.next-dock > a.next-card'], ['inline', '.daily-result-next > a.next-card']]) {
    const read = () => page.evaluate((target) => { const card = document.querySelector(target), kicker = card.querySelector('.next-copy small'), swapped = getComputedStyle(kicker, '::after');
      return { sizes: [card.offsetHeight, kicker.offsetHeight, document.querySelector('.next-dock').offsetHeight, document.documentElement.scrollHeight].join(), kicker: getComputedStyle(kicker).visibility, content: swapped.content, swap: swapped.visibility, at: swapped.position }; }, selector);
    // Read a moment after the change: with reduced motion the base styles give every property a 0.01 ms transition.
    const mark = async (on) => { await page.evaluate(([target, value]) => document.querySelector(target).querySelector(':scope > .navigation-status').toggleAttribute('data-pending', value), [selector, on]); await rest(page, 60); };
    const before = await read();
    await mark(true);
    const during = await read();
    if (name === 'bar') await shot('1-bar-pending');
    await mark(false);
    const after = await read();
    check(before.content === 'none' && before.kicker === 'visible' && after.content === 'none' && after.kicker === 'visible', `${label}: at rest the ${name} card's kicker shows its own words (${before.content}, ${before.kicker})`);
    check(during.sizes === before.sizes && after.sizes === before.sizes, `${label}: a pending tap changes no size on the ${name} card (card, kicker, bar, page: ${before.sizes} at rest, ${during.sizes} pending)`);
    // The legacy copy has no :has() rule, so there the kicker simply stays as it is.
    check(options.legacy ? during.content === 'none' && during.kicker === 'visible' : during.content === '"Opening"' && during.swap === 'visible' && during.at === 'absolute' && during.kicker === 'hidden',
      `${label}: while pending the ${name} card's kicker ${options.legacy ? 'stays' : 'reads "Opening" over its hidden words'} (${during.content}, ${during.kicker})`);
  }
  // Scrolling: shown exactly while less than half of the inline card is visible above the strip.
  const span = await page.evaluate(() => { const box = document.querySelector('.daily-result-next > a.next-card').getBoundingClientRect(); return { top: box.top + scrollY, bottom: box.bottom + scrollY, max: document.documentElement.scrollHeight - innerHeight }; });
  for (let y = Math.max(0, Math.round(span.top - viewport.height - 30)); y <= Math.min(span.max, Math.round(span.bottom + 30)); y += 40) {
    await page.evaluate((value) => scrollTo(0, value), y);
    await rest(page, 330);
    s = await state(page);
    if (Math.abs(s.ratio - 0.5) > 0.04) check(s.shown === (s.ratio < 0.5) && s.visibility === (s.shown ? 'visible' : 'hidden'), `${label}: at scroll ${y} (${Math.round(s.ratio * 100)} % of the inline card visible) the bar is ${s.ratio < 0.5 ? 'shown' : 'hidden'}`);
    check(s.shown || s.visiblePx >= 44, `${label}: at scroll ${y} one of the two is a 44 px target`);
  }
  await toInline(page); await rest(page);
  check(!(await state(page)).shown, `${label}: hidden while the inline card is on screen`);
  await shot('2-inline');
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await rest(page);
  s = await state(page);
  const last = await page.evaluate(() => document.querySelector('#fx-last').getBoundingClientRect().bottom);
  check(s.shown ? last <= s.top + 0.5 : s.ratio >= 0.5, `${label}: at the end of the page nothing is covered`);
  await shot('3-end');
  // Typing: gone at once, back afterwards, also when the focused field disappears.
  await top(page); await rest(page);
  check((await state(page)).shown, `${label}: shown at the top`);
  await page.evaluate(() => document.querySelector('.join-panel .join-name').focus({ preventScroll: true }));
  s = await cut(page);
  check(!s.shown && s.visibility === 'hidden' && s.transition === 'none', `${label}: gone without a slide as soon as the name field has focus (${s.visibility}, ${s.transition})`);
  await page.evaluate(() => document.activeElement.blur()); await rest(page);
  check((await state(page)).shown, `${label}: back after the field loses focus`);
  // A sheet and the help panel.
  await page.locator('.join-flag').click(); await page.locator('.sheet').waitFor();
  s = await cut(page);
  const layers = await page.evaluate(() => [Number(getComputedStyle(document.querySelector('.sheet-scrim')).zIndex), Number(getComputedStyle(document.querySelector('.sheet')).zIndex)]);
  check(s.visibility === 'hidden' && s.z < layers[0] && layers[0] < layers[1], `${label}: gone while a sheet is open, and stacked under it (${s.visibility}, ${s.z} < ${layers})`);
  await page.keyboard.press('Escape'); await page.locator('.sheet').waitFor({ state: 'detached' }); await rest(page);
  s = await state(page);
  check(!s.cut && s.shown === (s.ratio < 0.5), `${label}: follows the scroll rule again after the sheet closes`);
  await top(page); await rest(page);
  await page.locator('.game-help-trigger').click(); await page.waitForFunction(() => !!document.querySelector('[data-game-help-open="true"]'));
  check((await cut(page)).visibility === 'hidden', `${label}: gone while the help panel is open`);
  await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('[data-game-help-open="true"]')); await rest(page);
  check((await state(page)).shown, `${label}: back after the help panel closes`);
  // Keyboard focus follows the bar to the inline card.
  await page.evaluate(() => document.querySelector('.next-dock a').focus());
  check((await state(page)).focus === 'bar', `${label}: the visible bar's link takes focus`);
  await toInline(page); await rest(page);
  s = await state(page);
  check(!s.shown && s.focus === 'inline', `${label}: when the bar leaves, focus moves to the inline card`);
  await page.evaluate(() => document.activeElement.blur());
  // The tap, and what the usage queue holds afterwards.
  await top(page); await rest(page);
  await page.locator('.next-dock a').click(); await page.locator('#arrived').waitFor();
  const arrived = await page.locator('#arrived').textContent();
  const queue = await page.evaluate(() => JSON.parse(sessionStorage.getItem('cv_usage_queue') ?? '[]'));
  const control = queue.filter((event) => event.event === 'game_control');
  check(control.length === 1 && control[0].action === 'next' && control[0].source === 'result' && control[0].targetGame === arrived && control[0].game === 'geo-wordle', `${label}: the tap is one game_control "next" with the target game`);
  check(queue.filter((event) => event.event === 'navigation' && event.source === 'result' && event.target === 'play' && event.targetGame === arrived).length === 1 && queue.filter((event) => event.event === 'game_switch').length === 1, `${label}: navigation and game_switch are recorded once, as for the inline card`);
  check(trouble.length === 0, `${label}: no error, no warning, nothing left the fixture (${trouble.join(' | ')})`);
  await context.close();
  console.log(`${label}: bar rules hold`);
}

try {
  check(html('geo-wordle', [], false).match(/<div class="next-dock"[^>]*>/)?.[0] === '<div class="next-dock">', 'The server HTML holds the bar without a state attribute');
  // The room is reserved under exactly the condition that displays the bar: the negation of the one that hides it.
  // "max-width: 1023px" would leave the widths between 1023 and 1024 px (a zoomed or split window) with a bar and no room.
  { const built = sheets.map((sheet) => readFileSync(path.join('.next', sheet), 'utf8')).join('\n');
    for (const [name, css] of [['modern', modernOnly(built)], ['legacy', legacyOnly(built)]]) {
      const { hide, room } = barConditions(css);
      check(hide.length === 1 && hide[0] === '(min-width:1024px)' && room.length === 1 && room[0] === `notalland${hide[0]}`, `Built ${name} CSS: the bar is hidden under ${hide.join(' | ')} and its room reserved under the exact negation (${room.join(' | ')})`);
    } }
  for (const viewport of [{ width: 375, height: 667 }, { width: 390, height: 844 }, { width: 320, height: 568 }, { width: 768, height: 1024 }]) await phone(viewport);
  await phone({ width: 375, height: 667 }, { reduced: true });
  await phone({ width: 375, height: 667 }, { legacy: true });

  // A focused field that is removed from the page (the name form after saving) fires no focusout.
  { const { context, page } = await open({ width: 375, height: 667 });
    await page.waitForFunction(() => window.__tl.some((entry) => entry.shown)); await rest(page);
    await page.evaluate(() => document.querySelector('.join-panel .join-name').focus({ preventScroll: true }));
    check((await cut(page)).visibility === 'hidden', 'Removed field: the bar is gone while it has focus');
    await page.evaluate(() => document.querySelector('.join-panel .join-name').remove()); await rest(page);
    check((await state(page)).shown, 'Removed field: the bar returns although no focusout fired');
    await context.close(); }

  // Keyboard focus never lands under the bar: a control inside the covered strip is scrolled clear.
  for (const legacy of [false, true]) {
    const { context, page } = await open({ width: 375, height: 667 }, { legacy });
    await page.waitForFunction(() => window.__tl.some((entry) => entry.shown)); await rest(page);
    const flag = await page.evaluate(() => document.querySelector('.join-flag').getBoundingClientRect().bottom);
    await page.setViewportSize({ width: 375, height: Math.round(flag) + 9 }); await rest(page);
    const covered = () => page.evaluate(() => { const box = document.querySelector('.join-flag').getBoundingClientRect(), dock = document.querySelector('.next-dock'); return dock.hasAttribute('data-shown') ? Math.max(0, Math.min(box.bottom, innerHeight) - Math.max(box.top, dock.getBoundingClientRect().top)) : -1; });
    const before = await covered();
    check(before >= 44, `Focus${legacy ? ', legacy CSS' : ''}: the flag button starts under the bar (${before} px covered)`);
    await page.evaluate(() => document.querySelector('.join-flag').focus()); await rest(page);
    const after = await covered();
    check(after === 0 && await page.evaluate(() => document.activeElement === document.querySelector('.join-flag')), `Focus${legacy ? ', legacy CSS' : ''}: taking focus scrolls it clear of the bar (${after} px covered)`);
    await context.close();
  }

  // Without scripts the bar never shows; the room is still reserved by :has().
  { const { context, page } = await open({ width: 375, height: 667 }, { scripts: false });
    await page.waitForTimeout(1300);
    const s = await state(page);
    check(s.has && s.visibility === 'hidden' && s.room === '84px' && !s.attribute, 'Without scripts: hidden, room reserved in the first HTML');
    await context.close(); }

  // Forced colours drop the hairline (a shadow) and both backgrounds: borders mark the bar and its card, and no size changes.
  for (const viewport of [{ width: 320, height: 568 }, { width: 375, height: 667 }, { width: 390, height: 844 }]) {
    const frames = [];
    for (const forced of [false, true]) {
      const { context, page, trouble } = await open(viewport, { forced });
      await page.waitForFunction(() => window.__tl.some((entry) => entry.shown)); await rest(page);
      frames.push(await page.evaluate(() => { const dock = document.querySelector('.next-dock'), card = dock.querySelector('a.next-card'), title = dock.querySelector('.next-copy b'), line = dock.querySelector('.next-copy span');
        const edges = (node) => ['Top', 'Right', 'Bottom', 'Left'].map((side) => `${getComputedStyle(node)[`border${side}Style`]} ${getComputedStyle(node)[`border${side}Width`]}`);
        return { media: matchMedia('(forced-colors: active)').matches, dock: dock.offsetHeight, card: card.offsetHeight, copy: dock.querySelector('.next-copy').getBoundingClientRect().width, cut: title.scrollWidth > title.clientWidth || line.scrollWidth > line.clientWidth,
          room: getComputedStyle(document.body).paddingBottom, dockEdge: edges(dock)[0], cardEdges: edges(card).join() }; }));
      if (forced) await page.screenshot({ path: `${out}/${viewport.width}x${viewport.height}-forced-colours.png` });
      check(trouble.length === 0, `${viewport.width}x${viewport.height}${forced ? ' forced colours' : ''}: no error, no warning (${trouble.join(' | ')})`);
      await context.close();
    }
    const [plain, forced] = frames, size = `${viewport.width}x${viewport.height}`;
    check(!plain.media && forced.media, `${size}: the second frame really runs in forced colours`);
    check([plain.dockEdge, ...plain.cardEdges.split(',')].every((edge) => edge.endsWith(' 0px')), `${size}: no border on the bar or its card outside forced colours (${plain.dockEdge}; ${plain.cardEdges})`);
    check(forced.dockEdge === 'solid 1px' && forced.cardEdges === Array(4).fill('solid 1px').join(), `${size} forced colours: a 1 px line on top of the bar and around its card (${forced.dockEdge}; ${forced.cardEdges})`);
    check(forced.dock === 84 && forced.card === 64 && plain.dock === 84 && plain.card === 64 && forced.copy === plain.copy && !forced.cut && forced.room === '84px', `${size} forced colours: bar 84, card 64, copy as wide as without them and not cut (${JSON.stringify(forced)} against ${JSON.stringify(plain)})`);
    console.log(`${size} forced colours: borders drawn, sizes kept`);
  }

  // One pixel under the breakpoint the bar is displayed, shown and has its room.
  { const { context, page } = await open({ width: 1023, height: 768 });
    await page.waitForFunction(() => window.__tl.some((entry) => entry.shown)); await rest(page);
    const s = await state(page);
    check(s.display === 'flex' && s.shown && s.visibility === 'visible' && Math.abs(s.height - 84) < 0.5 && s.room === '84px', `1023x768: displayed, shown, 84 px reserved (${s.display}, ${s.visibility}, ${s.room})`);
    await context.close(); }

  // 1024 and wider: not displayed, no room, never shown.
  for (const viewport of [{ width: 1280, height: 900 }, { width: 1024, height: 768 }]) {
    const { context, page, trouble } = await open(viewport);
    await page.waitForTimeout(1500);
    let s = await state(page);
    check(s.has && s.display === 'none' && s.room === '0px', `${viewport.width}x${viewport.height}: not displayed, no reserved room`);
    check(await page.evaluate(() => !document.querySelector('.next-dock a').checkVisibility() && !!document.querySelector('.daily-result-next > a.next-card').checkVisibility()), `${viewport.width}x${viewport.height}: only the inline card is a visible primary`);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await rest(page);
    s = await state(page);
    check(s.display === 'none' && trouble.length === 0, `${viewport.width}x${viewport.height}: still not displayed at the end of the page (${trouble.join(' | ')})`);
    await top(page);
    await page.screenshot({ path: `${out}/${viewport.width}x${viewport.height}-1-no-bar.png` });
    await context.close();
    console.log(`${viewport.width}x${viewport.height}: no bar`);
  }

  // The order: every game hands over to its successor, finished games are skipped, the last one wraps.
  for (const width of [320, 360, 375, 390]) {
    for (const [index, slug] of slugs.entries()) {
      const next = slugs[(index + 1) % slugs.length];
      const { context, page } = await open({ width, height: 667 }, { slug });
      await page.waitForFunction(() => window.__tl.some((entry) => entry.shown)); await rest(page);
      const bar = await page.evaluate(() => { const dock = document.querySelector('.next-dock'), title = dock.querySelector('.next-copy b'), line = dock.querySelector('.next-copy span'); return { href: dock.querySelector('a').getAttribute('href'), name: dock.querySelector('a').getAttribute('aria-label'), title: title.textContent, line: line.textContent, inline: document.querySelector('.daily-result-next > a.next-card .next-copy span').textContent, cut: title.scrollWidth > title.clientWidth || line.scrollWidth > line.clientWidth, plate: dock.querySelector('.next-plate').dataset.game }; });
      check(bar.href === `/games/${next}/play?mode=daily` && bar.name === `Play next: ${titleOf[next]}` && bar.title === titleOf[next] && bar.plate === next, `${width}: after ${slug} the bar offers ${next}`);
      check(bar.line === bar.inline && / · /.test(bar.line) && !bar.cut, `${width}: "${bar.title}" and "${bar.line}" fit`);
      if (width === 375) await page.locator('.next-dock').screenshot({ path: `${out}/bar-${next}.png` });
      await context.close();
    }
  }
  for (const [slug, done, next] of [['geo-wordle', ['higher-or-lower', 'pinpoint'], 'stat-guesser'], ['flag-quiz', ['country-draft', 'blind-pick'], 'geo-wordle'], ['stat-guesser', slugs.filter((item) => item !== 'stat-guesser' && item !== 'pinpoint'), 'pinpoint']]) {
    const { context, page } = await open({ width: 375, height: 667 }, { slug, done });
    const href = await page.evaluate(() => [...document.querySelectorAll('.daily-result-next a.next-card')].map((node) => node.getAttribute('href')));
    check(href.length === 2 && href.every((value) => value === `/games/${next}/play?mode=daily`), `After ${slug} with ${done.join(', ')} done: ${next}`);
    await context.close();
  }
  { const { context, page } = await open({ width: 375, height: 667 }, { slug: 'pinpoint', done: slugs.filter((item) => item !== 'pinpoint') });
    await page.waitForTimeout(1300);
    const end = await page.evaluate(() => ({ bars: document.querySelectorAll('.next-dock').length, complete: !!document.querySelector('.day-done'), room: getComputedStyle(document.body).paddingBottom, attribute: document.documentElement.hasAttribute('data-next-dock') }));
    check(end.bars === 0 && end.complete && end.room === '0px' && !end.attribute, 'Day complete: no bar and no reserved room');
    await context.close(); }
  writeFileSync(`${out}/report.json`, JSON.stringify({ checks, order: slugs, fixtureNotice: 'Real components in a fixture page served through request interception. No server, no database, no outside host.' }, null, 2) + '\n');
  console.log(`${checks} next-dock checks passed; no server, no database, nothing written outside ${out}.`);
} finally { await browser.close(); }
