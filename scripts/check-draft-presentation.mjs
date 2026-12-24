// Country Draft in the play frame, held in a real browser. Acknowledgements are local fixtures: this verifies
// what the board shows and asks for without writing a run. Every POST is answered or aborted here.
//
//   node --import tsx scripts/check-draft-presentation.mjs                  the board, the reveal, the result, a whole draft, German
//   node --import tsx scripts/check-draft-presentation.mjs --mobile-layout-only   three choices and three people on four phones
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const require = createRequire(import.meta.url);
const { createGame, openCountry, appoint, nextRound } = require('../src/lib/game-logic/country-draft/engine.ts');
const { draftView } = require('../src/lib/game-logic/country-draft/public-view.ts');
const { JOBS, fitStamp } = require('../src/lib/game-logic/country-draft/words.ts');
const installed = process.env.PLAYWRIGHT_MODULE;
if (!installed) throw new Error('Set PLAYWRIGHT_MODULE to an installed playwright-core/index.mjs.');
const { chromium } = await import(pathToFileURL(installed).href);
const base = process.env.COUNTRIVO_QA_BASE ?? 'http://localhost:3290';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('Local fixtures only.');
const initial = createGame(31);
const views = (locale) => {
  const people = draftView(openCountry(initial, 0), false, true, locale);
  let completed = initial;
  for (let round = 0; round < 5; round++) {
    const pick = initial.board.best[round];
    completed = appoint(openCountry(completed, pick.countryIdx), pick.poolIdx, pick.seat);
    if (round < 4) completed = nextRound(completed);
  }
  return { first: draftView(initial, false, true, locale), people, seated: draftView(completed, false, true, locale), done: draftView(nextRound(completed), true, true, locale) };
};
const { first, people, seated, done } = views('en');
const reply = (view, revision, extra = {}) => ({ status: 200, contentType: 'text/x-component', body: `0:{"a":"$@1","f":""}\n1:${JSON.stringify({ success: true, view, revision, sessionToken: `fixture-${revision}`, ...extra })}\n` });
let checks = 0;
const check = (ok, label) => { assert(ok, label); checks++; };
const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const mobileLayoutOnly = process.argv.includes('--mobile-layout-only');
const output = '.check-render/draft-presentation';
const mobileLayouts = [];
mkdirSync(output, { recursive: true });
const SCORED = /\b(?:fit|fame|points|natural|strong|plausible|thin|of 25|of 10|of 35)\b/i;
const inside = (page, selector, bottom) => page.locator(selector).evaluateAll((nodes, limit) => nodes.length > 0 && nodes.every(node => { const r = node.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= limit + 0.5; }), bottom);
const dockTop = page => page.locator('.play-dock').evaluate(node => node.getBoundingClientRect().top);
// The figure of a fresh result counts up: its final value stands in the sizer (ui/count-up.tsx).
const resultScore = page => page.locator('.result-score').evaluate(node => { const figure = node.querySelector('b'); return `${(figure.querySelector('.cu-size') ?? figure).textContent.trim()} ${node.querySelector('small')?.textContent ?? ''}`.trim(); });
const settle = page => page.waitForFunction(() => !document.querySelector('.play[data-telling="run"]') && !document.querySelector('[aria-busy="true"]'));
try {
  if (mobileLayoutOnly) {
    for (const viewport of [{ width: 360, height: 640 }, { width: 375, height: 667 }, { width: 390, height: 664 }, { width: 390, height: 844 }]) {
      const context = await browser.newContext({ viewport, reducedMotion: 'reduce', isMobile: true, hasTouch: true });
      const page = await context.newPage(); page.setDefaultTimeout(15000);
      const errors = []; let moves = 0, interceptedPosts = 0;
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/*', async route => {
        const request = route.request();
        if (request.method() !== 'POST') return new URL(request.url()).origin === new URL(base).origin ? route.continue() : route.abort();
        interceptedPosts++;
        if (!request.headers()['next-action']) return route.abort();
        let input; try { [input] = request.postDataJSON(); } catch { return route.abort(); }
        if (input?.action?.t !== 'open') return route.abort();
        moves++;
        return route.fulfill(reply(people, moves));
      });
      await page.goto(`${base}/games/country-draft/play?mode=practice`, { waitUntil: 'networkidle' });
      check(await page.locator('.dr-intro, .dr-rule-card, .dr-meters').count() === 0, 'A first draft opens without a rule card and without bonus meters');
      check(await page.locator('.dr-bonuses').count() === 0, 'No bonus is shown before the first seat is filled');
      check(await page.locator('.dr-seats > li').count() === 5 && await page.locator('.dr-seats > li[data-state="free"]').count() === 5, 'Five empty seats stand on top');
      check(await page.locator('.dr-country').count() === 3 && await inside(page, '.dr-country', await dockTop(page)), 'Three country choices stand fully above the dock');
      check(await inside(page, '.dr-teach', await dockTop(page)), 'The one teaching line is on the first screen');
      check(await page.locator('.dr-country').evaluateAll(cards => cards.every(card => card.scrollWidth <= card.clientWidth + 1 && [...card.querySelectorAll('b, small')].every(text => text.scrollWidth <= text.clientWidth + 1))), 'Country names fit their cards');
      check(await page.locator('.play-dock .btn').count() === 0 && await page.locator('.play-dock .play-hint').isVisible(), 'Before a choice the dock says what to do and offers no button');
      check(await page.locator('.dr-three svg').count() === 9, 'Every country shows the three people it brings as three figures');
      await page.screenshot({ path: `${output}/countries-${viewport.width}x${viewport.height}.png` });
      // The first tap takes the country: one move, and a second tap of the same finger seats nobody.
      await page.locator('.dr-country').first().dblclick();
      await page.locator('.dr-person').first().waitFor();
      check(moves === 1, `The first tap on a country takes it, and a double tap takes it once (${moves} moves)`);
      check(await page.locator('.play-dock .btn').count() === 0, 'Taking a country needs no second button');
      await page.locator('.dr-person').first().click({ force: true });
      check(await page.locator('.dr-person[aria-pressed="true"]').count() === 0 && await page.locator('.dr-people[data-arrived]').count() === 0, 'A tap that lands before the people have arrived chooses nobody');
      await page.locator('.dr-people[data-arrived]').waitFor();
      const dock = await dockTop(page);
      const layout = await page.locator('.dr-person').evaluateAll(cards => cards.map(card => {
        const box = card.getBoundingClientRect(), copy = card.querySelector('.dr-person-text');
        return { top: box.top, bottom: box.bottom, left: box.left, right: box.right, height: box.height, textFits: copy.scrollWidth <= copy.clientWidth + 1,
          receivesTap: document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.closest('.dr-person') === card };
      }));
      check(layout.length === 3, 'Exactly three people of the fixture are displayed');
      check(await page.evaluate(() => scrollY <= 1), 'The people step starts at the top without a scroll');
      check(layout.every(row => row.top >= 0 && row.bottom <= dock + 0.5 && row.left >= 0 && row.right <= viewport.width), 'All three people stand completely above the dock');
      check(layout.every((row, index) => index === 0 || row.top >= layout[index - 1].bottom + 7), 'Person rows are distinct and do not overlap');
      check(layout.every(row => row.height >= 44 && row.textFits && row.receivesTap), 'Every person is a target of at least 44 px whose name fits');
      check(await page.locator('.dr-person .dr-role').count() === 3, 'Every person shows what they were in a word');
      check(!SCORED.test(await page.locator('.dr-people').innerText()), 'People show no points and no fit before they are seated');
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'The people step has no horizontal overflow');
      check(await page.locator('.dr-seats button').count() === 0, 'No seat can be tapped before a person is chosen');
      await page.locator('.dr-person').last().click();
      const seats = page.locator('.dr-seats button.dr-seat');
      check(await seats.count() === 5, 'With a person in the hand every free seat can be tapped');
      check(await seats.evaluateAll(nodes => nodes.every(node => { const r = node.getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('button') === node; })), 'Seats are separate targets of at least 44 px');
      check(await page.locator('.play-dock .btn').count() === 0, 'A person alone locks nothing');
      await seats.nth(3).click();
      check(await page.locator('.play-dock .btn').innerText() === JOBS.en[3].seat(people.people[2].name), 'The one button says who is seated where');
      await seats.nth(1).click();
      check(await page.locator('.play-dock .btn').innerText() === JOBS.en[1].seat(people.people[2].name) && await page.locator('.dr-seats > li[data-state="chosen"]').count() === 1, 'The seat can change until the button is pressed');
      check(await page.locator('.play-dock .btn').evaluate(node => node.scrollWidth <= node.clientWidth + 1 && node.getBoundingClientRect().height >= 44), 'The button holds its whole sentence');
      await page.screenshot({ path: `${output}/people-${viewport.width}x${viewport.height}.png` });
      check(moves === 1, 'Choosing a person and trying seats adds no canonical move');
      check(errors.length === 0, `No mobile runtime errors: ${errors.join('; ')}`);
      mobileLayouts.push({ viewport, people: layout, canonicalMoves: moves, interceptedPosts, realMutationPosts: 0 });
      await context.close();
    }
  } else {
  for (const width of [320, 390, 1440]) for (const reducedMotion of ['reduce', 'no-preference']) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    let posts = 0;
    await page.route('**/*', async route => {
      if (route.request().method() !== 'POST') return route.continue(); if (!route.request().headers()['next-action']) return route.fulfill({ status: 204 });
      const view = [people, seated, done, first][Math.min(posts++, 3)];
      return route.fulfill(reply(view, posts));
    });
    await page.goto(`${base}/games/country-draft/play?mode=practice`, { waitUntil: 'networkidle' });
    await page.locator('.dr-country').first().click();
    await page.locator('.dr-people[data-arrived]').waitFor();
    await page.locator('.dr-person').first().click();
    const seatNames = await page.locator('.dr-seats .dr-seat-job').allInnerTexts();
    check(JSON.stringify(seatNames) === JSON.stringify(JOBS.en.map(job => job.name)), 'The five seats carry the five job names');
    check(!SCORED.test(await page.locator('.dr-top').innerText()) && !/\d/.test(await page.locator('.dr-top').innerText()), 'Seats reveal no points and no fit before somebody sits');
    await page.locator('.dr-seats button.dr-seat').first().click();
    await page.locator('.play-dock .btn').click();
    await page.locator('.dr-reveal').waitFor();
    const landed = seated.seats[seated.lastSeat];
    // With reduced motion the telling ends in the tick it began: within a frame everything stands, and nothing ever animates.
    if (reducedMotion === 'reduce') {
      check(await page.locator('.rv-truth, .rv-gap, .rv-verdict').evaluateAll(nodes => nodes.every(node => getComputedStyle(node).animationName === 'none')), 'With reduced motion nothing of a reveal animates');
      await page.waitForTimeout(60);
      check(await page.locator('.play[data-telling="run"]').count() === 0 && await page.locator('.rv-verdict').evaluateAll(nodes => nodes.length > 0 && nodes.every(node => getComputedStyle(node).visibility === 'visible')), 'With reduced motion a seat is told at once');
    }
    await settle(page);
    check(await page.locator('.dr-reveal .dr-stamp').innerText().then(text => text.toLowerCase() === fitStamp(landed.fit, 'en').toLowerCase()), 'The reveal stamps the fit word of the seat');
    await page.waitForFunction(points => document.querySelector('.dr-reveal .dr-points .cu-live')?.textContent === points, String(landed.points));
    check(await page.locator('.dr-reveal .dr-points').evaluate(node => node.querySelector('b').textContent.startsWith('+') && node.querySelector('small').textContent === 'of 35'), 'The reveal counts up to the points of the seat, against their maximum');
    check(await page.locator('.dr-reveal .dr-parts').innerText() === `${landed.fit} of 25 for the job, ${landed.fame} of 10 for fame`, 'The reveal shows fit and fame against their maximums');
    check(await page.locator('.dr-reveal .dr-note').innerText() === `${landed.note}.`, 'One line says what the person was');
    check(await page.locator('.dr-bonuses li[data-state]').count() === 3 && await page.locator('.dr-bonuses i').count() === 0, 'The three bonuses stand once a seat is filled, in words and without dots');
    check(await page.locator('.dr-bonuses').evaluate(list => { const shown = [...list.querySelectorAll('li[data-state]')].filter(item => getComputedStyle(item).display !== 'none'); return shown.every(item => /\d of \d|fits/.test(item.querySelector('span[aria-hidden]')?.textContent ?? '')) && (shown.length === 0) === !list.querySelector('.dr-bonuses-label'); }), 'Every bonus that is still open says how far it is, and a lost one is gone');
    check(await page.locator('.play-score b').innerText() === String(seated.score), 'The bar holds the canonical score of the cabinet');
    check(await page.locator('.play-dock .btn').innerText() === 'See your cabinet', 'After the fifth seat the button opens the cabinet');
    // The way on opens 350 ms after the verdict (use-telling.ts): an impatient second tap cannot skip a round.
    await page.waitForTimeout(450);
    await page.locator('.play-dock .btn').click();
    await page.locator('.result-hero').waitFor();
    const best = [...done.seats].sort((a, b) => b.points - a.points || b.fit - a.fit || a.round - b.round)[0];
    check(await page.locator('.result-headline').innerText().then(text => text.replace(/\s+/g, ' ').trim() === `${JOBS.en[best.seat].as(best.person.name)}, ${best.points} of 35`), 'The headline is the best seat of this cabinet');
    check(await resultScore(page) === `${done.score} of 195`, 'The result keeps the canonical score');
    check(await page.getByRole('button', { name: /^(Share result|Challenge a friend)$/ }).isEnabled(), 'The one share is available');
    check(await page.locator('.dr-seats-picture:visible').count() === 1 && await page.locator('.dr-seats-picture:visible > li[data-state="filled"]').count() === 5, 'The picture of the result is the cabinet of five');
    check(await page.locator('.dr-rv-seat').count() >= 5 && await page.locator('.result-review .dr-rv-seat').count() === 5, 'The review tells all five seats');
    check(await page.locator('.result-review .dr-rv-why').evaluateAll(nodes => nodes.every(node => node.textContent.trim().length > 20)), 'Every seat of the review has its sentence');
    check(await page.locator('.dr-rv-sums li').count() === 4, 'The review sums the seats and names the three bonuses');
    check(await page.locator('.dr-map').getAttribute('aria-label').then(label => done.seats.every(pick => label.includes(pick.country.name))), 'The map names the five countries it fills');
    check(await page.locator('.dr-detail').count() === 3 && await page.locator('.dr-detail[open]').count() === 0, 'Passed people, the best draft and the records wait behind closed disclosures');
    check(await page.locator('.dr-detail > summary').evaluateAll(nodes => nodes.every(node => node.getBoundingClientRect().height >= 44)), 'Every disclosure is a target of at least 44 px');
    check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `No horizontal overflow at ${width}`);
    await page.screenshot({ path: `${output}/result-${width}-${reducedMotion}.png`, fullPage: true });
    // A result takes no press for 700 ms after it has come (src/features/play/press-guard.ts); this check is faster than a hand.
    await page.waitForTimeout(750);
    await page.getByRole('button', { name: 'One more', exact: true }).click();
    await page.locator('.dr-country').first().waitFor();
    check(await page.locator('.result-hero').count() === 0 && await page.locator('.play-score b').innerText() === '0' && await page.locator('.dr-seats > li[data-state="free"]').count() === 5, 'Another draft resets result, score and seats together');
    check(errors.length === 0, `No browser errors: ${errors.join('; ')}`);
    await context.close();
  }

  // One whole draft against the engine: what the board asks for, step by step.
  const fullContext = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const fullPage = await fullContext.newPage();
  let simulated = initial;
  let moves = 0;
  let resetNext = false;
  await fullPage.route('**/*', async route => {
    if (route.request().method() !== 'POST') return route.continue(); if (!route.request().headers()['next-action']) return route.fulfill({ status: 204 });
    const [input] = route.request().postDataJSON();
    const action = input?.action;
    moves++;
    if (resetNext) simulated = initial;
    else if (action?.t === 'open') simulated = openCountry(simulated, action.c);
    else if (action?.t === 'appoint') simulated = appoint(simulated, action.i, action.s);
    else if (action?.t === 'next') simulated = nextRound(simulated);
    else if (!action) simulated = initial;
    else throw new Error(`Unexpected fixture action: ${JSON.stringify(action)}`);
    return route.fulfill(reply(draftView(simulated, true), resetNext ? 0 : moves, { success: !resetNext, reset: resetNext }));
  });
  await fullPage.goto(`${base}/games/country-draft/play?mode=practice`, { waitUntil: 'networkidle' });
  await fullPage.locator('.game-help-trigger').click();
  const help = await fullPage.locator('.game-help-panel').innerText();
  check(/up to 25/.test(help) && /up to 10/.test(help), 'The help sheet states both parts of a seat’s points');
  check(JOBS.en.every(job => help.includes(job.name) && help.includes(job.wants)), 'The help sheet says what each of the five jobs asks for');
  check(['+8', '+6', 'plausible fit', 'three parts of the world', 'before 1900'].every(part => help.includes(part)), 'The help sheet explains the three bonuses');
  await fullPage.locator('.game-help-close').click();
  check(await fullPage.locator('.dr-teach').isVisible(), 'Round one carries the one teaching line');
  let clicks = 0;
  const press = async locator => { await locator.click(); clicks++; };
  for (let round = 0; round < 5; round++) {
    if (round > 0) check(await fullPage.locator('.dr-teach').count() === 0, 'The teaching line stays on round one');
    check(await fullPage.locator('.dr-person').count() === 0, 'People are shown only after a country is taken');
    await press(fullPage.locator('.dr-country').first());
    await fullPage.locator('.dr-people[data-arrived]').waitFor();
    check(await fullPage.locator('.dr-country').count() === 0, 'A taken country cannot be changed');
    await press(fullPage.locator('.dr-person').first());
    check(await fullPage.locator('.dr-seats button.dr-seat').count() === 5 - round, 'Only the seats that are still free can be tapped');
    if (round < 4) await press(fullPage.locator('.dr-seats button.dr-seat').first());
    else check(await fullPage.locator('.dr-seats > li[data-state="chosen"]').count() === 1, 'The last free seat is taken without a tap');
    await press(fullPage.locator('.play-dock .btn'));
    await fullPage.locator('.dr-reveal').waitFor();
    await fullPage.waitForTimeout(150);
    await settle(fullPage);
    check(await fullPage.locator('.dr-reveal .dr-parts').textContent().then(text => /^\d+ of 25 for the job, \d+ of 10 for fame$/.test(text)), 'The reveal shows fit and fame against their maximums');
    check(await fullPage.locator('.play-score b').innerText() === String(draftView(simulated).score), 'The bar follows the canonical score after every seat');
    check(await fullPage.locator('.play-dock .btn').innerText() === (round === 4 ? 'See your cabinet' : 'Next country'), 'The button says what comes next');
    await fullPage.waitForTimeout(400);
    await press(fullPage.locator('.play-dock .btn'));
    await settle(fullPage);
  }
  check(clicks === 24 && moves === 15, `A complete draft needs exactly 24 intentional taps and 15 canonical commits (${clicks} taps, ${moves} commits)`);
  check(await resultScore(fullPage) === `${draftView(simulated).score} of 195`, 'The complete flow shows the simulated score');
  check((await fullContext.cookies()).every(cookie => cookie.name !== 'cv_draft_rules_seen'), 'No cookie remembers a rule card that no longer exists');
  await fullPage.waitForTimeout(750);
  await fullPage.getByRole('button', { name: 'One more', exact: true }).click();
  await fullPage.locator('.dr-country').first().waitFor();
  resetNext = true;
  await fullPage.locator('.dr-country').first().click();
  await fullPage.getByText('Practice was updated. Here is a fresh board.', { exact: true }).waitFor();
  check(await fullPage.getByRole('button', { name: 'Try again', exact: true }).count() === 0, 'A reset never offers to retry stale indices');
  check(await fullPage.locator('.dr-person').count() === 0 && await fullPage.locator('.play-score b').innerText() === '0', 'A reset shows only the fresh canonical board');
  await fullContext.close();

  // German: the same board, every word of it.
  const german = views('de');
  const germanContext = await browser.newContext({ viewport: { width: 390, height: 664 }, reducedMotion: 'reduce', locale: 'de-DE' });
  const germanPage = await germanContext.newPage();
  let germanPosts = 0;
  await germanPage.route('**/*', async route => {
    if (route.request().method() !== 'POST') return route.continue(); if (!route.request().headers()['next-action']) return route.fulfill({ status: 204 });
    const [input] = route.request().postDataJSON();
    check(input?.locale === 'de' || input === 'de' || germanPosts > 2, 'A German page asks the server in German');
    return route.fulfill(reply([german.people, german.seated, german.done][Math.min(germanPosts++, 2)], germanPosts));
  });
  await germanPage.goto(`${base}/de/games/country-draft/play?mode=practice`, { waitUntil: 'networkidle' });
  check(JSON.stringify(await germanPage.locator('.dr-seats .dr-seat-job').allInnerTexts()) === JSON.stringify(JOBS.de.map(job => job.name)), 'The seats carry the German job names');
  check(await germanPage.locator('.play-dock .play-hint').innerText() === 'Wähl ein Land', 'The German dock says to choose a country');
  await germanPage.locator('.dr-country').first().click();
  await germanPage.locator('.dr-people[data-arrived]').waitFor();
  await germanPage.locator('.dr-person').first().click();
  check(JSON.stringify(await germanPage.locator('.dr-person .dr-role').allInnerTexts()) === JSON.stringify(german.people.people.map(person => person.role)), 'People show their German role');
  await germanPage.locator('.dr-seats button.dr-seat').nth(1).click();
  check(await germanPage.locator('.play-dock .btn').innerText() === JOBS.de[1].seat(german.people.people[0].name), 'The German button seats a person in German');
  await germanPage.locator('.play-dock .btn').click();
  await germanPage.locator('.dr-reveal').waitFor();
  await germanPage.waitForTimeout(150);
  await settle(germanPage);
  const germanSeat = german.seated.seats[german.seated.lastSeat];
  check(await germanPage.locator('.dr-reveal .dr-stamp').textContent().then(text => text.toLowerCase() === fitStamp(germanSeat.fit, 'de').toLowerCase()), 'The stamp is German');
  check(await germanPage.locator('.dr-reveal .dr-note').textContent() === `${germanSeat.note}.` && germanSeat.note !== seated.seats[seated.lastSeat].note, 'The line of the reveal is the German note of the person');
  await germanPage.waitForTimeout(450);
  await germanPage.locator('.play-dock .btn').click();
  await germanPage.locator('.result-hero').waitFor();
  const page = await germanPage.locator('.play').innerText();
  check(!/\b(?:Leader|Army|Money|Voice|Science|Natural fit|Strong fit|Thin fit|No fit|Your five|points)\b/.test(page), 'A German result carries no English word of the game');
  check(await germanPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'The German result has no horizontal overflow');
  await germanPage.screenshot({ path: `${output}/result-de-390.png`, fullPage: true });
  await germanContext.close();
  }
  if (mobileLayoutOnly) writeFileSync(`${output}/mobile-layout-report.json`, JSON.stringify({ checks, scope: 'Four small phone layouts; every POST intercepted, canonical open acknowledgement synthetic.', writesToDatabase: 0, mobileLayouts }, null, 2) + '\n');
  else writeFileSync(`${output}/report.json`, JSON.stringify({ checks, writesToDatabase: 0, widths: [320, 390, 1440], motion: ['reduce', 'no-preference'], locales: ['en', 'de'] }, null, 2));
  console.log(`Draft ${mobileLayoutOnly ? 'mobile layout' : 'presentation'}: ${checks} checks passed; every tested game acknowledgement is a local fixture.`);
} finally { await browser.close(); }
