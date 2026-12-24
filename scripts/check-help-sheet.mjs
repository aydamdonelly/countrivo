// The help sheet of a board ("How to play", src/ui/game-help.tsx) in a real browser. Local only, makes no move.
//
//   COUNTRIVO_QA_BASE=http://localhost:3600 PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs node --import tsx scripts/check-help-sheet.mjs
//
// Holds, on 390 x 664, 360 x 640 and 1440 x 900, in English and German:
//   - no step picture is asked for before the sheet opens; opened, each of the three is there at 600 x 450,
//     the German sheet takes the German files
//   - the sheet does not move when the pictures arrive (they are held back here, the sheet is measured before and after)
//   - on a phone all three steps with their pictures stand on the screen without scrolling, also for a game that
//     brings more (Country Draft, Blind Pick: their extras start below the steps)
//   - it closes with the cross, with Escape and with a tap outside, and the focus is back on the question mark
//   - while it is open the keys of the game are dead (Higher or Lower: an arrow makes no call)
//   - question mark and cross are at least 44 px, every game and the ten-flag quiz have their own sheet
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { helpSteps, stepPicture, tableGames } = require('../src/content/table.ts');

const base = process.env.COUNTRIVO_QA_BASE ?? 'http://localhost:3600';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('This check is local only.');
if (!process.env.PLAYWRIGHT_MODULE) throw new Error('Set PLAYWRIGHT_MODULE to an installed playwright-core/index.mjs.');
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);

const SIZES = [[390, 664], [360, 640], [1440, 900]];
const BOARDS = [...tableGames('en').map(game => ({ topic: game.slug, path: `/games/${game.slug}/play?mode=practice` })), { topic: 'flag-ten', path: '/games/flag-quiz/play?mode=practice&region=europe' }];
let checks = 0;
const failures = [];
const ok = (condition, message) => { checks += 1; if (!condition) failures.push(message); };

const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : { channel: 'chrome' });
const PANEL = '.game-help-panel';
const isOpen = page => page.locator(PANEL).evaluate(node => node.matches(':popover-open'));
const opened = page => page.waitForFunction(selector => document.querySelector(selector)?.matches(':popover-open'), PANEL, { timeout: 5000 });
const closed = page => page.waitForFunction(selector => !document.querySelector(selector)?.matches(':popover-open'), PANEL, { timeout: 5000 });
const loaded = page => page.waitForFunction(selector => { const images = [...document.querySelectorAll(`${selector} .step-pic img`)]; return images.length === 3 && images.every(image => image.complete && image.naturalWidth > 0); }, PANEL, { timeout: 15000 });
const focusOn = (page, selector) => page.evaluate(sel => document.activeElement?.matches(sel) ?? false, selector);

