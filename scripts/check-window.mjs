// Every daily game stands whole in the window: the board, and the bottom bar with its button or its hint, without
// scrolling and without one lying over the other. In a real browser, local only, makes no move.
//
//   COUNTRIVO_QA_BASE=http://localhost:3600 PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs node scripts/check-window.mjs
//
// The sizes are visible windows, not screens: an iPhone SE in Safari with its bars (375 x 553), small and usual
// phones, a tablet, and the windows of common laptops. The home has its header and the day above the board; there the
// bar with the buttons must stand in the window and most of the second card above it.
// A window of a laptop is also used: the two boards made of cards leave no empty band above the bar.
// A phone on its side has the bar beside the board instead of below it: it covers nothing and stands whole in the window,
// and a board that is taller than such a window scrolls under it by a strip at most.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const base = process.env.COUNTRIVO_QA_BASE ?? 'http://localhost:3600';
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) throw new Error('local servers only');
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const games = JSON.parse(readFileSync('src/data/game-registry.json', 'utf8')).filter(game => game.daily !== false && game.modes?.includes?.('daily') !== false).map(game => game.slug);
const PHONES = ['375x553', '360x640', '390x664', '375x667', '393x852'], TABLETS = ['700x860', '744x1038', '768x954', '820x1180'], WIDE = [...TABLETS, '1024x768', '1180x745', '1280x720', '1366x650', '1440x900', '1536x730', '1920x950'];
const SIDEWAYS = ['568x320', '667x375', '844x340', '844x390', '932x430'];
const DRILLS = new Set(['speed-flags', 'capital-quiz']);
let checks = 0;
const faults = [];
const check = (ok, text) => { checks += 1; if (!ok) faults.push(text); };

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  for (const locale of ['en', 'de']) for (const size of [...PHONES, ...WIDE]) {
    const [width, height] = size.split('x').map(Number), phone = width < 700;
    const context = await browser.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone, reducedMotion: 'reduce', locale: locale === 'de' ? 'de-DE' : 'en-GB' });
    const page = await context.newPage();
    await page.route('**/*', route => route.request().method() === 'POST' ? route.abort() : route.continue());
    for (const slug of [...games.filter(name => !DRILLS.has(name)), null]) {
      const path = `${locale === 'de' ? '/de' : ''}${slug ? `/games/${slug}` : ''}` || '/';
      await page.goto(base + path, { waitUntil: 'load' });
      await page.locator('.play-dock').waitFor();
      const seen = await page.evaluate(async () => {
        const box = selector => { const node = document.querySelector(selector); if (!node) return null; const { top, bottom } = node.getBoundingClientRect(); return { top, bottom }; };
        const cards = [...document.querySelectorAll('.play-stage .hl-card')].map(card => card.getBoundingClientRect());
        // the figures under Stat Guesser's ruler, as the browser draws them (scripts/check-stat-scale.ts reckons every other scale)
        const figures = [...document.querySelectorAll('.sg-end, .sg-scale i')].filter(node => node.getClientRects().length).map(node => node.getBoundingClientRect()).sort((a, b) => a.left - b.left);
        const tight = figures.slice(1).map((rect, index) => rect.left - figures[index].right).filter(gap => gap < 4);
        // Where the table begins is a number in play-shell.css (--play-top): the frame takes the window less that.
        const play = document.querySelector('.play'), table = document.querySelector('.play-table');
        const top = () => { const probe = document.createElement('i'); probe.style.cssText = 'position:absolute;visibility:hidden;width:0;height:var(--play-top, 0px)'; play.append(probe); const { height } = probe.getBoundingClientRect(); probe.remove(); return height; };
        const begins = table.getBoundingClientRect().top + scrollY, says = top(), dock = box('.play-dock'), stage = box('.play-stage');
        // the same game with the head of the home above it, as it stands there when it is the next one of the day
        const home = play.hasAttribute('data-home');
        play.dataset.home = '';
        await new Promise(done => setTimeout(done, 40)); // with reduced motion a changed height arrives a moment later
        const under = table.getBoundingClientRect().height - (innerHeight - top());
        if (!home) { delete play.dataset.home; await new Promise(done => setTimeout(done, 40)); }
        return { begins, says, under, tight, dock, stage, window: innerHeight, over: document.documentElement.scrollWidth - innerWidth,
          second: cards[1] ? { top: cards[1].top, height: cards[1].height } : null };
      });
      const where = `${size} ${path}`;
      if (slug === 'stat-guesser') check(seen.tight.length === 0, `${where}: figures under the ruler are ${seen.tight.map(gap => Math.round(gap)).join(', ')} px apart`);
      check(seen.over <= 0, `${where}: ${seen.over} px wider than the window`);
      if (!slug && width < 1024) check(Math.abs(seen.begins - seen.says) <= 1, `${where}: the game begins at ${Math.round(seen.begins)} px, --play-top says ${Math.round(seen.says)}`);
      if (slug && width < 1024) check(seen.dock.bottom >= seen.window - 1, `${where}: ${Math.round(seen.window - seen.dock.bottom)} px of window are empty under the bottom bar`);
      if (TABLETS.includes(size) && height >= 930) check(seen.under <= 1, `${where}: on the home the game is ${Math.round(seen.under)} px taller than the window leaves`);
      check(seen.dock.bottom <= seen.window + 1, `${where}: the bottom bar ends ${Math.round(seen.dock.bottom - seen.window)} px below the window`);
      if (slug) check(seen.stage.bottom <= seen.dock.top + 1, `${where}: the bottom bar lies over ${Math.round(seen.stage.bottom - seen.dock.top)} px of the board`);
      else if (seen.second) check(Math.min(seen.dock.top, seen.window) - seen.second.top >= seen.second.height * 0.6, `${where}: only ${Math.round(Math.min(seen.dock.top, seen.window) - seen.second.top)} of ${Math.round(seen.second.height)} px of the second card stand over the bar`);
    }
    await context.close();
  }
  // The line that offers the other language stands in the header: over the home, and nowhere while a game runs on its own page.
  for (const size of ['390x664', '390x844', '820x1180', '1100x800', '1440x900']) {
    const [width, height] = size.split('x').map(Number);
    const context = await browser.newContext({ viewport: { width, height }, isMobile: width < 700, hasTouch: width < 700, reducedMotion: 'reduce', locale: 'de-DE' });
    const page = await context.newPage();
    await page.route('**/*', route => route.request().method() === 'POST' ? route.abort() : route.continue());
    for (const path of ['/', '/games/geo-wordle', '/games/stat-guesser']) {
      await page.goto(base + path, { waitUntil: 'load' });
      await page.locator('.play-dock').waitFor();
      const seen = await page.evaluate(() => {
        const play = document.querySelector('.play'), probe = document.createElement('i');
        probe.style.cssText = 'position:absolute;visibility:hidden;width:0;height:var(--play-top, 0px)';
        play.append(probe);
        const says = probe.getBoundingClientRect().height, offer = document.querySelector('.language-offer');
        probe.remove();
        return { says, begins: document.querySelector('.play-table').getBoundingClientRect().top + scrollY, dock: document.querySelector('.play-dock').getBoundingClientRect().bottom, window: innerHeight, offered: Boolean(offer), offer: offer?.getClientRects().length ?? 0 };
      });
      const where = `${size} ${path} with the other language offered`;
      check(seen.offered, `${where}: the line is not there`);
      if (width < 1024) check(Math.abs(seen.begins - seen.says) <= 1, `${where}: the game begins at ${Math.round(seen.begins)} px, --play-top says ${Math.round(seen.says)}`);
      check(seen.dock <= seen.window + 1, `${where}: the bottom bar ends ${Math.round(seen.dock - seen.window)} px below the window`);
      if (width < 1024) check(seen.dock >= seen.window - 1, `${where}: ${Math.round(seen.window - seen.dock)} px of window are empty under the bottom bar`);
    }
    await context.close();
  }
  // Blind Pick and Country Draft are made of cards that could be any height: in the windows of laptops they once left
  // up to two fifths of the board empty. What is measured is the room between the last thing to see and the bar.
  for (const locale of ['en', 'de']) for (const size of ['1280x720', '1366x650', '1280x800', '1440x858']) {
    const [width, height] = size.split('x').map(Number);
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', locale: locale === 'de' ? 'de-DE' : 'en-GB' });
    const page = await context.newPage();
    await page.route('**/*', route => route.request().method() === 'POST' ? route.abort() : route.continue());
    for (const slug of ['blind-pick', 'country-draft']) {
      const path = `${locale === 'de' ? '/de' : ''}/games/${slug}`;
      await page.goto(base + path, { waitUntil: 'load' });
      await page.locator('.play-dock').waitFor();
      await page.waitForTimeout(150);
      const free = await page.evaluate(() => {
        let low = 0;
        for (const node of document.querySelectorAll('.play-stage *')) {
          if (node.closest('.sr-only') || !node.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
          const own = [...node.childNodes].some(child => child.nodeType === 3 && child.textContent.trim()), style = getComputedStyle(node);
          if (own || node.matches('img, svg') || style.backgroundColor !== 'rgba(0, 0, 0, 0)' || style.borderTopWidth !== '0px') low = Math.max(low, node.getBoundingClientRect().bottom);
        }
        return document.querySelector('.play-dock').getBoundingClientRect().top - low;
      });
      check(free <= 110, `${size} ${path}: ${Math.round(free)} px of the board stand empty above the bar`);
      if (process.argv.includes('--print')) console.log(`${size} ${path}: ${Math.round(free)} px free`);
    }
    await context.close();
  }
  for (const locale of ['en', 'de']) for (const size of SIDEWAYS) {
    const [width, height] = size.split('x').map(Number);
    const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', locale: locale === 'de' ? 'de-DE' : 'en-GB' });
    const page = await context.newPage();
    await page.route('**/*', route => route.request().method() === 'POST' ? route.abort() : route.continue());
    for (const slug of games) {
      const path = `${locale === 'de' ? '/de' : ''}/games/${slug}`, where = `${size} ${path}`;
      await page.goto(base + path, { waitUntil: 'load' });
      await page.locator('.play-dock').waitFor();
      const seen = await page.evaluate(() => {
        const box = selector => { const { top, right, bottom, left } = document.querySelector(selector).getBoundingClientRect(); return { top, right, bottom, left }; };
        return { stage: box('.play-stage'), dock: box('.play-dock'), window: innerHeight, over: document.documentElement.scrollWidth - innerWidth };
      });
      check(seen.over <= 0, `${where}: ${seen.over} px wider than the window`);
      check(seen.dock.left >= seen.stage.right - 1, `${where}: the button does not stand beside the board (from ${Math.round(seen.dock.left)}, the board ends at ${Math.round(seen.stage.right)})`);
      check(seen.dock.top >= 0 && seen.dock.bottom <= seen.window + 1, `${where}: the column with the button does not end in the window (${Math.round(seen.dock.bottom)} of ${seen.window})`);
      check(seen.stage.bottom - seen.window <= height * 0.34, `${where}: ${Math.round(seen.stage.bottom - seen.window)} px of the board lie below the window`);
    }
    await context.close();
  }
} finally { await browser.close(); }
if (faults.length) { console.error(faults.join('\n')); console.error(`Window: ${faults.length} of ${checks} checks failed`); process.exit(1); }
console.log(`Window: ${checks} checks passed`);
