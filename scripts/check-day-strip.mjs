// The home with every daily in the registry: the day-complete strip, the progress row, the grid
// and the day share. Local only. The finished states come from the cv_done cookie the browser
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
/** One row from this width of the strip on; under it the nine cells stand five over four (src/ui/daily-next.css). */
const ONE_ROW_FROM = 468;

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

/** The strip as laid out: the box, the cells with their links and texts, the rows. */
const readStrip = () => {
  const strip = document.querySelector('.day-strip');
  if (!strip) return null;
  const box = strip.getBoundingClientRect();
  const cells = [...strip.querySelectorAll(':scope > li')].map(cell => {
    const link = cell.querySelector('a');
    const value = cell.querySelector('b');
    const unit = cell.querySelector('small');
    const rect = cell.getBoundingClientRect();
    const hit = link.getBoundingClientRect();
    return {
      slug: (link.getAttribute('href') ?? '').match(/\/games\/([^/]+)\//)?.[1] ?? '',
      name: link.getAttribute('aria-label') ?? '',
      value: value?.textContent ?? '', unit: unit?.textContent ?? '',
      left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width,
      hitWidth: hit.width, hitHeight: hit.height,
      valueWidth: value ? value.getBoundingClientRect().width : 0,
      unitWidth: unit ? unit.getBoundingClientRect().width : 0,
      overflow: link.scrollWidth > link.clientWidth + 1,
      plate: Boolean(cell.querySelector('.strip-plate img')),
      plateDecoded: [...cell.querySelectorAll('.strip-plate img')].every(image => image.complete && image.naturalWidth > 0),
    };
  });
  return { width: box.width, left: box.left, right: box.right, count: strip.dataset.count ?? '', cells };
};

/** Tiles of the daily grid in rows, with the grid's inner edges. */
const readGrid = () => {
  const grid = document.querySelector('.daily-game-grid');
  const style = getComputedStyle(grid);
  const box = grid.getBoundingClientRect();
  const tiles = [...grid.querySelectorAll(':scope > .game-tile')].map(tile => {
    const rect = tile.getBoundingClientRect();
    return { slug: tile.dataset.game, lead: tile.classList.contains('game-lead'), left: rect.left, right: rect.right, top: Math.round(rect.top), width: rect.width, height: rect.height };
  });
  return { columns: style.gridTemplateColumns.split(' ').length, left: box.left + parseFloat(style.paddingLeft), right: box.right - parseFloat(style.paddingRight), classes: grid.className, tiles };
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
  // 1. Every daily finished: the day-complete card and its strip.
  for (const size of [...STRIP_ONLY, ...SIZES]) {
    const label = `${size.width}x${size.height}, all done`;
    const { context, page, errors } = await open(size, order);
    try {
      const word = numberWord(total);
      const sub = await page.locator('.home-day-done .day-done-sub').textContent();
      check(sub === `All ${word} done today`, `${label}: the card reads "All ${word} done today" (${sub})`);
      const strip = await page.evaluate(readStrip);
      check(strip !== null, `${label}: the day strip is there`);
      check(strip.count === String(total) && strip.cells.length === total, `${label}: ${total} cells, and the strip says so in data-count`);
      check(JSON.stringify(strip.cells.map(cell => cell.slug)) === JSON.stringify(order), `${label}: the cells follow the table order`);
      for (const cell of strip.cells) {
        check(cell.hitWidth >= 44 && cell.hitHeight >= 44, `${label}: ${cell.slug} is a target of at least 44 by 44 px (${cell.hitWidth.toFixed(1)} by ${cell.hitHeight.toFixed(1)})`);
        check(cell.valueWidth <= cell.width + 0.5 && cell.unitWidth <= cell.width + 0.5 && !cell.overflow, `${label}: ${cell.slug} "${cell.value}" and "${cell.unit}" fit their cell (${cell.valueWidth.toFixed(1)} and ${cell.unitWidth.toFixed(1)} in ${cell.width.toFixed(1)})`);
        check(cell.plate && cell.plateDecoded, `${label}: ${cell.slug} shows its clay, and the image loaded`);
        check(cell.left >= strip.left - 0.5 && cell.right <= strip.right + 0.5, `${label}: ${cell.slug} lies inside the strip`);
      }
      for (const [index, a] of strip.cells.entries()) for (const b of strip.cells.slice(index + 1)) {
        const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left), overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        check(!(overlapX > 0.5 && overlapY > 0.5), `${label}: ${a.slug} and ${b.slug} do not overlap`);
      }
      const rows = rowsOf(strip.cells.map(cell => ({ ...cell, top: Math.round(cell.top) })));
      const shape = rows.map(row => row.length);
      // Five over four is the rule for nine. Any other count is one row, where a cell under 44 px fails above.
      const twoRows = total === 9 && strip.width < ONE_ROW_FROM;
      check(JSON.stringify(shape) === JSON.stringify(twoRows ? [5, 4] : [total]), `${label}: strip of ${strip.width.toFixed(0)} px, rows of ${shape.join(' and ')} (${twoRows ? 'five over four' : 'one row'})`);
      const widths = strip.cells.map(cell => cell.width);
      check(Math.max(...widths) - Math.min(...widths) <= 0.5, `${label}: all cells have one width (${Math.min(...widths).toFixed(2)} to ${Math.max(...widths).toFixed(2)})`);
      const centres = rows.map(row => (row[0].left + row[row.length - 1].right) / 2);
      check(Math.max(...centres) - Math.min(...centres) <= 1, `${label}: the rows share one centre line (${centres.map(centre => centre.toFixed(1)).join(', ')})`);
      check(Math.abs(centres[0] - (strip.left + strip.right) / 2) <= 1, `${label}: the strip is centred in its card`);
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${label}: no sideways overflow`);
      check(errors.length === 0, `${label}: no hydration or runtime error: ${errors.join('; ')}`);
      if (size.width === 375 && size.height === 667) {
        const share = await page.locator('.home-day-done .day-done-share').evaluate(button => ({ bottom: button.getBoundingClientRect().bottom, top: button.getBoundingClientRect().top, screen: innerHeight, scrolled: scrollY }));
        check(share.scrolled === 0 && share.top >= 0 && share.bottom <= share.screen, `${label}: "Share your day" ends inside the first screen (${share.bottom.toFixed(0)} of ${share.screen})`);
      }
      // The picture is taken before the share, so no "Copied" toast is in it.
      await page.screenshot({ path: `${out}/done-${size.width}x${size.height}.png`, fullPage: false });
      if (!STRIP_ONLY.includes(size)) {
        const grid = await page.evaluate(readGrid);
        const expected = size.width < 768 ? 2 : size.width < 1024 ? 3 : 5;
        check(grid.tiles.length === total && grid.tiles.every(tile => !tile.lead), `${label}: ${total} equal tiles and no lead card`);
        check(grid.columns === expected, `${label}: the grid has ${expected} columns (${grid.columns})`);
        const tileRows = rowsOf(grid.tiles).map(row => row.length);
        if (size.width >= 768) check(tileRows.every(length => length > 1), `${label}: no row holds a single tile (${tileRows.join(', ')})`);
        // "Share your day" puts the title line, one line per daily in table order, and the link on the clipboard.
        await page.locator('.home-day-done .day-done-share').click();
        await page.waitForFunction(() => window.__copied.length > 0);
        const lines = (await page.evaluate(() => window.__copied[0])).split('\n');
        check(lines.length === total + 2 && lines[0] === `Countrivo ${day}`, `${label}: the day share opens with its title line and has ${total + 2} lines (${lines.length})`);
        check(JSON.stringify(lines.slice(1, -1)) === JSON.stringify(dailies.map(game => `${game.title}: ${scoreOf(game.slug)}`)), `${label}: ${total} score lines in table order`);
        check(/^https:\/\/countrivo\.com\/\S*$/.test(lines[lines.length - 1]), `${label}: the link is the last line`);
        report.push({ size: `${size.width}x${size.height}`, state: 'all done', strip: Math.round(strip.width), rows: shape, cell: Number(widths[0].toFixed(1)), columns: grid.columns, tileRows });
      } else report.push({ size: `${size.width}x${size.height}`, state: 'all done', strip: Math.round(strip.width), rows: shape, cell: Number(widths[0].toFixed(1)) });
    } finally { await context.close(); }
  }

  // 2. Three finished and a lead card. Where a daily is inside its "New" window, the cookie makes it the next game.
  const fresh = order.findIndex(slug => { const until = gamePresentation(slug)?.newUntil; return Boolean(until && day <= until); });
  const before = order.slice(0, Math.max(fresh, 0));
  const some = before.length >= 3 ? before : [...before, ...order.slice(before.length - 3)];
  const lead = order.find(slug => !some.includes(slug));
  for (const size of SIZES) {
    const label = `${size.width}x${size.height}, ${some.length} done`;
    const { context, page, errors } = await open(size, some);
    try {
      const row = await page.locator('.home-progress').evaluate(element => {
        const box = element.getBoundingClientRect();
        const part = selector => { const node = element.querySelector(selector); if (!node) return null; const rect = node.getBoundingClientRect(); return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height }; };
        const today = element.querySelector('.home-today');
        return { left: box.left, right: box.right, overflow: element.scrollWidth > element.clientWidth + 1, dots: part('.daily-dots'), count: part('.home-count'), share: part('button'),
          dotCount: element.querySelectorAll('.daily-dots i').length, doneDots: element.querySelectorAll('.daily-dots i.done').length,
          text: (element.querySelector('.home-count')?.innerText ?? '').replace(/\s+/g, ' ').trim(), today: Boolean(today && today.getBoundingClientRect().width > 0) };
      });
      const text = `${some.length} of ${total} done${size.width >= 430 ? ' today' : ''}`;
      check(row.text === text && row.today === (size.width >= 430), `${label}: the progress row reads "${text}" (${row.text})`);
      check(row.dotCount === total && row.doneDots === some.length, `${label}: ${total} dots, ${some.length} of them filled`);
      check(Boolean(row.dots && row.count && row.share), `${label}: dots, count and "Share so far" are all there`);
      check(row.dots.right <= row.count.left + 0.5 && row.count.right <= row.share.left + 0.5, `${label}: the three parts do not overlap (dots to ${row.dots.right.toFixed(1)}, count ${row.count.left.toFixed(1)} to ${row.count.right.toFixed(1)}, share from ${row.share.left.toFixed(1)})`);
      check(!row.overflow && row.dots.left >= row.left - 0.5 && row.share.right <= row.right + 0.5, `${label}: the row does not overflow`);
      check(Math.max(row.dots.bottom, row.count.bottom) > row.share.top && Math.min(row.dots.top, row.count.top) < row.share.bottom, `${label}: the row is one line`);
      check(row.share.height >= 44 && row.share.width >= 44, `${label}: "Share so far" is a target of at least 44 px`);

      const grid = await page.evaluate(readGrid);
      const expected = size.width < 768 ? 2 : size.width < 1024 ? 4 : 5;
      check(grid.columns === expected, `${label}: the grid has ${expected} columns under a lead card (${grid.columns})`);
      check(grid.tiles.filter(tile => tile.lead).length === 1 && grid.tiles.find(tile => tile.lead)?.slug === lead, `${label}: the lead card is ${lead}`);
      check(JSON.stringify(grid.tiles.map(tile => tile.slug)) === JSON.stringify(order), `${label}: the tiles keep the table order, the lead card in its own place`);
      // A row is full when its tiles reach both inner edges of the grid. With nine that holds for every row;
      // another count may leave the last row short, which is then reported and not asserted.
      const tileRows = rowsOf(grid.tiles);
      const full = tileRows.map(tiles => Math.abs(tiles[0].left - grid.left) <= 1 && Math.abs(tiles[tiles.length - 1].right - grid.right) <= 1);
      if (total === 9) check(full.every(Boolean), `${label}: every row of the grid is full (${tileRows.map(tiles => tiles.length).join(', ')})`);
      else check(full.slice(0, -1).every(Boolean), `${label}: every row before the last is full (${tileRows.map(tiles => tiles.length).join(', ')})`);

      const chips = await page.locator('.game-lead .lead-chip').allTextContents();
      if (fresh >= 0) check(JSON.stringify(chips) === JSON.stringify(['Next', 'New']), `${label}: the lead card of ${lead}, new until ${gamePresentation(lead)?.newUntil}, carries "Next" and "New" (${chips.join(', ')})`);
      else check(JSON.stringify(chips) === JSON.stringify(['Next']), `${label}: no daily is inside its New window, the lead card carries "Next" alone (${chips.join(', ')})`);
      if (chips.length > 1) {
        const boxes = await page.locator('.game-lead .lead-chip').evaluateAll(nodes => nodes.map(node => { const rect = node.getBoundingClientRect(); return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }; }));
        const card = await page.locator('.game-lead').evaluate(node => { const rect = node.getBoundingClientRect(); return { left: rect.left, right: rect.right }; });
        check(boxes[0].right <= boxes[1].left && Math.abs(boxes[0].top - boxes[1].top) <= 1, `${label}: the two chips stand side by side`);
        check(boxes.every(box => box.left >= card.left && box.right <= card.right), `${label}: both chips lie inside the card`);
      }

      await page.screenshot({ path: `${out}/some-${size.width}x${size.height}.png`, fullPage: false });
      await page.locator('.home-progress button').click();
      await page.waitForFunction(() => window.__copied.length > 0);
      const lines = (await page.evaluate(() => window.__copied[0])).split('\n');
      check(lines.length === some.length + 2 && lines[0] === `Countrivo ${day}`, `${label}: "Share so far" has a title line, ${some.length} score lines and the link (${lines.length} lines)`);
      check(JSON.stringify(lines.slice(1, -1)) === JSON.stringify(dailies.filter(game => some.includes(game.slug)).map(game => `${game.title}: ${scoreOf(game.slug)}`)), `${label}: the score lines are the finished games in table order`);
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${label}: no sideways overflow`);
      check(errors.length === 0, `${label}: no hydration or runtime error: ${errors.join('; ')}`);
      report.push({ size: `${size.width}x${size.height}`, state: `${some.length} done`, columns: grid.columns, tileRows: tileRows.map(tiles => tiles.length), progress: row.text, chips });
    } finally { await context.close(); }
  }

  writeFileSync(`${out}/report.json`, `${JSON.stringify({ checkedAt: new Date().toISOString(), day, dailies: order, checks, abortedPosts, report }, null, 2)}\n`);
  console.log(`${checks} day strip checks passed for ${total} dailies: strip at ${STRIP_ONLY.length + SIZES.length} sizes, progress row, grid and day share at ${SIZES.length}; ${abortedPosts} action POST(s) aborted, none sent.`);
} finally { await browser.close(); }
