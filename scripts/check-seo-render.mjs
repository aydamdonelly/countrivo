// Browser check for the pages whose rendering the SEO package touches: the world map of
// /countries, the row art of /archive, the area answer of the smallest
// state, and two list pages for the eye.
//   PLAYWRIGHT_MODULE=<playwright-core/index.mjs> node scripts/check-seo-render.mjs [--base http://localhost:3291] [--out .check-render/seo] [--baseline]
// PLAYWRIGHT_CHROMIUM overrides the browser. It refuses a base that is not localhost, and no
// context lets a write, another origin or a play page out (see `open`).
//
// The map's outlines are shapes in the page, on purpose. An external sprite referenced by id
// was built and measured on a production build: Chromium fetches such a file at low priority,
// so with a cold cache the page painted with an empty map (the dots only) and the outlines
// followed 0.5 s later on Fast 4G and 2.1 s later on Slow 4G. Inline they are in the first
// paint. What this check holds: the map needs no request but the document, every country is a
// link with a shape, the paint is the token, hover and keyboard focus paint the country in ink
// with the focus ring around it, Enter and a click open the country, and all of it holds
// without JavaScript.
// With --baseline it only takes the screenshots, for a build before a change.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readPng } from './check-seo-png.mjs';

const modulePath = process.env.PLAYWRIGHT_MODULE;
if (!modulePath) throw new Error('Set PLAYWRIGHT_MODULE to the installed playwright-core/index.mjs path.');
const args = process.argv.slice(2);
const option = (name, fallback) => { const at = args.indexOf(name); return at >= 0 && args[at + 1] ? args[at + 1] : fallback; };
const base = option('--base', 'http://localhost:3291').replace(/\/$/, '');
const out = option('--out', '.check-render/seo');
const baseline = args.includes('--baseline');
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) {
  console.error(`check-seo-render: refusing ${base}; only localhost or 127.0.0.1`);
  process.exit(2);
}
const { chromium } = await import(pathToFileURL(modulePath).href);
mkdirSync(out, { recursive: true });

const VIEWPORTS = [
  { name: '375x667', viewport: { width: 375, height: 667 }, deviceScaleFactor: 2 },
  { name: '390x844', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 },
  { name: '1280x900', viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 },
];
const PHONE = VIEWPORTS[1];
// /world-map-quiz is the map quiz itself since the quizzes by region: its map is a board, not a map of links.
// check-quiz-pages.mjs holds it: every outline in the first HTML, played to the end, and a link to every country in its list.
const MAP_PAGES = ['/countries'];

let checks = 0, failures = 0;
const results = [], aborted = [], shots = [];
function record(ok, label, details = '') {
  checks += 1;
  results.push({ ok: Boolean(ok), label, details: String(details) });
  if (!ok) { failures += 1; console.error(`FAIL ${label}${details === '' ? '' : `: ${details}`}`); }
}
/** An assertion about the page. A baseline run asserts nothing: it is the picture before a change. */
const check = (ok, label, details = '') => { if (!baseline) record(ok, label, details); };
const file = (name) => { const path = join(out, name); shots.push(path); return path; };
const slug = (path) => path.replace(/^\//, '').replaceAll('/', '_');

const opened = new Set();
const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });

/** A context that lets out nothing but a GET to the base: no write, no other origin, no play page, not even a prefetch of one.
 *  With `documentOnly` it lets out the page itself and nothing else: no stylesheet, script, font or image. */
async function open(size, options = {}) {
  const { documentOnly = false, ...contextOptions } = options;
  const context = await browser.newContext({ viewport: size.viewport, deviceScaleFactor: size.deviceScaleFactor, reducedMotion: 'reduce', ...contextOptions });
  const held = [];
  await context.route('**/*', (route) => {
    const request = route.request(), url = new URL(request.url());
    const allowed = request.method() === 'GET' && url.origin === new URL(base).origin && !/^\/games\/[^/]+\/play(?:[/.]|$)/.test(url.pathname) && !url.pathname.startsWith('/_vercel/');
    if (!allowed) { aborted.push(`${request.method()} ${url.pathname}`); return route.abort(); }
    if (documentOnly && !request.isNavigationRequest()) { held.push(url.pathname); return route.abort(); }
    return route.fallback();
  });
  context.setDefaultTimeout(8_000);
  opened.add(context);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  return { page, errors, held };
}

