// Hold real RSC requests to verify click acknowledgement without replacing the page.
import assert from 'node:assert/strict';
import {mkdirSync, writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const base = process.env.COUNTRIVO_QA_BASE ?? 'http://localhost:3290';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('This check is local only.');
if (!process.env.PLAYWRIGHT_MODULE) throw new Error('Set PLAYWRIGHT_MODULE to an installed playwright-core/index.mjs.');
const {chromium} = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const browser = await chromium.launch({headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const out = '.check-render/navigation-feedback';
mkdirSync(out, {recursive: true});
const measurements = [];
let checks = 0;
function check(value, label) {assert(value, label); checks++;}

try {
  const cases = [
    // 23 December 2026: one frame for every page. The mark in the header, the home's tiles and the practice
    // page's tiles are links (the address is read from the link); every game has the same bar with one way back.
    {kind:'logo', from:'/games/country-draft/leaderboard', selector:'.site-header .wm', content:'.lbp', path:'/', query:''},
    {kind:'game-tile', from:'/', selector:'.home-tile[data-game="country-draft"] .home-tile-link', content:'.table-home', path:'/games/country-draft', query:''},
    {kind:'practice', from:'/practice', selector:'.practice-page [data-game="geo-wordle"] .practice-tile-link', content:'.practice-page', path:'/games/geo-wordle/play', query:'mode=practice'},
    {kind:'back', from:'/games/geo-wordle/play?mode=practice', selector:'.play-bar a.play-back', content:'.play', path:'/practice', query:''},
    {kind:'draft-back', from:'/games/country-draft/play?mode=practice', selector:'.play-bar a.play-back', content:'.play', path:'/practice', query:''},
    {kind:'quick-back', from:'/games/higher-or-lower/play?mode=practice', selector:'.play-bar a.play-back', content:'.play', path:'/practice', query:''},
    // 23 December 2026: the leaderboard page is `.lbp`. Its day switch, the card that leads to the game and
    // the board picker (always open now, no disclosure to open first) are the same three ways out of it.
    {kind:'date-link', from:'/games/country-draft/leaderboard', selector:'.lbp-days a[aria-label="The day before"]', content:'.lbp'},
    {kind:'shared-button', from:'/games/country-draft/leaderboard', selector:'.lbp-next .next-game-card', content:'.lbp', path:'/games/country-draft', query:''},
    {kind:'switch-game', from:'/games/country-draft/leaderboard', selector:'.lbp-picker a[href^="/games/geo-wordle/leaderboard"]', content:'.lbp', path:'/games/geo-wordle/leaderboard'},
  ];
  // COUNTRIVO_NAV_KINDS=game-tile,practice runs a part of the cases; the whole list is the check.
  const only = process.env.COUNTRIVO_NAV_KINDS?.split(',');
  for (const {width, reducedMotion} of [{width:320,reducedMotion:'reduce'}, {width:1440,reducedMotion:'reduce'}, {width:390,reducedMotion:'no-preference'}]) {
    for (const {kind, from, selector, content, path, query} of cases.filter(test => (reducedMotion === 'reduce' || test.kind === 'practice') && (!only || only.includes(test.kind)))) {
      const context = await browser.newContext({viewport: {width, height: 900}, reducedMotion});
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      let release;
      const held = new Promise(resolve => {release = resolve;});
      let rscRequests = 0, blockedPosts = 0, documentRequests = 0;
      let targetPath = path, targetQuery = query;
      let clicked = false;
      await page.route('**/*', async route => {
        const request = route.request();
        // Usage analytics may queue a write; none is allowed out of this read-only suite.
        if (request.method() === 'POST') {blockedPosts++; return route.abort('blockedbyclient');}
        const url = new URL(request.url());
        if (clicked && request.isNavigationRequest() && request.resourceType() === 'document') documentRequests++;
        url.searchParams.delete('_rsc');
        if (request.headers().rsc === '1' && url.pathname === targetPath && (targetQuery === undefined || url.searchParams.toString() === targetQuery)) {
          rscRequests++;
          await held;
        }
        return route.continue();
      });
      let intents = 0;
      page.on('request', request => {
        const url = new URL(request.url()); url.searchParams.delete('_rsc');
        if (request.headers().rsc === '1' && url.pathname === targetPath && (targetQuery === undefined || url.searchParams.toString() === targetQuery)) intents++;
      });
      try {
        await page.goto(`${base}${from}`, {waitUntil: 'domcontentloaded'});
        const link = page.locator(selector);
        const destination = new URL(await link.getAttribute('href'), base);
        targetPath = destination.pathname;
        targetQuery = destination.searchParams.toString();
        // The request for the destination may leave when the link comes into view or when it takes the focus, whichever is
        // first. It is counted from the first moment of the page (`intents`): a listener set up only now could miss one
        // that left a moment ago, and the focus would not send a second.
        // A focus before React has taken the link over is not heard by it: wait until the link has its handlers.
        await page.waitForFunction(selector => { const node = document.querySelector(selector); return !!node && Object.keys(node).some(key => key.startsWith('__reactProps')); }, selector);
        await link.focus();
        for (const until = Date.now() + 15000; intents === 0 && rscRequests === 0;) {
          if (Date.now() > until) throw new Error(`${kind} at ${width} px: no RSC request for ${targetPath}?${targetQuery} although the link is in view and has the focus`);
          await page.waitForTimeout(25);
        }
        const before = await link.evaluate(node => ({width:node.offsetWidth, height:node.offsetHeight, text:[...node.childNodes].filter(child => !child.classList?.contains('navigation-status')).map(child => child.textContent).join('')}));
        // 24 December 2026: a link at rest carries no status of its own; the page has one status region for every navigation.
        check(await link.evaluate(node => node.querySelector('.navigation-status, [role="status"]') === null), 'A link at rest carries no status region');
        check(await page.evaluate(() => { const regions = document.querySelectorAll('.navigation-announcer[role="status"]'); return regions.length === 1 && regions[0].textContent === '' && !regions[0].closest('a'); }), 'One empty status region waits outside every link');
        clicked = true;
        await link.evaluate(node => {document.documentElement.dataset.navigationClickedAt = String(performance.now()); node.click();});
        await page.waitForFunction(selector => {
          const link = document.querySelector(selector);
          if (!link?.querySelector('.navigation-status[data-pending]')?.textContent.includes('Opening')) return false;
          document.documentElement.dataset.navigationFeedbackMs = String(performance.now() - Number(document.documentElement.dataset.navigationClickedAt));
          return true;
        }, selector);
        const feedbackMs = Number(await page.locator('html').getAttribute('data-navigation-feedback-ms'));
        check(feedbackMs < 250, `${kind}: pending navigation is visible promptly (${feedbackMs.toFixed(1)}ms)`);
        check(await link.evaluate(node => getComputedStyle(node).opacity === '1'), 'Pending label stays visible');
        check(await link.evaluate(node => node.querySelector('.navigation-status')?.getAttribute('aria-hidden') === 'true' && node.querySelector('[role="status"]') === null), 'The mark in the link is for the eye only');
        await page.waitForFunction(() => document.querySelector('.navigation-announcer')?.textContent.includes('Opening'));
        check(await page.locator('.navigation-announcer').evaluate(node => node.getAttribute('role') === 'status' && node.getAttribute('aria-atomic') === 'true'), 'The shared status region speaks the pending navigation');
        check(await link.evaluate(node => getComputedStyle(node).outlineWidth === '2px'), 'The whole clicked control acknowledges navigation');
        check(await link.evaluate((node, before) => node.offsetWidth === before.width && node.offsetHeight === before.height, before), 'The clicked control keeps its layout size');
        check(await link.evaluate((node, before) => [...node.childNodes].filter(child => !child.classList?.contains('navigation-status')).map(child => child.textContent).join('') === before.text, before), 'The original destination label remains');
        if(kind === 'game-tile' || kind === 'practice')check(await link.evaluate(node => {
          const title = node.querySelector('.home-tile-title, .practice-tile-copy b'), label = node.querySelector('.navigation-status-label');
          if(!title || !label)return false;
          const range = document.createRange(); range.selectNodeContents(title);
          return range.getBoundingClientRect().bottom <= label.getBoundingClientRect().top;
        }), 'The pending message never overlaps the game title');
        check(await page.locator(content).isVisible(), 'Existing page remains visible during navigation');
        if (reducedMotion === 'reduce') check(await link.evaluate(node => node.getAnimations({subtree:true}).every(animation => animation.playState !== 'running' || Number(animation.effect?.getTiming().duration) <= 1)), 'Reduced motion leaves feedback static');
        else {
          check(await link.locator('.navigation-status-mark').evaluate(node => getComputedStyle(node).animationName === 'navigation-direction'), 'Pending direction is graphic, while the title stays still');
          check(await link.locator('.clay-object').evaluate(node => getComputedStyle(node).animationIterationCount === '1'), 'The clay acknowledgement is finite');
          await link.evaluate(node => node.getAnimations({subtree:true}).forEach(animation => {animation.pause(); animation.currentTime = 240;}));
        }
        check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Pending navigation causes no horizontal overflow');
        await page.screenshot({path: `${out}/${kind}-${width}.png`, fullPage: true});
        check(rscRequests > 0, 'The navigation RSC request is actually held');
        release();
        await page.waitForURL(destination.href);
        check(await page.locator('a [aria-busy="true"]').count() === 0, 'Pending label settles after navigation');
        await page.waitForFunction(() => document.querySelector('.navigation-announcer')?.textContent === '');
        check(await page.locator('a .navigation-status').count() === 0, 'The shared status region and every link are quiet again after navigation');
        check(documentRequests === 0, 'Web navigation uses the client router without a document reload');
        if (reducedMotion === 'no-preference') {
          const map = page.locator('.gw-map');
          await map.waitFor();
          // The 440 ms arrival of the map belonged to the frame that the December rebuild replaced; the map of the new frame
          // stands at once. On the first turn the country field asks for a name with one pulse (gw-ask: 900 ms after 600 ms,
          // 2.5% larger at its peak). What is owed: nothing on the destination moves without end, the pulse happens once and
          // does not shift the field, and after it everything stands still. The box around the input carries it: Safari drops
          // the words of an empty input that was animated itself.
          const field = page.getByRole('combobox', {name:'Country', exact:true});
          const before = await field.boundingBox();
          check(await map.evaluate(node => node.getAnimations({subtree:true}).length === 0), 'The destination map stands at once');
          check(await page.locator('.play').evaluate(node => node.getAnimations({subtree:true}).every(animation => Number.isFinite(animation.effect?.getComputedTiming().endTime))), 'Nothing on the destination moves without end');
          check(await field.evaluate(node => { const style = getComputedStyle(node.closest('.field')); return style.animationName === 'gw-ask' && style.animationIterationCount === '1'; }), 'The country field asks once, with one pulse');
          await page.waitForTimeout(1700);
          const moving = await page.locator('.play').evaluate(node => node.getAnimations({subtree:true}).filter(animation => animation.playState === 'running').map(animation => `${animation.animationName ?? animation.transitionProperty} on .${String(animation.effect?.target?.className).slice(0, 30)}`));
          check(moving.length === 0, `After the pulse the destination stands still (${moving.join(', ')})`);
          const after = await field.boundingBox();
          check(Math.abs(after.x - before.x) < 1.5 && Math.abs(after.y - before.y) < 1.5 && Math.abs(after.width - before.width) < 6 && Math.abs(after.height - before.height) < 2, `The pulse leaves the field where it was (${JSON.stringify(before)} then ${JSON.stringify(after)})`);
        }
        measurements.push({width, kind, reducedMotion, feedbackMs, heldRscRequests: rscRequests, blockedPosts, documentRequests});
        console.log(`${width}px ${kind}: acknowledged in ${feedbackMs.toFixed(1)}ms; original content retained.`);
      } finally {release(); await context.close();}
    }
  }
  writeFileSync(`${out}/report.json`, JSON.stringify({checks, measurements}, null, 2) + '\n');
  console.log(`${checks} held-RSC navigation-feedback checks passed; all writes blocked.`);
} finally {await browser.close();}
