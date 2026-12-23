// The crowd standing on the real play pages, in real windows (review finding S1).
//
// The first version of the block sat above the share button and cost 132 to 140 px of the first screen: on a phone
// in a browser the share button was cut, on a 720 px laptop window the "Up next" card left the screen. The rule since:
// the standing never sits above a control. This check finishes a daily on the real page, once without a standing and
// once with one, and compares where everything lands when the result arrives:
//   - the share button, the invitation and (from 1024 px) the card, the leaderboard and the next game do not move;
//   - the share button is inside the window at 375x667 and 390x664, the "Up next" card inside 1280x720;
//   - the standing itself is displayed once, after the share button on a phone and under the leaderboard on a desktop.
// The same rule on fixture pages at eight sizes: scripts/check-crowd-standing-ui.mjs.
//
// Local only. Every action POST is answered in the browser from a fixture; no move reaches the server, nothing is saved.
//   COUNTRIVO_QA_BASE=http://localhost:3290 PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs node --import tsx scripts/check-crowd-standing-fold.mjs
import assert from 'node:assert/strict';
import Module, { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const load = Module._load;
Module._load = function (name, parent, main) { return name === 'server-only' ? {} : load.call(this, name, parent, main); };
const { gameModule: higher } = require('../src/games/higher-or-lower/module.ts');
const { higherView } = require('../src/server/quick-sessions.ts');
const { gameModule: geo } = require('../src/games/geo-wordle/module.ts');
const { geoWordleView } = require('../src/lib/game-logic/geo-wordle/engine.ts');
const { createGame, openCountry, appoint, nextRound } = require('../src/lib/game-logic/country-draft/engine.ts');
const { draftView } = require('../src/lib/game-logic/country-draft/public-view.ts');
const { getTodayDateKey } = require('../src/lib/daily-seed.ts');
const { CROWD_FORMATS, crowdStanding } = require('../src/server/crowd-math.ts');
Module._load = load;

const base = process.env.COUNTRIVO_QA_BASE ?? 'http://localhost:3290';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('This check is local only.');
if (!process.env.PLAYWRIGHT_MODULE) throw new Error('Set PLAYWRIGHT_MODULE to an installed playwright-core/index.mjs.');

const day = getTodayDateKey();
let higherState = higher.create(73, 'daily', day);
while (!higher.done(higherState)) higherState = higher.reduce(higherState, higherState.rev ? {t: 'advance', ui: true} : {t: 'guess', c: 'higher'});
const geoState = geo.create(73, 'daily', day);
const geoFinished = geo.reduce(geoState, {t: 'guess', iso3: geoState.answerIso3});
let draftState = createGame(73);
for (let seat = 0; seat < 5; seat++) draftState = nextRound(appoint(openCountry(draftState, 0), 0, seat));
const draft = draftView(draftState);

/** An invented population in the shape of a real one: a hill over the buckets of the game's own format. No real count is in it. */
function fixtureCrowd(slug, value) {
  const format = CROWD_FORMATS.get(slug);
  const middle = (format.buckets - 1) / 2;
  const counts = Array.from({length: format.buckets}, (_, bucket) => [format.start + bucket * format.step, 12 + Math.round(60 * (1 - Math.abs(bucket - middle) / middle))]);
  const standing = crowdStanding(format, {total: counts.reduce((sum, [, runs]) => sum + runs, 0), counts}, value);
  assert(standing, `${slug}: the fixture population is large enough for a standing`);
  return standing;
}
// `sort` is the stored "higher is better" value the standing is computed from (GeoWordle: 7 minus the guesses).
// It follows the score the card shows, so the sentence fits the result: which of its three forms a day's
// fixture gets is up to the engines, and all three are one line of the same height.
const higherPoints = Number.parseInt(higher.scoreLabel(higherState), 10);
assert(Number.isFinite(higherPoints), 'Higher or Lower: the score label starts with the points');
const scenarios = {
  'country-draft': {slug: 'country-draft', view: draft, control: '.dr-country-card', score: `${draft.score} / 195`, raw: draft.score, max: 195, sort: draft.score},
  'higher-or-lower': {slug: 'higher-or-lower', view: higherView(higherState, 'daily', day), control: '.qr-call', score: higher.scoreLabel(higherState), raw: higherPoints, max: 13, sort: higherPoints},
  'geo-wordle': {slug: 'geo-wordle', view: geoWordleView(geoFinished), control: '.gw-input button', score: '1/6', raw: 1, max: 6, sort: 6},
};
// What has to be inside the window when the result arrives. `share` and `next` are the sizes the review named;
// `sentence` is the standing's own line, which a phone still shows without scrolling on the two plain cards.
// GeoWordle's card carries the answer map: on a phone its share button is below the first screen with or without
// the standing, so there it only has to stay where it is.
const cases = [
  {slug: 'country-draft', width: 375, height: 667, inside: ['share', 'sentence']},
  {slug: 'country-draft', width: 390, height: 664, inside: ['share', 'sentence']},
  {slug: 'country-draft', width: 1280, height: 720, inside: ['share', 'next']},
  {slug: 'higher-or-lower', width: 375, height: 667, inside: ['share', 'sentence']},
  {slug: 'higher-or-lower', width: 390, height: 664, inside: ['share', 'sentence']},
  {slug: 'higher-or-lower', width: 1280, height: 720, inside: ['share', 'next']},
  {slug: 'geo-wordle', width: 375, height: 667, inside: []},
  {slug: 'geo-wordle', width: 1280, height: 900, inside: ['share']},
];

function runFor(scenario, id, withStanding) {
  return {id, gameSlug: scenario.slug, mode: 'daily', dailyDate: day, scoreRaw: scenario.raw, scoreMax: scenario.max, scoreDisplay: scenario.score, scoreSortValue: scenario.sort, scoreNormalized: 50,
    rankDaily: null, percentile: null, isPersonalBest: false, resultJson: {qaFixture: true}, completedAt: new Date().toISOString(), dailyNameCount: 6, rankPreview: {rank: 3, playerCount: 7},
    leaderboard: {available: true, playerCount: 6, entries: [{runId: 111, displayName: 'Atlas Player', scoreDisplay: 'Ahead', scoreSortValue: scenario.sort + 2, rank: 1, countryCode: 'DE'},
      {runId: 112, displayName: 'River Player', scoreDisplay: 'Ahead', scoreSortValue: scenario.sort + 1, rank: 2}, {runId: 113, displayName: 'Coast Player', scoreDisplay: 'Behind', scoreSortValue: scenario.sort - 1, rank: 4}]},
    ...(withStanding ? {crowd: fixtureCrowd(scenario.slug, scenario.sort)} : {})};
}
// A string that starts with a dollar sign is a reference in the action's wire format, so a value such as "$4.2 bn" is escaped.
const wire = value => `0:{"a":"$@1","f":""}\n1:${JSON.stringify(value, (_key, item) => typeof item === 'string' && item.startsWith('$') ? `$${item}` : item)}\n`;

/** Viewport boxes of everything the rule is about, and the one standing that is displayed. */
const measure = () => {
  const box = node => { if (!node) return null; const b = node.getBoundingClientRect(); return {top: Math.round(b.top * 10) / 10, bottom: Math.round(b.bottom * 10) / 10, height: Math.round(b.height * 10) / 10}; };
  const one = selector => document.querySelector(selector);
  // Reachable: the point in the middle of the control belongs to the control, so nothing lies over it.
  const reachable = node => { if (!node) return false; const b = node.getBoundingClientRect(); const at = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!at && (at === node || node.contains(at)); };
  const copies = [...document.querySelectorAll('.rc-crowd')];
  const shown = copies.filter(node => node.getClientRects().length > 0);
  const block = shown[0] ?? null;
  return {
    inner: innerHeight, overflow: document.documentElement.scrollWidth > innerWidth + 1, split: getComputedStyle(one('.rp-wrap')).display === 'grid',
    card: box(one('.rp-wrap > .a-card')), share: box(one('.rc-foot .btn')), shareReachable: reachable(one('.rc-foot .btn')), join: box(one('.rc-join')),
    entry: box(one('.leaderboard-entry')), next: box(one('.a-next .next-card')), nextReachable: reachable(one('.a-next .next-card')),
    copies: copies.length, shown: shown.length,
    block: block ? {...box(block), home: block.closest('.a-card') ? 'card' : block.closest('.a-lb') ? 'column' : 'elsewhere', text: block.querySelector('.rc-crowd-line').textContent, line: box(block.querySelector('.rc-crowd-line'))} : null,
  };
};

const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const browser = await chromium.launch({headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const out = '.check-render/crowd-standing-fold';
mkdirSync(out, {recursive: true});
let checks = 0;
function check(value, label) { assert(value, label); checks++; }
const same = (a, b) => !!a && !!b && Math.abs(a.top - b.top) <= 0.5 && Math.abs(a.bottom - b.bottom) <= 0.5;
const span = box => box ? `${box.top} to ${box.bottom}` : 'absent';

/** Finishes the scenario's daily on the real page with a fixture answer and measures the screen once it has come to rest. */
async function arrive(scenario, viewport, withStanding, shot) {
  const context = await browser.newContext({viewport, reducedMotion: 'reduce'});
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  let posts = 0;
  try {
    await page.route('**/*', async route => {
      if (route.request().method() !== 'POST') return route.continue();
      if (!route.request().headers()['next-action']) return route.fulfill({status: 204});
      posts++;
      if (posts > 1) return route.abort('blockedbyclient');
      return route.fulfill({status: 200, contentType: 'text/x-component', body: wire({success: true, view: scenario.view, revision: 50, sessionToken: 'qa-fold-fixture', run: runFor(scenario, 900000200, withStanding), publishedName: null})});
    });
    await page.goto(`${base}/games/${scenario.slug}/play?mode=daily`, {waitUntil: 'networkidle'});
    if (scenario.slug === 'geo-wordle') await page.getByRole('combobox', {name: 'Country', exact: true}).fill('France');
    await page.locator(scenario.control).first().click();
    await page.locator('.leaderboard-entry').waitFor();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    // The result scrolls itself into place, and anything that joins the screen late has to be in the measurement.
    // Images below the first screen load lazily and are not waited for; the loop below waits for the boxes to rest.
    await page.waitForTimeout(1200);
    let seen = null, before = '';
    for (let turn = 0; turn < 40 && !seen; turn++) {
      const now = await page.evaluate(measure);
      if (JSON.stringify(now) === before) seen = now; else { before = JSON.stringify(now); await page.waitForTimeout(200); }
    }
    assert(seen, `${scenario.slug} ${viewport.width}x${viewport.height}: the result screen came to rest`);
    if (shot) await page.screenshot({path: shot});
    return {...seen, posts, errors};
  } finally { await context.close(); }
}

const report = [];
try {
  for (const {slug, width, height, inside} of cases) {
    const scenario = scenarios[slug], viewport = {width, height}, name = `${slug} ${width}x${height}`, wide = width >= 1024;
    const without = await arrive(scenario, viewport, false, null);
    const seen = await arrive(scenario, viewport, true, `${out}/${slug}-${width}x${height}.png`);
    const b = seen.block;
    check(without.errors.length === 0 && seen.errors.length === 0, `${name}: no client exceptions: ${[...without.errors, ...seen.errors].join('; ')}`);
    check(without.posts === 1 && seen.posts === 1, `${name}: one intercepted action each time, nothing else was sent`);
    check(!without.overflow && !seen.overflow, `${name}: no horizontal overflow`);
    check(without.split === wide && seen.split === wide, `${name}: ${wide ? 'two columns' : 'one column'}`);
    check(without.copies === 0 && without.block === null, `${name}: the baseline shows no standing`);
    check(seen.copies === 2 && seen.shown === 1 && !!b, `${name}: with a standing exactly one of its two copies is displayed`);
    check(/^(Better than \d+% of all [\d,]+ runs|Best score of all [\d,]+ runs|How all [\d,]+ runs scored)$/.test(b.text), `${name}: it reads "${b.text}"`);
    // Nothing above the standing moves: this is what the first version broke.
    check(same(seen.share, without.share), `${name}: the share button is where it is without the standing (${span(without.share)}, with it ${span(seen.share)})`);
    check(same(seen.join, without.join), `${name}: the invitation is where it is without the standing (${span(without.join)}, with it ${span(seen.join)})`);
    check(seen.card.top === without.card.top, `${name}: the card starts where it starts without the standing`);
    if (wide) {
      check(b.home === 'column' && b.top >= seen.entry.bottom, `${name}: the standing sits in the leaderboard column, under the leaderboard`);
      check(seen.card.height === without.card.height, `${name}: the card is as tall as without the standing (${without.card.height}px, with it ${seen.card.height}px)`);
      check(same(seen.next, without.next), `${name}: the "Up next" card is where it is without the standing (${span(without.next)}, with it ${span(seen.next)})`);
      check(same(seen.entry, without.entry), `${name}: the leaderboard is where it is without the standing`);
    } else {
      check(b.home === 'card' && b.top >= seen.share.bottom && b.bottom <= seen.card.bottom, `${name}: the standing closes the card, under the share button`);
      const growth = Math.round((seen.card.height - without.card.height) * 10) / 10;
      check(growth > 0 && growth <= 125, `${name}: the card grows by ${growth}px below its share button, no more than 125`);
      check(Math.abs(seen.entry.top - without.entry.top - growth) <= 0.5, `${name}: the leaderboard moves down by those ${growth}px and nothing more`);
    }
    // And where the review asked for it, the control is inside the window and nothing lies over it.
    if (inside.includes('share')) check(seen.share.top >= 0 && seen.share.bottom <= seen.inner && seen.shareReachable, `${name}: the share button is inside the window and reachable (${span(seen.share)} of ${seen.inner})`);
    if (inside.includes('next')) check(seen.next.top >= 0 && seen.next.bottom <= seen.inner && seen.nextReachable, `${name}: the "Up next" card is inside the window and reachable (${span(seen.next)} of ${seen.inner})`);
    if (inside.includes('sentence')) check(b.line.top >= 0 && b.line.bottom <= seen.inner, `${name}: the sentence of the standing is inside the window (${span(b.line)} of ${seen.inner})`);
    report.push({game: slug, viewport, standing: b.home, sentence: b.text, share: [seen.share.top, seen.share.bottom], shareWithout: [without.share.top, without.share.bottom],
      next: [seen.next.top, seen.next.bottom], nextWithout: [without.next.top, without.next.bottom], block: [b.top, b.bottom], card: seen.card.height, cardWithout: without.card.height, window: seen.inner});
    console.log(`${name}: share ${span(seen.share)}, next ${span(seen.next)}, "${b.text}" in the ${b.home} at ${span(b)} of ${seen.inner}; without it share ${span(without.share)}, next ${span(without.next)}`);
  }
  writeFileSync(`${out}/report.json`, JSON.stringify({checks, day, fixtureNotice: 'Terminal views from the pure engines, an invented population, synthetic run ids. Every action was answered in the browser. No database writes.', report}, null, 2) + '\n');
  console.log(`${checks} crowd standing fold checks passed on the real play pages: nothing above the standing moved, and ${report.length} first screens are in ${out}. No move reached the server.`);
} finally { await browser.close(); }
