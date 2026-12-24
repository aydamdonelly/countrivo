import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

if (!process.env.PLAYWRIGHT_MODULE) throw new Error('Set PLAYWRIGHT_MODULE to an existing playwright-core/index.mjs.');
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const base = process.env.COUNTRIVO_QA_BASE ?? 'http://localhost:3290';
const out = '.check-render/performance';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const measurements = [];
const dailyCount = JSON.parse(readFileSync('src/data/game-registry.json', 'utf8')).filter(game => game.availableModes?.includes('daily')).length;
try {
  for (const width of [390, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.setDefaultNavigationTimeout(15000);
    let blockedPosts = 0;
    await page.route('**/*', route => {
      if (route.request().method() === 'POST') {blockedPosts++; return route.abort('blockedbyclient');}
      return route.continue();
    });
    // 23 December 2026: the next game needs no navigation any more, its board stands in the first HTML of the home.
    const first = await page.goto(base, { waitUntil: 'domcontentloaded' });
    const html = await first.text();
    assert(/class="home-tile" data-game="[a-z-]+" data-state="now"/.test(html), 'The first HTML names the game on the board');
    const onBoard = await page.locator('.home-tile[data-state="now"]').getAttribute('data-game');
    assert(html.includes(`data-game="${onBoard}"`) && await page.locator('.play-site .play-page h1').first().isVisible(), 'The board of the next game is part of the first HTML');
    console.log(`${width}px: the board of ${onBoard} is in the first HTML`);
    const tiles = page.locator('.home-tiles .home-tile');
    assert.equal(await tiles.count(), dailyCount, `All ${dailyCount} daily games must be present (from the registry)`);
    const columns = await page.locator('.home-tiles').evaluate(grid => getComputedStyle(grid).gridTemplateColumns.split(' ').length);
    // One column on phones, two from 640 px, three from 768 px (src/features/home/home.css).
    assert.equal(columns, width < 640 ? 1 : width < 768 ? 2 : 3, 'Tiles use one phone column, two from 640 px and three from 768 px');
    const firstRowVisible = await page.locator('.play-site .play-page h1').first().evaluate(node => node.getBoundingClientRect().bottom <= innerHeight);
    assert(firstRowVisible, 'The headline over the board is fully visible in the first viewport');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'The page fits its viewport');
    // 24 December 2026: a tile is no longer fetched because it has been in the window. Nine tiles were nine pages
    // nobody had asked for, each with its own look at the database. It is fetched whole when it is reached for:
    // a pointer over it, a finger on it or the focus, and the click that follows must be as fast as before.
    const tile = page.getByRole('link', {name:'Play today’s Country Draft', exact:true});
    const asked = [];
    page.on('request', request => { if (new URL(request.url()).pathname === '/games/country-draft' && request.headers().rsc === '1') asked.push(request.headers()['next-router-prefetch'] ? 'ahead' : 'whole'); });
    await page.waitForTimeout(600);
    await tile.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1200);
    assert.deepEqual(asked, [], 'A tile in the window is not fetched before anyone reaches for it');
    const warmed = page.waitForResponse(response => new URL(response.url()).pathname === '/games/country-draft' && response.request().headers().rsc === '1' && !response.request().headers()['next-router-prefetch']);
    if (width < 640) await tile.focus(); else await tile.hover();
    await warmed;
    console.log(`${width}px: nothing fetched for a tile in view; the whole page fetched on ${width < 640 ? 'focus' : 'hover'}`);
    const fetched = asked.length;
    const openedAt = performance.now();
    await tile.click();
    // The first step of a draft is headed "Take a country" since the December rebuild.
    await page.getByRole('heading', {name:'Take a country', exact:true}).waitFor();
    const navigationMs = Math.round(performance.now() - openedAt);
    assert(navigationMs < 1200, `Prefetched navigation took ${navigationMs}ms at ${width}px`);
    assert(asked.includes('whole') && asked.length === fetched, `The click used the page fetched on intent and asked for nothing more (${asked.join(', ')})`);
    assert.equal(await page.locator('.dr-country').count(), 3, 'Country Draft starts directly on its three country choices');
    assert.equal(await page.locator('.game-help-panel').evaluateAll(nodes => nodes.filter(node => getComputedStyle(node).display !== 'none').length), 0, 'Rules are optional and closed on entry');
    measurements.push({width, columns, navigationMs, blockedPosts});
    console.log(`${width}px: ${dailyCount} games, ${columns} columns; game opened in ${navigationMs}ms; no rulewall or moves sent`);
    await context.close();
  }
  const context = await browser.newContext({viewport:{width:390,height:844}});
  const page = await context.newPage();
  await page.route('**/*', route => route.request().method() === 'POST' ? route.abort('blockedbyclient') : route.continue());
  // 25 November 2026: practice lives once, on /practice, not as a bar under every home tile.
  await page.goto(`${base}/practice`, {waitUntil:'networkidle'});
  const practice = page.getByRole('link', {name:'Practice GeoWordle', exact:true});
  const prefetched = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/games/geo-wordle/play' && url.searchParams.get('mode') === 'practice' && response.request().headers().rsc === '1' && !response.request().headers()['next-router-prefetch'];
  });
  await practice.focus();
  // Next can leave a consumed Flight stream open; the real click below proves the cache is usable.
  await prefetched;
  let clickRscRequests = 0;
  page.on('request', request => {
    const url = new URL(request.url());
    if(url.pathname === '/games/geo-wordle/play' && url.searchParams.get('mode') === 'practice' && request.headers().rsc === '1')clickRscRequests++;
  });
  const openedAt = performance.now();
  await practice.press('Enter');
  await page.locator('.gw-map').waitFor();
  await page.getByRole('combobox', {name:'Country', exact:true}).waitFor();
  const navigationMs = Math.round(performance.now() - openedAt);
  assert(navigationMs < 1200, `Intent-prefetched GeoWordle practice took ${navigationMs}ms`);
  assert.equal(clickRscRequests, 0, 'Keyboard intent cached the full dynamic payload: click needs no RSC round trip');
  measurements.push({width:390,kind:'keyboard-intent-geowordle-practice',navigationMs,clickRscRequests});
  console.log(`390px: keyboard intent warmed full GeoWordle practice; opened in ${navigationMs}ms.`);
  await context.close();
  writeFileSync(`${out}/navigation.json`, JSON.stringify(measurements, null, 2) + '\n');
} finally { await Promise.race([browser.close(), new Promise(resolve => setTimeout(resolve, 5000))]); }
process.exit(0);
