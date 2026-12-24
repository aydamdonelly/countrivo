// Local-only slow/offline checks: intercepted moves never write real game runs.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

if (!process.env.PLAYWRIGHT_MODULE) throw new Error('Set PLAYWRIGHT_MODULE to an installed playwright-core/index.mjs.');
const base = process.env.COUNTRIVO_QA_BASE ?? 'http://localhost:3290';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('This check is local only.');
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const out = '.check-render/play-feedback';
mkdirSync(out, { recursive: true });
const measurements = [];
let checks = 0;
function check(value, message) { assert(value, message); checks++; }

try {
  for (const viewport of [{width: 320, height: 568}, {width: 390, height: 844}, {width: 844, height: 390}, {width: 1440, height: 900}]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    for (const slug of ['higher-or-lower', 'geo-wordle', 'pinpoint']) {
      await page.goto(`${base}/games/${slug}/play?mode=practice`, { waitUntil: 'networkidle' });
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${slug} fits ${viewport.width}px without horizontal scrolling`);
      // One frame for every game since 23 December 2026: `.play` is the frame, `.play-table` the game's own column.
      // From 1024 px the chain of nine stands on its left and today's board on its right; below that the game is alone.
      const frame = await page.locator('.play').boundingBox(), table = await page.locator('.play-table').boundingBox();
      check(frame && Math.abs(frame.x - (viewport.width - frame.width) / 2) < 1, `${slug} is centered at ${viewport.width}px`);
      check(table && Math.abs(table.x + table.width / 2 - viewport.width / 2) < (viewport.width >= 1024 ? 42 : 1), `${slug}: the game stands in the middle of the window at ${viewport.width}px (${Math.round(table.x)} to ${Math.round(table.x + table.width)})`);
      if (viewport.width >= 1024) {
        check(table.width <= 728, `${slug} keeps the frame's desktop width (${table.width})`);
        const chain = await page.locator('.play-chain').boundingBox(), board = await page.locator('.play-board').boundingBox();
        check(chain && board && chain.x + chain.width <= table.x && table.x + table.width <= board.x && board.x + board.width <= viewport.width, `${slug}: chain, game and board stand side by side without overlap`);
      } else check(!await page.locator('.play-chain').isVisible() && !await page.locator('.play-board').isVisible(), `${slug}: a running game is alone on a small window`);
      const heading = page.locator('.play-bar h1');
      check(await heading.count() === 1, `${slug} has one title in its bar`);
      check(await heading.evaluate(node => node.scrollWidth <= node.clientWidth + 1), `${slug} title is not clipped at ${viewport.width}px`);
      const help = page.getByRole('button', {name: `How to play ${await heading.textContent()}`, exact: true});
      if (await help.count()) {
        const box = await help.boundingBox();
        check(box && box.width >= 44 && box.height >= 44, 'Help retains a 44px touch target');
      }
      if (slug === 'higher-or-lower') {
        const controls = await page.locator('.hl-controls').boundingBox();
        for (const value of await page.locator('.hl-value').all()) {
          const box = await value.boundingBox();
          // On a phone held on its side the two buttons stand beside the pair, everywhere else under it.
          check(box.y + box.height <= controls.y || box.x + box.width <= controls.x, `Higher/Lower controls never cover comparison values at ${viewport.width}x${viewport.height}`);
        }
      }
      await page.screenshot({ path: `${out}/${slug}-${viewport.width}.png`, fullPage: true });
    }
    await context.close();
  }

  for (const reducedMotion of ['no-preference', 'reduce']) {
    const context = await browser.newContext({ viewport: {width: 390, height: 844}, reducedMotion });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    let posts = 0;
    let release;
    const held = new Promise(resolve => { release = resolve; });
    await page.route('**/*', async route => {
      if (route.request().method() !== 'POST' || !route.request().headers()['next-action']) return route.continue();
      posts++;
      await held;
      return route.abort('failed');
    });
    await page.goto(`${base}/games/geo-wordle/play?mode=practice`, {waitUntil: 'networkidle'});
    const input = page.getByRole('combobox', {name: 'Country', exact: true});
    const notice = page.locator('.session-notice');
    const dock = page.locator('.play-dock').filter({visible: true});
    await input.fill('France');
    // The button names the country it will guess; it stands there once the field holds one.
    const guess = page.getByRole('button', {name: 'Guess France', exact: true});
    const dockBefore = await dock.boundingBox();
    await guess.evaluate(button => button.addEventListener('click', () => { document.documentElement.dataset.moveClickedAt = String(performance.now()); }, {once: true}));
    await guess.click();
    // GeoWordle acknowledges a guess in its own list: the row of this turn takes the country's flag and name at once.
    await page.waitForFunction(() => {
      const status = [...document.querySelectorAll('.gw-row[data-state="waiting"]')].find(row => row.getClientRects().length);
      if (!status?.textContent?.includes('France') || getComputedStyle(status).opacity !== '1') return false;
      document.documentElement.dataset.feedbackLatency = String(performance.now() - Number(document.documentElement.dataset.moveClickedAt));
      return true;
    });
    const latency = Number(await page.locator('html').getAttribute('data-feedback-latency'));
    check(latency < 150, `Pending status is immediately visible (${latency.toFixed(1)}ms, ${reducedMotion})`);
    // The message floats over the edge of the dock: it needs no row of its own, and the button stands still.
    const dockNow = await dock.boundingBox(), message = await notice.boundingBox();
    check(dockNow.y === dockBefore.y && dockNow.height === dockBefore.height, 'The dock stands still while a move waits');
    check(Math.abs(message.y + message.height - dockNow.y) <= 1, 'A message about the move ends at the upper edge of the dock');
    check(await page.locator('.gw-row[data-state="waiting"]').evaluateAll(rows => rows.length > 0 && rows.every(row => row.textContent.replace(/^\d+/, '').trim() === 'France' && !row.querySelector('.gw-km, .gw-dir, .gw-band, svg'))), 'No distance, direction or colour appears before acknowledgement');
    check(await page.locator('.gw-row[data-state="told"]').count() === 0 && !/\d\s?km/.test(await page.locator('.gw-rows').first().innerText()), 'No row of the list holds an answer while the move waits');
    check(await input.getAttribute('readonly') !== null, 'The field is read-only while the first move is pending');
    await input.press('Enter');
    check(posts === 1, 'Repeated input cannot commit twice while the first move is pending');
    await page.screenshot({path: `${out}/pending-${reducedMotion}.png`, fullPage: true});
    release();
    await notice.getByRole('alert').waitFor();
    check(await notice.getByRole('button', {name: 'Try again', exact: true}).isEnabled(), 'An offline move has a usable retry');
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Long recovery copy fits the phone');
    check(await input.inputValue() === 'France', 'The unconfirmed guess stays in the field after a network failure');
    // The field still has the focus of the Enter above: no list of names may open over the message or its button.
    check(await input.evaluate(node => document.activeElement === node), 'The field keeps the focus after the failure');
    check(await page.getByRole('listbox').count() === 0 || !await page.getByRole('listbox').isVisible(), 'No list of names opens over a guess that was sent');
    for (const part of [notice.getByRole('alert'), notice.getByRole('button', {name: 'Try again', exact: true})]) check(await part.evaluate(node => {
      const box = node.getBoundingClientRect(), top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return box.top >= 0 && box.bottom <= innerHeight && !!top && (node === top || node.contains(top));
    }), 'The message and its retry are in view and nothing lies over them');
    check(await page.getByRole('button', {name: 'Guess France', exact: true}).isEnabled(), 'The guess can also be sent again by its own button');
    await page.screenshot({path: `${out}/recovery-${reducedMotion}.png`, fullPage: true});
    measurements.push({reducedMotion, feedbackMs: latency, posts});
    await context.close();
  }
  writeFileSync(`${out}/report.json`, JSON.stringify({checks, measurements}, null, 2) + '\n');
  console.log(`${checks} play-shell and slow/offline feedback checks passed; no runs written.`);
} finally { await browser.close(); }