/** One part of the check, in contexts of its own that are closed when it ends. A part that
 *  cannot finish is a failure of its own, and the parts after it still run. */
async function part(label, run) {
  try { await run(); record(true, `${label} ran to its end`); } catch (error) { record(false, `${label} ran to its end`, String(error?.message ?? error).split('\n')[0]); }
  for (const context of opened) await context.close().catch(() => {});
  opened.clear();
}

const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const near = (a, b, tolerance = 3) => a.every((channel, i) => Math.abs(channel - b[i]) <= tolerance);
const rgb = (text) => (text.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map(Number);

/** The colours of the three tokens the map is painted with, as the browser computes them. */
function tokens(page) {
  return page.evaluate(() => {
    const read = (name) => { const probe = document.createElement('span'); probe.style.color = `var(${name})`; document.body.append(probe); const colour = getComputedStyle(probe).color; probe.remove(); return colour; };
    return { wait: read('--color-wait'), ink: read('--color-ink'), focus: read('--color-focus') };
  });
}
const outlineOf = (page, country) => page.locator(`.world-map a[aria-label="${country}"] > path`);

/** Reads until the value is the expected one, for at most two seconds, and returns the last reading.
 *  A style is read a frame late on purpose: under reduced motion a change still runs as a
 *  transition of a hundred-thousandth of a second, and a reading in that frame is the old value.
 *  The loop runs in the driver, so it also works in a page that runs no script. */
async function eventually(read, expected, timeout = 2000) {
  const end = Date.now() + timeout;
  let value = await read();
  while (value !== expected && Date.now() < end) { await new Promise((done) => setTimeout(done, 50)); value = await read(); }
  return value;
}
const fillOf = (page, country, expected) => eventually(() => outlineOf(page, country).evaluate((el) => getComputedStyle(el).fill), expected);

/** The colour really painted at the centre of a country's outline: the middle pixel of a 3 by 3 CSS pixel clip. */
async function paintedAt(page, country) {
  const box = await outlineOf(page, country).boundingBox();
  if (!box) return [-1, -1, -1];
  const png = readPng(await page.screenshot({ clip: { x: Math.round(box.x + box.width / 2) - 1, y: Math.round(box.y + box.height / 2) - 1, width: 3, height: 3 } }));
  return png.pixel(Math.floor(png.width / 2), Math.floor(png.height / 2));
}

/** How many country outlines the map has, and how many of them have a box. */
const outlines = (page) => page.evaluate(() => { const shapes = [...document.querySelectorAll('.world-map a > path')]; return { all: shapes.length, boxed: shapes.filter((el) => el.getBoundingClientRect().width > 0).length }; });

async function mapPage(path, size) {
  const label = `${path} @${size.name}`;
  const { page, errors } = await open(size);
  const response = await page.goto(base + path, { waitUntil: 'load' });
  check(response?.status() === 200, `${label} HTTP`, response?.status());
  await page.evaluate(() => document.fonts.ready);
  await page.locator('svg.world-map').scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  await page.locator('svg.world-map').screenshot({ path: file(`${slug(path)}-${size.name}-map.png`) });
  await page.screenshot({ path: file(`${slug(path)}-${size.name}-viewport.png`) });
  if (baseline) return;

  check(await fits(page), `${label} no page overflow`);
  const dom = await page.evaluate(() => {
    const svg = document.querySelector('svg.world-map'), rect = svg.getBoundingClientRect();
    const links = [...svg.querySelectorAll('a')], shapes = [...svg.querySelectorAll('a > path')];
    return {
      shapes: shapes.length, boxed: shapes.filter((el) => el.getBoundingClientRect().width > 0).length, bare: svg.querySelectorAll(':scope > path').length,
      references: svg.querySelectorAll('use, image').length, dots: svg.querySelectorAll('a > circle').length, links: links.length,
      named: links.filter((a) => a.getAttribute('aria-label') && a.querySelector('title')?.textContent === a.getAttribute('aria-label') && /^\/countries\/[a-z0-9-]+$/.test(a.getAttribute('href') ?? '')).length,
      width: rect.width, height: rect.height, role: svg.getAttribute('role'), name: svg.getAttribute('aria-label'),
    };
  });
  check(dom.shapes >= 190 && dom.boxed === dom.shapes, `${label} every outline is a linked shape with a box`, `${dom.boxed} of ${dom.shapes} shapes`);
  check(dom.bare === 0, `${label} no outline is left without its country page`, `${dom.bare} unlinked`);
  check(dom.references === 0, `${label} no part of the map is a reference to another file`, `${dom.references} references`);
  check(dom.named === dom.links && dom.links === dom.shapes + dom.dots, `${label} every link has its name, title and country page`, `${dom.named} of ${dom.links}`);
  check(dom.role === 'group' && dom.name === 'World map, choose a country', `${label} the map is a named group`);
  const expected = Math.min(dom.width * 324 / 720, 500);
  check(Math.abs(dom.height - expected) <= 1, `${label} the map's box is final`, `${dom.width} x ${dom.height}, expected height ${expected}`);

  // Paint at rest and on hover: styled, and really painted.
  const token = await tokens(page);
  const rest = await fillOf(page, 'Brazil', token.wait);
  check(rest === token.wait, `${label} an outline has the wait colour`, `${rest} != ${token.wait}`);
  check(near(await paintedAt(page, 'Brazil'), rgb(token.wait)), `${label} Brazil is painted in the wait colour`, (await paintedAt(page, 'Brazil')).join(','));
  await page.locator('.world-map a[aria-label="Brazil"]').hover();
  const hovered = await fillOf(page, 'Brazil', token.ink);
  check(hovered === token.ink, `${label} hover paints the country in ink`, hovered);
  check(near(await paintedAt(page, 'Brazil'), rgb(token.ink)), `${label} hovered Brazil is painted in ink`, (await paintedAt(page, 'Brazil')).join(','));
  const neighbour = await fillOf(page, 'Argentina', token.wait);
  check(neighbour === token.wait, `${label} hover paints no other country`, neighbour);
  await page.mouse.move(0, 0);

  // Keyboard: Tab reaches the next country in document order, the ring is the focus token
  // around the country, the country is ink, Enter opens its page.
  const order = await page.evaluate(() => [...document.querySelectorAll('.world-map a')].map((a) => a.getAttribute('aria-label')));
  const before = order[order.indexOf('Algeria') - 1];
  await page.locator(`.world-map a[aria-label="${before}"]`).focus();
  await page.keyboard.press('Tab');
  const ring = () => page.evaluate(() => { const el = document.activeElement, style = getComputedStyle(el); return `${el.getAttribute('aria-label')} ${el.matches(':focus-visible')} ${style.outlineStyle} ${style.outlineColor} ${style.outlineWidth}`; });
  const focused = await eventually(ring, `Algeria true solid ${token.focus} 2px`);
  check(focused === `Algeria true solid ${token.focus} 2px`, `${label} Tab moves to the next country and rings it in the focus colour`, `${before} -> ${focused}`);
  const inked = await fillOf(page, 'Algeria', token.ink);
  check(inked === token.ink, `${label} focus paints the country in ink`, inked);
  check(near(await paintedAt(page, 'Algeria'), rgb(token.ink)), `${label} focused Algeria is painted in ink`, (await paintedAt(page, 'Algeria')).join(','));
  const algeria = await page.locator('.world-map a[aria-label="Algeria"]').boundingBox();
  if (algeria) {
    // The ring is painted two pixels outside the country's box: its left edge, at mid height.
    const edge = readPng(await page.screenshot({ clip: { x: Math.floor(algeria.x) - 6, y: Math.round(algeria.y + algeria.height / 2), width: 6, height: 1 } }));
    const row = Array.from({ length: edge.width }, (_, x) => edge.pixel(x, 0));
    check(row.some((pixel) => near(pixel, rgb(token.focus), 12)), `${label} the focus ring is painted around the country`, row.map((pixel) => pixel.join(',')).join(' '));
    await page.screenshot({ path: file(`${slug(path)}-${size.name}-focus.png`), clip: { x: Math.max(0, algeria.x - 40), y: Math.max(0, algeria.y - 40), width: algeria.width + 80, height: algeria.height + 80 } });
  }
  // Each navigation is waited for to its load event: going back while the country page is still
  // arriving would leave two navigations racing and the readings after it on a page that is going away.
  await Promise.all([page.waitForURL(`${base}/countries/algeria`, { waitUntil: 'load', timeout: 15_000 }).catch(() => {}), page.keyboard.press('Enter')]);
  check(new URL(page.url()).pathname === '/countries/algeria', `${label} Enter opens the focused country`, page.url());
  await page.goBack({ waitUntil: 'load' });
  await page.waitForURL(base + path, { waitUntil: 'load', timeout: 15_000 }).catch(() => {});
  const back = await outlines(page);
  check(back.all >= 190 && back.boxed === back.all, `${label} the map is whole after going back`, `${back.boxed} of ${back.all}`);

  // Pointer: a click on the outline opens the country.
  const [arrival] = await Promise.all([
    page.waitForResponse((r) => new URL(r.url()).pathname === '/countries/brazil' && r.request().isNavigationRequest(), { timeout: 15_000 }).catch(() => null),
    page.locator('.world-map a[aria-label="Brazil"]').click(),
  ]);
  await page.waitForURL(`${base}/countries/brazil`, { waitUntil: 'load', timeout: 15_000 }).catch(() => {});
  check(new URL(page.url()).pathname === '/countries/brazil' && arrival?.status() === 200, `${label} a click on Brazil opens its page`, `${page.url()} ${arrival?.status()}`);
  check(errors.length === 0, `${label} browser runtime`, errors.join('; '));
}

/** Without JavaScript the map is the same picture and the same links: paint, hover and the link are markup and CSS. */
async function mapWithoutScript(path) {
  const label = `${path} @${PHONE.name} without JavaScript`;
  const { page } = await open(PHONE, { javaScriptEnabled: false });
  const response = await page.goto(base + path, { waitUntil: 'load' });
  await page.locator('svg.world-map').scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  await page.locator('svg.world-map').screenshot({ path: file(`${slug(path)}-${PHONE.name}-nojs-map.png`) });
  if (baseline) return;
  check(response?.status() === 200, `${label} HTTP`, response?.status());
  const shapes = await outlines(page);
  check(shapes.all >= 190 && shapes.boxed === shapes.all, `${label} every outline has a box`, `${shapes.boxed} of ${shapes.all}`);
  const token = await tokens(page);
  check(near(await paintedAt(page, 'Brazil'), rgb(token.wait)), `${label} Brazil is painted in the wait colour`, (await paintedAt(page, 'Brazil')).join(','));
  await page.locator('.world-map a[aria-label="Brazil"]').hover();
  const hovered = await fillOf(page, 'Brazil', token.ink);
  check(hovered === token.ink && near(await paintedAt(page, 'Brazil'), rgb(token.ink)), `${label} hover paints the country in ink`, hovered);
  await Promise.all([page.waitForURL(`${base}/countries/brazil`, { waitUntil: 'load', timeout: 15_000 }).catch(() => {}), page.locator('.world-map a[aria-label="Brazil"]').click()]);
  check(new URL(page.url()).pathname === '/countries/brazil', `${label} a click on Brazil opens its page`, page.url());
}

/** The map needs no request but the document. Every stylesheet, script, font and image is held
 *  back, and the outlines, the links and the dots are there all the same: whatever the network
 *  does, the first paint of the page has its map. */
async function mapFromTheDocumentAlone(path) {
  const label = `${path} @${PHONE.name} from the document alone`;
  const { page, held } = await open(PHONE, { documentOnly: true, javaScriptEnabled: false });
  const response = await page.goto(base + path, { waitUntil: 'domcontentloaded' });
  if (baseline) return;
  const dom = await page.evaluate(() => {
    const svg = document.querySelector('svg.world-map');
    const boxed = (selector) => [...svg.querySelectorAll(selector)].filter((el) => el.getBoundingClientRect().width > 0).length;
    return { shapes: svg.querySelectorAll('a > path').length, boxed: boxed('a > path'), dots: boxed('a > circle'), links: svg.querySelectorAll('a[href^="/countries/"][aria-label]').length, fill: getComputedStyle(svg.querySelector('a > path')).fill };
  });
  check(response?.status() === 200, `${label} HTTP`, response?.status());
  // Black is the fill of a shape no stylesheet has reached.
  check(held.length > 0 && dom.fill === 'rgb(0, 0, 0)', `${label} nothing but the document was let through`, `${held.length} requests held back, fill ${dom.fill}`);
  check(dom.shapes >= 190 && dom.boxed === dom.shapes, `${label} every outline is in the page`, `${dom.boxed} of ${dom.shapes}`);
  check(dom.dots >= 40 && dom.links === dom.shapes + dom.dots, `${label} every dot and link is in the page`, `${dom.dots} dots, ${dom.links} links`);
}

async function archive(size) {
  const label = `/archive @${size.name}`;
  const { page, errors } = await open(size);
  const response = await page.goto(`${base}/archive`, { waitUntil: 'load' });
  await page.waitForFunction(() => { const img = document.querySelector('.arc-day li img'); return Boolean(img?.complete && img.currentSrc); }, null, { timeout: 10_000 }).catch(() => {});
  await page.screenshot({ path: file(`archive-${size.name}-viewport.png`) });
  if (baseline) return;
  const dom = await page.evaluate(() => {
    // 23 December 2026: the archive is a calendar; its rows are the games of the day it opens on, each with a
    // clay of 30 px in a 40 px disc that asks for 36 px. The same three things are held: small request, small file, small box.
    const images = [...document.querySelectorAll('.arc-day li img')], first = images[0], rect = first?.getBoundingClientRect();
    return { rows: document.querySelectorAll('.arc-day li').length, images: images.length, small: images.filter((img) => img.getAttribute('sizes') === '36px').length, src: first?.currentSrc ?? '', box: rect ? [rect.width, rect.height] : [] };
  });
  check(response?.status() === 200, `${label} HTTP`, response?.status());
  check(await fits(page), `${label} no page overflow`);
  check(dom.rows >= 7 && dom.images >= dom.rows && dom.small === dom.images, `${label} every row image asks for 36 px`, `${dom.small} of ${dom.images} images, ${dom.rows} rows`);
  check(size.deviceScaleFactor === 3 ? /\.(128|256)\.webp$/.test(dom.src) : /\.128\.webp$/.test(dom.src), `${label} the first row loads the small file`, dom.src);
  check(dom.box.length === 2 && Math.abs(dom.box[0] - 30) <= 0.5 && Math.abs(dom.box[1] - 30) <= 0.5, `${label} the row image is 30 by 30`, dom.box.join(' x '));
  check(errors.length === 0, `${label} browser runtime`, errors.join('; '));
}

async function vatican() {
  const label = `/countries/vatican-city @${PHONE.name}`;
  const { page } = await open(PHONE);
  const response = await page.goto(`${base}/countries/vatican-city`, { waitUntil: 'load' });
  const answer = page.getByText('0.49 square kilometers').first();
  if (await answer.count()) { await answer.scrollIntoViewIfNeeded(); await answer.screenshot({ path: file(`vatican-city-${PHONE.name}-area.png`) }); }
  if (!baseline) {
    const text = await page.evaluate(() => document.body.innerText);
    check(response?.status() === 200, `${label} HTTP`, response?.status());
    check(text.includes('0.49 square kilometers'), `${label} the area is 0.49 square kilometers`);
    check(!text.includes('covers 0 square'), `${label} no area reads as 0`);
    check(await fits(page), `${label} no page overflow`);
  }
}

async function forTheEye(path) {
  const { page } = await open(PHONE);
  const response = await page.goto(base + path, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: file(`${slug(path)}-${PHONE.name}-viewport.png`) });
  check(response?.status() === 200, `${path} @${PHONE.name} HTTP`, response?.status());
}

try {
  for (const path of MAP_PAGES) {
    for (const size of VIEWPORTS) await part(`${path} @${size.name}`, () => mapPage(path, size));
    await part(`${path} @${PHONE.name} without JavaScript`, () => mapWithoutScript(path));
    await part(`${path} @${PHONE.name} from the document alone`, () => mapFromTheDocumentAlone(path));
  }
  for (const size of VIEWPORTS) await part(`/archive @${size.name}`, () => archive(size));
  await part(`/countries/vatican-city @${PHONE.name}`, vatican);
  for (const path of ['/lists/largest-countries', '/lists/countries-in-europe']) await part(`${path} @${PHONE.name}`, () => forTheEye(path));
} finally {
  await browser.close();
}

writeFileSync(join(out, 'report.json'), JSON.stringify({ base, baseline, checks, failures, results, aborted: [...new Set(aborted)].sort(), abortedCount: aborted.length, screenshots: shots }, null, 2));
console.log(`check-seo-render: ${checks} checks, ${failures} failures`);
process.exit(failures ? 1 : 0);
