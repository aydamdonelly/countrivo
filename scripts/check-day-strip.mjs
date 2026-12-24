// The home with every daily in the registry: the day-complete card, the list of the day's results,
// the tiles of a day in progress and the day share. Local only.
// 23 December 2026: the home is a board now. The October strip of nine cells became the list "Your nine
// results" (one row per daily: clay, name, result), and the grid became the nine tiles under the board.
// The progress row with "Share so far" is gone from the home: progress is the chain of the play frame. The finished states come from the cv_done cookie the browser
// itself would write; no move is made and every request with a next-action header is aborted.
//
// The daily games are read from src/data/game-registry.json, so a roster change needs no edit
// here: a count the strip has no rule for fails on the 44 px cell width instead.
//
//   COUNTRIVO_QA_BASE=http://localhost:3290 PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs \
//     node --import tsx scripts/check-day-strip.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { gamePresentation } = require('../src/content/table.ts');
const { numberWord } = require('../src/ui/result-format.ts');

const base = process.env.COUNTRIVO_QA_BASE ?? 'http://localhost:3290';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('This check is local only.');
if (!process.env.PLAYWRIGHT_MODULE) throw new Error('Set PLAYWRIGHT_MODULE to an installed playwright-core/index.mjs.');
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);

const registry = JSON.parse(readFileSync('src/data/game-registry.json', 'utf8'));
const dailies = registry.filter(game => game.tier === 'main' && game.availableModes?.includes('daily'));
const order = dailies.map(game => game.slug);
const total = order.length;
// Scores as the hosts write them into the cookie. A daily this table does not know gets a plain number.
const SCORES = { 'country-draft': '142 / 195', 'geo-wordle': '4/6', 'size-up': '431 of 600', 'flag-mixer': '412 of 600', 'higher-or-lower': '9 / 13', pinpoint: '1,080 / 1,200', 'stat-guesser': '310 / 600', 'blind-pick': '+86', 'flag-quiz': '12 flags' };
const scoreOf = slug => SCORES[slug] ?? '5';
/** The results stand in two columns from this window width on (src/features/home/home.css). */
const TWO_COLUMNS_FROM = 960;

// The date and the edition of today's boards, from the first HTML of a daily play page (a GET).
const response = await fetch(`${base}/games/higher-or-lower/play?mode=daily`);
assert.equal(response.status, 200, 'a daily play page answers');
const initial = (await response.text()).replaceAll('\\"', '"');
const edition = initial.match(/"edition":"([^"\\]*)"/)?.[1];
const day = initial.match(/"dateKey":"([^"\\]+)"/)?.[1];
assert(edition !== undefined && day, 'the play route supplies the current date and edition');

const out = '.check-render/day-strip';
mkdirSync(out, { recursive: true });
let checks = 0;
let abortedPosts = 0;
const check = (value, label) => { assert(value, label); checks++; };
const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });

async function open({ width, height }, done) {
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
  await context.addCookies([{ name: 'cv_done', value: encodeURIComponent(JSON.stringify({ d: day, e: edition, g: Object.fromEntries(done.map(slug => [slug, scoreOf(slug)])) })), url: base }]);
  // The share goes to a list in the page: no native sheet, no real clipboard.
  await context.addInitScript(() => {
    window.__copied = [];
    Object.defineProperty(Navigator.prototype, 'share', { value: undefined, configurable: true });
    const clipboard = { writeText: async text => { window.__copied.push(String(text)); } };
    Object.defineProperty(Navigator.prototype, 'clipboard', { get: () => clipboard, configurable: true });
  });
  await context.route('**/*', route => {
    const request = route.request();
    if (request.method() === 'POST' && request.headers()['next-action']) { abortedPosts++; return route.abort('blockedbyclient'); }
    if (request.method() !== 'GET' && request.method() !== 'HEAD') return route.abort('blockedbyclient');
    return route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error' && /hydration|did not match|server rendered/i.test(message.text())) errors.push(message.text()); });
  const answer = await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  assert.equal(answer?.status(), 200, `home answers at ${width}x${height}`);
  await page.evaluate(async () => { await document.fonts.ready; });
  return { context, page, errors };
}

/** The list of the day's results as laid out: the box and its rows with their links and texts. */
const readStrip = () => {
  const strip = document.querySelector('.home-results');
  if (!strip) return null;
  const box = strip.getBoundingClientRect();
  const cells = [...strip.querySelectorAll(':scope > li')].map(cell => {
    const link = cell.querySelector('a');
    const value = cell.querySelector('.home-result-score');
    const name = cell.querySelector('.home-result-name b');
    const rect = cell.getBoundingClientRect();
    const hit = link.getBoundingClientRect();
    const range = document.createRange(); range.selectNodeContents(name);
    return {
      slug: (link.getAttribute('href') ?? '').match(/\/games\/([^/?]+)/)?.[1] ?? '',
      name: link.getAttribute('aria-label') ?? '',
      value: value?.textContent ?? '',
      left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width,
      hitWidth: hit.width, hitHeight: hit.height,
      valueLeft: value.getBoundingClientRect().left, valueRight: value.getBoundingClientRect().right,
      nameRight: range.getBoundingClientRect().right,
      overflow: link.scrollWidth > link.clientWidth + 1,
      plate: Boolean(cell.querySelector('.home-result-clay img')),
      plateDecoded: [...cell.querySelectorAll('.home-result-clay img')].every(image => image.complete && image.naturalWidth > 0),
    };
  });
  const marks = [...document.querySelectorAll('.home-done .day-marks-row i')];
  return { width: box.width, left: box.left, right: box.right, cells, marks: marks.length, marksOn: marks.filter(mark => mark.dataset.on !== undefined).length };
};

/** The nine tiles under the board in rows, with the grid's inner edges. */
const readGrid = () => {
  const grid = document.querySelector('.home-tiles');
  const style = getComputedStyle(grid);
  const box = grid.getBoundingClientRect();
  const tiles = [...grid.querySelectorAll(':scope > .home-tile')].map(tile => {
    const rect = tile.getBoundingClientRect();
    return { slug: tile.dataset.game, state: tile.dataset.state, own: tile.querySelector('.home-tile-own b')?.textContent ?? '', left: rect.left, right: rect.right, top: Math.round(rect.top), width: rect.width, height: rect.height };
  });
  return { columns: style.gridTemplateColumns.split(' ').length, left: box.left + parseFloat(style.paddingLeft), right: box.right - parseFloat(style.paddingRight), tiles };
};

function rowsOf(items) {
  const rows = new Map();
  for (const item of items) {
    const key = [...rows.keys()].find(top => Math.abs(top - item.top) <= 2) ?? item.top;
    rows.set(key, [...(rows.get(key) ?? []), item]);
  }
  return [...rows.entries()].sort((a, b) => a[0] - b[0]).map(([, row]) => row.sort((a, b) => a.left - b.left));
}

const STRIP_ONLY = [{ width: 320, height: 568 }];
const SIZES = [{ width: 360, height: 740 }, { width: 375, height: 667 }, { width: 390, height: 844 }, { width: 412, height: 915 }, { width: 430, height: 932 }, { width: 768, height: 1024 }, { width: 1024, height: 768 }, { width: 1280, height: 900 }];
const report = [];

try {
  // 1. Every daily finished: the day-complete card, the list of results and the share.
  for (const size of [...STRIP_ONLY, ...SIZES]) {
    const label = `${size.width}x${size.height}, all done`;
    const { context, page, errors } = await open(size, order);
    try {
      const word = numberWord(total);
      check(await page.locator('.play[data-home], .home-tiles').count() === 0, `${label}: a finished day shows no board and no open tiles`);
      const sub = await page.locator('.home-done .day-done-card .next-game-copy > b').textContent();
      check(sub === `All ${word} played`, `${label}: the card reads "All ${word} played" (${sub})`);
      const strip = await page.evaluate(readStrip);
      check(strip !== null, `${label}: the list of the day's results is there`);
      check(strip.cells.length === total && strip.marks === total && strip.marksOn === total, `${label}: ${total} results, and ${total} marks on the card, all of them filled`);
      check(JSON.stringify(strip.cells.map(cell => cell.slug)) === JSON.stringify(order), `${label}: the results follow the table order`);
      for (const cell of strip.cells) {
        check(cell.hitWidth >= 44 && cell.hitHeight >= 44, `${label}: ${cell.slug} is a target of at least 44 by 44 px (${cell.hitWidth.toFixed(1)} by ${cell.hitHeight.toFixed(1)})`);
        check(cell.value === scoreOf(cell.slug) || cell.value.length > 0 && cell.name.includes(cell.value), `${label}: ${cell.slug} shows its result (${cell.value})`);
        check(cell.nameRight <= cell.valueLeft + 0.5 && cell.valueRight <= cell.right + 0.5 && !cell.overflow, `${label}: ${cell.slug} name and "${cell.value}" fit their row side by side (name to ${cell.nameRight.toFixed(1)}, result from ${cell.valueLeft.toFixed(1)})`);
        check(cell.plate && cell.plateDecoded, `${label}: ${cell.slug} shows its clay, and the image loaded`);
        check(cell.left >= strip.left - 0.5 && cell.right <= strip.right + 0.5, `${label}: ${cell.slug} lies inside the list`);
      }
      for (const [index, a] of strip.cells.entries()) for (const b of strip.cells.slice(index + 1)) {
        const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left), overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        check(!(overlapX > 0.5 && overlapY > 0.5), `${label}: ${a.slug} and ${b.slug} do not overlap`);
      }
      // One column on phones and tablets, two from 960 px: five rows beside four with nine.
      const columns = [...new Set(strip.cells.map(cell => Math.round(cell.left)))].sort((a, b) => a - b);
      const shape = columns.map(left => strip.cells.filter(cell => Math.round(cell.left) === left).length);
      const two = size.width >= TWO_COLUMNS_FROM;
      check(JSON.stringify(shape) === JSON.stringify(two ? [Math.ceil(total / 2), Math.floor(total / 2)] : [total]), `${label}: list of ${strip.width.toFixed(0)} px, columns of ${shape.join(' and ')} (${two ? 'two columns' : 'one column'})`);
      const widths = strip.cells.map(cell => cell.width);
      check(Math.max(...widths) - Math.min(...widths) <= 0.5, `${label}: all rows have one width (${Math.min(...widths).toFixed(2)} to ${Math.max(...widths).toFixed(2)})`);
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${label}: no sideways overflow`);
      check(errors.length === 0, `${label}: no hydration or runtime error: ${errors.join('; ')}`);
      const shareButton = page.locator('.home-done .day-done-card > button, .home-done .day-done-card > .btn').first();
      if (size.width === 375 && size.height === 667) {
        const share = await shareButton.evaluate(button => ({ bottom: button.getBoundingClientRect().bottom, top: button.getBoundingClientRect().top, screen: innerHeight, scrolled: scrollY }));
        check(share.scrolled === 0 && share.top >= 0 && share.bottom <= share.screen, `${label}: "Share your day" ends inside the first screen (${share.bottom.toFixed(0)} of ${share.screen})`);
      }
      // The picture is taken before the share, so no "Copied" toast is in it.
      await page.screenshot({ path: `${out}/done-${size.width}x${size.height}.png`, fullPage: false });
      if (!STRIP_ONLY.includes(size)) {
        // "Share your day" puts the title line, one line per daily in table order, and the link on the clipboard.
        await shareButton.click();
        await page.waitForFunction(() => window.__copied.length > 0);
        const lines = (await page.evaluate(() => window.__copied[0])).split('\n');
        check(lines.length === total + 2 && lines[0] === `Countrivo ${day}`, `${label}: the day share opens with its title line and has ${total + 2} lines (${lines.length})`);
        check(JSON.stringify(lines.slice(1, -1)) === JSON.stringify(dailies.map(game => `${game.title}: ${scoreOf(game.slug)}`)), `${label}: ${total} score lines in table order`);
        check(/^https:\/\/countrivo\.com\/\S*$/.test(lines[lines.length - 1]), `${label}: the link is the last line`);
      }
      report.push({ size: `${size.width}x${size.height}`, state: 'all done', list: Math.round(strip.width), columns: shape, row: Number(widths[0].toFixed(1)) });
    } finally { await context.close(); }
  }

  // 2. Three finished: the next open daily lies on the board, and the nine tiles tell the day.
  const fresh = order.findIndex(slug => { const until = gamePresentation(slug)?.newUntil; return Boolean(until && day <= until); });
  const before = order.slice(0, Math.max(fresh, 0));
  const some = before.length >= 3 ? before : [...before, ...order.slice(before.length - 3)];
  const lead = order.find(slug => !some.includes(slug));
  for (const size of SIZES) {
    const label = `${size.width}x${size.height}, ${some.length} done`;
    const { context, page, errors } = await open(size, some);
    try {
      const grid = await page.evaluate(readGrid);
      // One column on phones, two from 640 px, three from 768 px (src/features/home/home.css).
      const expected = size.width < 640 ? 1 : size.width < 768 ? 2 : 3;
      check(grid.columns === expected, `${label}: the tiles stand in ${expected} column(s) (${grid.columns})`);
      check(grid.tiles.length === total, `${label}: ${total} tiles`);
      const done = grid.tiles.filter(tile => tile.state === 'done');
      check(done.length === some.length && done.every(tile => some.includes(tile.slug) && tile.own.length > 0), `${label}: ${some.length} tiles are finished and show their result (${done.map(tile => `${tile.slug} ${tile.own}`).join(', ')})`);
      check(grid.tiles.filter(tile => tile.state === 'now').length === 1 && grid.tiles.find(tile => tile.state === 'now')?.slug === lead, `${label}: the game on the board is ${lead}, the first open one`);
      check(JSON.stringify(grid.tiles.map(tile => tile.slug)) === JSON.stringify(order), `${label}: the tiles keep the table order, the game on the board in its own place`);
      // A row is full when its tiles reach both inner edges of the grid. With nine in three columns that holds
      // for every row; another count may leave the last row short, which is then reported and not asserted.
      const tileRows = rowsOf(grid.tiles);
      const full = tileRows.map(tiles => Math.abs(tiles[0].left - grid.left) <= 1 && Math.abs(tiles[tiles.length - 1].right - grid.right) <= 1);
      if (total % expected === 0) check(full.every(Boolean), `${label}: every row of the tiles is full (${tileRows.map(tiles => tiles.length).join(', ')})`);
      else check(full.slice(0, -1).every(Boolean), `${label}: every row before the last is full (${tileRows.map(tiles => tiles.length).join(', ')})`);
      if (size.width >= 768) check(tileRows.every(tiles => tiles.length > 1), `${label}: no row holds a single tile (${tileRows.map(tiles => tiles.length).join(', ')})`);
      const heights = tileRows.map(tiles => Math.max(...tiles.map(tile => tile.height)) - Math.min(...tiles.map(tile => tile.height)));
      check(heights.every(spread => spread <= 0.5), `${label}: the tiles of a row have one height`);
      check(await page.locator('.home-done').count() === 0, `${label}: the day is not called finished`);
      await page.locator('.home-tiles').scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${out}/some-${size.width}x${size.height}.png`, fullPage: false });
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${label}: no sideways overflow`);
      check(errors.length === 0, `${label}: no hydration or runtime error: ${errors.join('; ')}`);
      report.push({ size: `${size.width}x${size.height}`, state: `${some.length} done`, columns: grid.columns, tileRows: tileRows.map(tiles => tiles.length), board: lead });
    } finally { await context.close(); }
  }

  writeFileSync(`${out}/report.json`, `${JSON.stringify({ checkedAt: new Date().toISOString(), day, dailies: order, checks, abortedPosts, report }, null, 2)}\n`);
  console.log(`${checks} day checks passed for ${total} dailies: card, results and share at ${STRIP_ONLY.length + SIZES.length} sizes, tiles of a day in progress at ${SIZES.length}; ${abortedPosts} action POST(s) aborted, none sent.`);
} finally { await browser.close(); }