try {
  for (const locale of ['en', 'de']) for (const [width, height] of SIZES) {
    const phone = width < 700, where = `${locale} ${width}x${height}`;
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone, serviceWorkers: 'block', locale: locale === 'de' ? 'de-DE' : 'en-US', timezoneId: 'Europe/Berlin' });
    const asked = [];
    let hold = 0;
    await context.route('**/*', async route => {
      const url = route.request().url();
      if (!url.startsWith(`${base}/`) && !url.startsWith('data:') && !url.startsWith('blob:')) return route.abort();
      if (new URL(url).pathname.startsWith('/howto/')) { asked.push(new URL(url).pathname); if (hold) await new Promise(done => setTimeout(done, hold)); }
      return route.continue();
    });
    const page = await context.newPage();
    const prefix = locale === 'de' ? '/de' : '';

    for (const board of BOARDS) {
      const at = `${where} ${board.topic}`;
      asked.length = 0;
      // The first board of every size is opened slowly, to see whether the sheet moves when its pictures arrive.
      const slow = board === BOARDS[0];
      await page.goto(`${base}${prefix}${board.path}`, { waitUntil: 'networkidle' });
      const trigger = page.locator('.game-help-trigger');
      ok(await trigger.count() === 1, `${at}: one question mark`);
      if (await trigger.count() !== 1) continue;
      ok(!(await isOpen(page)) && await page.locator(PANEL).evaluate(node => getComputedStyle(node).display === 'none'), `${at}: the sheet is closed on entry`);
      ok(asked.length === 0, `${at}: ${asked.length} step pictures asked for before the sheet was opened`);
      const mark = await trigger.boundingBox();
      ok(mark.width >= 44 && mark.height >= 44, `${at}: the question mark is ${mark.width} x ${mark.height}`);

      hold = slow ? 700 : 0;
      await trigger.click();
      await opened(page);
      const before = await page.locator(PANEL).boundingBox();
      const boxes = await page.locator(`${PANEL} .step-pic`).evaluateAll(nodes => nodes.map(node => { const box = node.getBoundingClientRect(); return [Math.round(box.width), Math.round(box.height)]; }));
      if (slow) ok(await page.locator(`${PANEL} .step-pic img`).evaluateAll(images => images.every(image => !image.complete || image.naturalWidth === 0)), `${at}: the pictures were there before they could be`);
      await loaded(page).catch(() => ok(false, `${at}: the three pictures did not load`));
      hold = 0;
      const after = await page.locator(PANEL).boundingBox();
      ok(boxes.length === 3 && boxes.every(([w, h]) => w >= 120 && Math.abs(w * 3 / 4 - h) <= 1), `${at}: the picture boxes are ${JSON.stringify(boxes)} before the pictures arrive`);
      ok(Math.abs(before.y - after.y) < 0.5 && Math.abs(before.height - after.height) < 0.5 && Math.abs(before.x - after.x) < 0.5, `${at}: the sheet moved when the pictures arrived (${JSON.stringify(before)} to ${JSON.stringify(after)})`);

      const steps = helpSteps(board.topic, locale);
      const shown = await page.locator(`${PANEL} .game-help-steps > li`).evaluateAll(items => items.map(item => ({ text: item.querySelector('.step-line span:last-child')?.textContent ?? '', src: new URL(item.querySelector('img')?.currentSrc ?? 'about:blank').pathname, natural: [item.querySelector('img')?.naturalWidth, item.querySelector('img')?.naturalHeight] })));
      ok(shown.length === 3 && shown.every((item, index) => item.text === steps[index]), `${at}: the sheet does not show the three steps of the table`);
      ok(shown.every((item, index) => item.src === stepPicture(board.topic, index, locale)), `${at}: pictures ${shown.map(item => item.src)}`);
      ok(shown.every(item => item.natural[0] === 600 && item.natural[1] === 450), `${at}: a picture is not 600 x 450`);

      // All three steps on the screen, nothing cut, nothing to scroll for them.
      const fit = await page.locator(PANEL).evaluate(panel => {
        const box = panel.getBoundingClientRect(), list = panel.querySelector('.game-help-steps').getBoundingClientRect();
        const cut = [...panel.querySelectorAll('.game-help-steps li, .game-help-steps .step-line')].some(node => node.scrollWidth > node.clientWidth + 1);
        return { top: box.top, bottom: box.bottom, left: box.left, right: box.right, stepsBottom: list.bottom, scrolls: panel.scrollHeight > panel.clientHeight + 1, more: !!panel.querySelector('.game-help-more'), cut, moreTop: panel.querySelector('.game-help-more')?.getBoundingClientRect().top ?? null };
      });
      ok(fit.top >= 0 && fit.left >= 0 && fit.right <= width && fit.bottom <= height, `${at}: the sheet leaves the screen`);
      ok(fit.stepsBottom <= fit.bottom && fit.stepsBottom <= height, `${at}: the third step ends at ${Math.round(fit.stepsBottom)}, the screen at ${height}`);
      ok(fit.more || !fit.scrolls, `${at}: a sheet with three steps and nothing more scrolls`);
      ok(!fit.more || fit.moreTop >= fit.stepsBottom, `${at}: what the game adds does not stand below the steps`);
      ok(!fit.cut, `${at}: a step is cut`);

      // Focus goes to the cross; Escape closes and gives it back.
      const cross = page.locator(`${PANEL} .game-help-close`);
      const crossBox = await cross.boundingBox();
      ok(crossBox.width >= 44 && crossBox.height >= 44, `${at}: the cross is ${crossBox.width} x ${crossBox.height}`);
      ok(await focusOn(page, '.game-help-close'), `${at}: the focus is not on the cross of the open sheet`);

      if (board.topic === 'higher-or-lower') {
        // The arrows are the calls of this game: with the sheet open they do nothing.
        await page.keyboard.press('ArrowUp');
        await page.keyboard.press('ArrowDown');
        await page.waitForTimeout(250);
        ok(await page.locator('.hl[data-state="open"]').count() === 1 && await page.locator('.hl-call[aria-pressed="true"]').count() === 0 && await isOpen(page), `${at}: an arrow made a call while the sheet was open`);
      }

      await page.keyboard.press('Escape');
      await closed(page).catch(() => ok(false, `${at}: Escape does not close the sheet`));
      ok(await focusOn(page, '.game-help-trigger'), `${at}: after Escape the focus is not back on the question mark`);

      if (slow || board.topic === 'country-draft') {
        await trigger.click(); await opened(page);
        await cross.click();
        await closed(page).catch(() => ok(false, `${at}: the cross does not close the sheet`));
        ok(await focusOn(page, '.game-help-trigger'), `${at}: after the cross the focus is not back on the question mark`);
        await trigger.click(); await opened(page);
        // A tap outside: the corner of the screen the sheet does not cover.
        const panel = await page.locator(PANEL).boundingBox();
        const outside = panel.y + panel.height + 6 < height ? { x: width / 2, y: height - 3 } : { x: 3, y: height / 2 };
        ok(outside.x < panel.x || outside.y > panel.y + panel.height, `${at}: no place outside the sheet to tap`);
        if (phone) await page.touchscreen.tap(outside.x, outside.y); else await page.mouse.click(outside.x, outside.y);
        await closed(page).catch(() => ok(false, `${at}: a tap outside does not close the sheet`));
        ok(await page.locator('.play[data-phase="live"]').count() === 1 && await page.locator('[aria-busy="true"]').count() === 0, `${at}: the tap outside reached the board`);
      }
    }
    await context.close();
  }
} finally {
  await browser.close();
}

if (failures.length) { console.error(failures.map(line => `FAIL ${line}`).join('\n')); console.error(`${failures.length} of ${checks} checks failed`); process.exit(1); }
console.log(`Help sheet: ${checks} checks passed (${BOARDS.length} boards, ${SIZES.length} sizes, 2 languages)`);
