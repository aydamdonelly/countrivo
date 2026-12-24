import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

if (!process.env.PLAYWRIGHT_MODULE) throw new Error('Set PLAYWRIGHT_MODULE to an existing playwright-core/index.mjs.');
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const browser = await chromium.launch({headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const base = process.env.COUNTRIVO_QA_BASE ?? 'http://localhost:3290';
const measurements = [];
try {
  for (const width of [390, 1440]) {
    const context = await browser.newContext({viewport:{width,height:900}});
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    let posts = 0;
    let unblock;
    const held = new Promise(resolve => {unblock = resolve;});
    await page.route('**/*', async route => {
      if (route.request().method() === 'POST' && route.request().headers()['next-action']) {
        posts++;
        await held;
        await route.abort('failed');
      } else await route.continue();
    });
    await page.goto(`${base}/games/geo-wordle/play?mode=practice`, {waitUntil:'domcontentloaded'});
    const input = page.getByRole('combobox', {name:'Country',exact:true});
    await page.waitForFunction(() => {const input=document.getElementById('geo-guess');return input&&Object.keys(input).some(key=>key.startsWith('__reactProps'));});
    await input.fill('France');
    const start = performance.now();
    // The table redesign (23 December 2026): the button names the country, the waiting guess stands in the row it will fill.
    await page.getByRole('button', {name:'Guess France',exact:true}).click();
    await page.locator('.gw-row[data-state="waiting"]').filter({hasText:'France'}).waitFor();
    const feedbackMs = Math.round(performance.now() - start);
    assert(feedbackMs < 250, `Pending choice took ${feedbackMs}ms at ${width}px`);
    assert.equal(await page.locator('.gw-row[data-state="waiting"]').locator('.gw-km, .gw-dir, .gw-band').count(),0,'No unconfirmed distances or directions');
    // While a guess saves the field keeps its focus and takes no second guess (check-geowordle-clarity: "Pending input
    // stays focused and cannot submit another guess"); the earlier promise of typing ahead was dropped with that rule.
    assert(await input.isEnabled()&&await input.getAttribute('readonly')!==null,'The field stays in place and takes no second guess while one saves');
    await input.press('Enter');
    assert.equal(posts,1,'Nothing sends another answer before the first commit');
    unblock();
    const alert = page.getByRole('alert').filter({hasText:/\S/}).first();
    await alert.waitFor();
    assert(/not|again|try/i.test(await alert.textContent()),`A failed save is told in words: ${await alert.textContent()}`);
    assert.equal(await page.locator('.gw-row[data-state="waiting"]').count(),0,'An unconfirmed pending row must be removed on failure');
    assert.equal(await page.locator('.gw-row[data-state="told"]').count(),0,'A failed guess invents no row');
    await page.waitForFunction(() => !document.getElementById('geo-guess')?.readOnly);
    await input.fill('Japan');
    assert(await page.getByRole('button',{name:'Guess Japan',exact:true}).isEnabled(),'Retry must become available');
    measurements.push({width,feedbackMs,posts,heldWhileSaving:true});
    await context.close();
  }
  mkdirSync('.check-render/performance',{recursive:true});
  writeFileSync('.check-render/performance/geo-response.json',JSON.stringify(measurements,null,2)+'\n');
  console.log(JSON.stringify(measurements,null,2));
} finally {await browser.close();}
