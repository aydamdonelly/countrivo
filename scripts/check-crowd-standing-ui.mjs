// The crowd standing in the real result screen: server-rendered markup first, then real
// browser pixels at phone and desktop sizes. No server, no database, no outside request:
// the page is a fixture string, and the browser gets every file from disk or gets nothing.
//
// The rule this check holds (review finding S1): the standing never sits above a control.
// In one column it closes the card, after the share button. From 1024 px it leaves the card and
// closes the leaderboard column. Every size is measured twice, with and without the standing:
// the share button, the invitation, the leaderboard and the next game must not move by a pixel
// more than that rule allows. Where they land in a real phone or laptop window is measured on
// the real play pages by scripts/check-crowd-standing-fold.mjs.
//
//   node --import tsx scripts/check-crowd-standing-ui.mjs                 markup checks only
//   PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs node --import tsx scripts/check-crowd-standing-ui.mjs
//
// The browser part reads the compiled CSS and the font of an existing build
// (COUNTRIVO_BUILD_DIR, default .next) and lays the current src/ui/result-panel.css over it.
import assert from 'node:assert/strict';
import Module from 'node:module';
import {existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {require as tsxRequire} from 'tsx/cjs/api';

const originalLoad = Module._load;
const originalCss = Module._extensions['.css'];
Module._extensions['.css'] = () => undefined;
Module._load = function(request, parent, isMain) {
  if (request === 'server-only') return {};
  if (request.endsWith('.css')) return {};
  if (/(?:^|\/)game-play-link$/.test(request)) return {GamePlayLink:({children, href, className}) => React.createElement('a', {href, className}, children)};
  if (/(?:^|\/)navigation-link$/.test(request)) return {NavigationLink:({children, href, className}) => React.createElement('a', {href, className}, children)};
  return originalLoad.call(this, request, parent, isMain);
};
let ResultPanel, runRank;
try {
  ({ResultPanel, runRank} = tsxRequire('../src/ui/result-panel.tsx', import.meta.url));
} finally {
  Module._load = originalLoad;
  if (originalCss) Module._extensions['.css'] = originalCss; else delete Module._extensions['.css'];
}
let checks = 0;
const check = (value, label) => {assert(value, label); checks++;};

// Aggregate shapes of 21 December 2026; no run, name or device is in these fixtures.
const crowds = {
  draft: {total: 1430, percent: 65, top: false, bars: [7, 16, 34, 55, 78, 78, 100, 72, 64, 49, 24, 6], you: 7, low: 'Under 80', high: '180 or more'},
  geoMiss: {total: 1356, percent: 0, top: false, bars: [100, 36, 53, 57, 48, 24, 6], you: 0, low: 'Missed', high: '1 guess'},
  pinpointTop: {total: 917, percent: 86, top: true, bars: [34, 15, 53, 51, 72, 63, 100, 72, 89, 44, 91], you: 10, low: 'Under 300', high: '1,200'},
  blind: {total: 708, percent: 88, top: false, bars: [29, 17, 16, 41, 35, 56, 73, 75, 83, 100, 71, 50, 42], you: 11, low: '+600 or more', high: 'Under +50'},
  flag: {total: 368, percent: 60, top: false, bars: [11, 17, 55, 74, 100, 89, 75, 83, 72, 43, 25, 25, 9, 17], you: 7, low: '2 or fewer', high: '15 or more'},
  stat: {total: 710, percent: 54, top: false, bars: [20, 32, 63, 78, 100, 98, 84, 53, 30, 18, 7], you: 5, low: 'Under 100', high: '550 or more'},
  higherLow: {total: 814, percent: 0, top: false, bars: [6, 12, 21, 34, 61, 74, 100, 91, 69, 31, 26], you: 1, low: '3 or fewer', high: '13'},
};
const day = '2026-12-21';
const run = patch => ({id: 900000001, gameSlug: 'country-draft', mode: 'daily', dailyDate: day, scoreRaw: 142, scoreMax: 195, scoreDisplay: '142', scoreSortValue: 142, scoreNormalized: 0.73,
  rankDaily: null, percentile: null, isPersonalBest: false, resultJson: {}, completedAt: `${day}T10:00:00.000Z`, displayName: null, ...patch});
const fixtures = [
  {key: 'draft', game: 'Country Draft', slug: 'country-draft', score: '142 / 195', run: run({rankPreview: {rank: 6, playerCount: 10}, crowd: crowds.draft}), line: 'Better than 65% of all 1,430 runs', join: true},
  {key: 'geo-miss', game: 'GeoWordle', slug: 'geo-wordle', score: 'X/6', outcome: 'Not this time', run: run({gameSlug: 'geo-wordle', displayName: 'Ada', rankDaily: 9, dailyNameCount: 9, crowd: crowds.geoMiss}), line: 'How all 1,356 runs scored', join: false},
  {key: 'pinpoint-top', game: 'Pinpoint', slug: 'pinpoint', score: '1,200 / 1,200', run: run({gameSlug: 'pinpoint', displayName: 'Ada', rankDaily: 1, dailyNameCount: 8, crowd: crowds.pinpointTop}), line: 'Best score of all 917 runs', join: false},
  {key: 'blind', game: 'Blind Pick', slug: 'blind-pick', score: '+86', run: run({gameSlug: 'blind-pick', displayName: 'guest-1a2b3c4d', rankDaily: 2, dailyNameCount: 9, crowd: crowds.blind}), line: 'Better than 88% of all 708 runs', join: true},
  {key: 'flag-no-place', game: 'Flag Quiz', slug: 'flag-quiz', score: '9 flags', run: run({gameSlug: 'flag-quiz', crowd: crowds.flag}), line: 'Better than 60% of all 368 runs', join: false},
  {key: 'stat', game: 'Stat Guesser', slug: 'stat-guesser', score: '310 / 600', run: run({gameSlug: 'stat-guesser', displayName: 'Ada', rankDaily: 3, dailyNameCount: 7, crowd: crowds.stat}), line: 'Better than 54% of all 710 runs', join: false},
  {key: 'higher-low', game: 'Higher or Lower', slug: 'higher-or-lower', score: '4 / 13', run: run({gameSlug: 'higher-or-lower', rankPreview: {rank: 10, playerCount: 10}, crowd: crowds.higherLow}), line: 'How all 814 runs scored', join: true},
  // No facts row at all: a GeoWordle miss has no target fact, and without a place today the score is followed by the share button.
  {key: 'geo-miss-no-place', game: 'GeoWordle', slug: 'geo-wordle', score: 'X/6', outcome: 'Not this time', run: run({gameSlug: 'geo-wordle', crowd: crowds.geoMiss}), line: 'How all 1,356 runs scored', join: false},
  // Review finding S2: a weak first run. "3rd of 7 today" stays, and the card does not add that 94% of all runs were better.
  {key: 'draft-low', game: 'Country Draft', slug: 'country-draft', score: '95 / 195', run: run({scoreRaw: 95, scoreDisplay: '95', scoreSortValue: 95, rankPreview: {rank: 3, playerCount: 7}, crowd: {...crowds.draft, percent: 6, you: 2}}), line: 'How all 1,430 runs scored', join: true},
];
const entry = React.createElement('div', {className: 'leaderboard-entry'}, React.createElement('p', {className: 't-meta text-mute'}, 'Leaderboard and name entry (fixture placeholder)'));
// The nine dailies in table order, so the captures show the real day-complete card (five cells over four on a phone).
const dailies = ['country-draft', 'geo-wordle', 'size-up', 'flag-mixer', 'higher-or-lower', 'pinpoint', 'stat-guesser', 'blind-pick', 'flag-quiz'].map(slug => ({slug, title: slug}));
const clock = {resetAt: Date.parse('2026-12-21T23:00:00Z'), serverNow: Date.parse('2026-12-21T10:00:00Z')};
const dayDone = {next: null, done: 9, total: 9, dayShare: 'fixture day', dateKey: day, dailies,
  scores: {'country-draft': '142 / 195', 'geo-wordle': '4/6', 'size-up': '431 of 600', 'flag-mixer': '412 of 600', 'higher-or-lower': '9 / 13', pinpoint: '820 / 1,200', 'stat-guesser': '310 / 600', 'blind-pick': '+86', 'flag-quiz': '9 flags'},
  activity: null, ...clock};
// The first daily of the day: the next game follows, as on the real screen. It is what the standing must not push down.
const dayOpen = slug => ({next: slug === 'geo-wordle' ? {slug: 'pinpoint', title: 'Pinpoint'} : {slug: 'geo-wordle', title: 'GeoWordle'}, done: 1, total: 9, dateKey: day, dailies, scores: {}, activity: null, ...clock});
function panel(fixture, {compact = false, mode = 'daily', rank = runRank(fixture.run), column = true} = {}) {
  return renderToStaticMarkup(React.createElement(ResultPanel, {mode, game: fixture.game, slug: fixture.slug, score: fixture.score, outcome: fixture.outcome, dateKey: day,
    rank, share: {text: 'fixture'}, daily: compact ? dayDone : dayOpen(fixture.slug), primaryAction: column ? entry : undefined}));
}
/** The same result as it was before the standing existed: the baseline every measurement is compared with. */
const bare = fixture => panel(fixture, {rank: runRank({...fixture.run, crowd: undefined})});
const text = html => html.replace(/<!--.*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const card = html => html.slice(html.indexOf('<section'), html.indexOf('</section>'));
/** The leaderboard column: everything between the card and the next game. */
const side = html => html.slice(html.indexOf('<div class="a-lb rp-primary">'), html.indexOf('<div class="a-next">'));
const position = (html, needle) => html.indexOf(needle);
const count = (html, needle) => html.split(needle).length - 1;
const BLOCK = '<div class="rc-crowd">';

// 1. runRank carries the standing and never invents a place.
const preview = runRank(fixtures[0].run);
check(preview.rank === 6 && preview.of === 10 && preview.named === false && preview.crowd === crowds.draft, 'an unnamed result keeps its preview place and gains the standing');
const named = runRank(fixtures[2].run);
check(named.rank === 1 && named.of === 8 && named.named === true && named.crowd === crowds.pinpointTop, 'a published result keeps its place and gains the standing');
const placeless = runRank(fixtures[4].run);
check(placeless.rank === null && placeless.named === undefined && placeless.crowd === crowds.flag, 'without a place today the standing still shows, and no name is asked for');
const hidden = runRank(run({displayName: 'Ada', rankDaily: 2, dailyNameCount: 5, moderationHidden: true, crowd: crowds.draft}));
check(hidden.rank === null && hidden.crowd === crowds.draft, 'a name under review shows no place, only the standing of the score');
check(runRank(run({mode: 'practice', crowd: crowds.draft})) === null && runRank(run({})) === null && runRank(null) === null, 'practice, a run without place or standing, and no run give nothing');
const plain = runRank(run({rankPreview: {rank: 3, playerCount: 7}}));
check(plain.rank === 3 && plain.of === 7 && plain.crowd === undefined, 'a result without a standing is what it was before');

// 2. Where the standing is: in the HTML twice, after the share button in the card and after the leaderboard in its
//    column. CSS shows one of the two (part 4). Nothing of it comes before a control in either place.
for (const fixture of fixtures) {
  const html = panel(fixture), inside = card(html), column = side(html);
  check(count(html, BLOCK) === 2 && count(inside, BLOCK) === 1 && count(column, BLOCK) === 1, `${fixture.key}: the standing is in the HTML twice, once in the card and once in the leaderboard column`);
  check(text(inside).includes(fixture.line) && text(column).includes(fixture.line), `${fixture.key}: both read "${fixture.line}"`);
  const inCard = inside.slice(position(inside, BLOCK)), inColumn = column.slice(position(column, BLOCK), -'</div>'.length);
  check(inCard === inColumn && inCard.endsWith('</div></div></div>'), `${fixture.key}: the two are the same markup, and each is the last thing in its place`);
  check(position(inside, 'rc-foot') > 0 && position(inside, 'rc-foot') < position(inside, BLOCK), `${fixture.key}: in the card the standing follows the share button`);
  if (inside.includes('rc-facts')) check(position(inside, 'rc-facts') < position(inside, 'rc-foot'), `${fixture.key}: the facts row still leads to the share button`);
  check(inside.includes('rc-join') === fixture.join, `${fixture.key}: the invitation ${fixture.join ? 'stays' : 'stays away'}`);
  if (fixture.join) check(position(inside, 'rc-facts') < position(inside, 'class="rc-join"') && position(inside, 'class="rc-join"') < position(inside, 'rc-foot'), `${fixture.key}: the invitation sits right under the place it invites to, above the share button`);
  check(position(column, 'leaderboard-entry') > 0 && position(column, 'leaderboard-entry') < position(column, BLOCK), `${fixture.key}: in the column the standing follows the leaderboard`);
  check((html.match(/Share result/g) ?? []).length === 1, `${fixture.key}: still exactly one share`);
  check(/<\/section><div class="a-lb rp-primary">/.test(html) && html.includes('</div></div><div class="a-next">'), `${fixture.key}: card, leaderboard column, next game: the order of the screen is unchanged`);
  check(html.replace(inCard, '').replace(inColumn, '') === bare(fixture), `${fixture.key}: take the two blocks away and the screen is what it was before`);
}
check(!card(panel(fixtures[7])).includes('rc-facts') && card(panel(fixtures[7])).includes(BLOCK), 'without any fact the card still ends on its share button and the standing');
const noPlace = card(panel(fixtures[4]));
check(!/of \d+ today/.test(text(noPlace)) && text(noPlace).includes('Daily target') && !noPlace.includes('rc-join'), 'no place today: no rank cell and no invitation, target and standing remain');
check(/of 10 today\s*6th/.test(text(card(panel(fixtures[0])))), 'the place today keeps its cell in the facts row');
check(/of 7 today\s*3rd/.test(text(card(panel(fixtures[8])))) && !/\b6%/.test(text(panel(fixtures[8]))), 'a weak run keeps its place today and is told no percentage');
check(!panel(fixtures[0], {rank: runRank(run({rankPreview: {rank: 6, playerCount: 10}}))}).includes('rc-crowd'), 'no standing, no block and no gap');
check(!panel(fixtures[0], {mode: 'practice', rank: runRank(run({mode: 'practice', crowd: crowds.draft}))}).includes('rc-crowd'), 'practice shows no standing');
const alone = panel(fixtures[0], {column: false});
check(count(alone, BLOCK) === 1 && card(alone).includes(BLOCK) && !alone.includes('a-lb'), 'a result without a leaderboard column keeps the standing in its card, once');

// 3. The compact card beside the day-complete card: the sentence only, and no chart anywhere on the screen.
const compact = panel(fixtures[0], {compact: true});
check(compact.includes('rc compact') && text(card(compact)).includes('Better than 65% of all 1,430 runs') && !compact.includes('rc-crowd-chart'), 'day complete: the sentence, no chart');
check(compact.includes('a-lb rp-primary') && count(compact, BLOCK) === 0, 'day complete: the leaderboard column carries no block either');
check(position(compact, 'class="rc-line"') < position(compact, 'rc-crowd-compact'), 'day complete: the sentence follows the target line');
check(text(card(panel(fixtures[2], {compact: true}))).includes('Best score of all 917 runs'), 'day complete: the best result is named');
check(!panel(fixtures[1], {compact: true}).includes('rc-crowd'), 'day complete: under 1 percent nothing is added');
check(!panel(fixtures[8], {compact: true}).includes('rc-crowd'), 'day complete: under a quarter nothing is added');

if (!process.env.PLAYWRIGHT_MODULE) {
  console.log(`${checks} crowd standing markup checks passed. Set PLAYWRIGHT_MODULE to an installed playwright-core/index.mjs for the browser part.`);
  process.exit(0);
}

// 4. Browser pixels. Every request is answered from disk or aborted.
const root = process.cwd();
const build = path.resolve(process.env.COUNTRIVO_BUILD_DIR ?? '.next');
const chunks = path.join(build, 'static/chunks');
const compiled = existsSync(chunks) ? readdirSync(chunks).filter(file => file.endsWith('.css')).map(file => readFileSync(path.join(chunks, file), 'utf8')) : [];
if (!compiled.length) throw new Error(`No compiled CSS in ${chunks}. Run npm run build first or point COUNTRIVO_BUILD_DIR at an existing build.`);
const fontClass = (compiled.join('\n').match(/\.([A-Za-z0-9_-]+)\{--font-erode:/) ?? [])[1] ?? '';
check(fontClass !== '', 'the build carries the Erode font class');
// The cascade layers must be declared in the build's order before the chunks, or the reset would beat the components.
const page = body => `<!doctype html><html lang="en" class="${fontClass}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">`
  + '<style>@layer properties, theme, base, components, utilities;</style>' + compiled.map(css => `<style>${css}</style>`).join('')
  + `<style>${readFileSync('src/ui/result-panel.css', 'utf8')}</style></head><body><main><div class="play-root play-frame"><div class="cv-js-game"><div class="play-stack">${body}</div></div></div></main></body></html>`;
const out = '.check-render/crowd-standing';
mkdirSync(out, {recursive: true});
const {chromium} = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const browser = await chromium.launch({headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const report = [];
/** Everything the rule is about, read from the page: the boxes of the controls and the one standing that is displayed. */
const measure = () => {
  // One fresh probe per token: a second value on the same element would be read mid-transition.
  const colour = token => { const probe = document.createElement('span'); probe.style.backgroundColor = `var(${token})`; document.body.append(probe); const value = getComputedStyle(probe).backgroundColor; probe.remove(); return value; };
  const ember = colour('--color-ember'), down = colour('--color-down');
  const raw = node => node ? node.getBoundingClientRect() : null;
  const box = selector => { const b = raw(document.querySelector(selector)); return b ? {top: Math.round(b.top * 10) / 10, bottom: Math.round(b.bottom * 10) / 10, left: Math.round(b.left * 10) / 10, right: Math.round(b.right * 10) / 10, height: Math.round(b.height * 10) / 10} : null; };
  const within = (inner, outer) => !!inner && !!outer && inner.left >= outer.left - 0.5 && inner.right <= outer.right + 0.5;
  const copies = [...document.querySelectorAll('.rc-crowd')];
  const shown = copies.filter(node => node.getClientRects().length > 0);
  const block = shown[0] ?? null, home = block ? block.closest('.rc') ?? block.closest('.a-lb') : null;
  const bars = block ? [...block.querySelectorAll('.rc-crowd-bars i')] : [];
  const you = block ? [...block.querySelectorAll('.rc-crowd-you span')].find(node => node.textContent) : null;
  const mine = block?.querySelector('.rc-crowd-bars i.you') ?? null;
  const b = raw(block);
  return {
    overflow: document.documentElement.scrollWidth > innerWidth + 1,
    split: getComputedStyle(document.querySelector('.rp-wrap')).display === 'grid',
    card: box('.rc'), share: box('.rc-foot .btn'), join: box('.rc-join'), facts: box('.rc-facts'), column: box('.a-lb'), entry: box('.leaderboard-entry'), next: box('.a-next'), nextCard: box('.a-next .next-card'),
    copies: copies.length, shown: shown.length,
    block: block ? {top: Math.round(b.top * 10) / 10, bottom: Math.round(b.bottom * 10) / 10, height: Math.round(b.height * 10) / 10,
      home: block.closest('.rc') ? 'card' : block.closest('.a-lb') ? 'column' : 'elsewhere', inHome: within(b, raw(home)), endsHome: !block.nextElementSibling,
      line: block.querySelector('.rc-crowd-line').textContent, lineHeight: Math.round(raw(block.querySelector('.rc-crowd-line')).height),
      barCount: bars.length, greyBars: bars.filter(bar => !bar.matches('.you') && getComputedStyle(bar).backgroundColor === down).length,
      emberBars: bars.filter(bar => getComputedStyle(bar).backgroundColor === ember).length,
      mineVisible: !!mine && raw(mine).height >= 3, youInHome: within(raw(you), raw(home)), youOverMine: !!you && !!mine && raw(you).bottom <= raw(mine).top + 0.5,
      youColour: you ? getComputedStyle(you).color === ember : false, label: block.querySelector('.rc-crowd-chart').getAttribute('aria-label'),
      numerals: [...block.querySelectorAll('.rc-crowd-line .num')].every(node => getComputedStyle(node).fontVariantNumeric.includes('tabular-nums'))} : null,
    compactLine: document.querySelector('.rc-crowd-compact')?.textContent ?? null,
    fonts: [...document.fonts].filter(face => face.status === 'loaded').map(face => face.family),
  };
};
const same = (a, b) => !!a && !!b && Math.abs(a.top - b.top) <= 0.5 && Math.abs(a.bottom - b.bottom) <= 0.5;
// One column up to 1023 px, two from 1024 px: both sides of the breakpoint are measured.
const viewports = [{width: 320, height: 568}, {width: 375, height: 667}, {width: 390, height: 844}, {width: 768, height: 1024}, {width: 1023, height: 768},
  {width: 1024, height: 768}, {width: 1280, height: 720}, {width: 1280, height: 900}];
try {
  for (const viewport of viewports) {
    const context = await browser.newContext({viewport, deviceScaleFactor: 2, reducedMotion: 'reduce'});
    const tab = await context.newPage();
    let current = '';
    const refused = [];
    await tab.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.hostname !== 'fixture.test' || route.request().method() !== 'GET') { refused.push(url.href); return route.abort('blockedbyclient'); }
      if (url.pathname === '/_next/static/chunks/fixture.html') return route.fulfill({status: 200, contentType: 'text/html; charset=utf-8', body: current});
      const file = path.resolve(url.pathname.startsWith('/_next/static/') ? path.join(build, 'static', url.pathname.slice('/_next/static/'.length)) : path.join(root, 'public', url.pathname));
      const allowed = file.startsWith(build + path.sep) || file.startsWith(path.join(root, 'public') + path.sep);
      return allowed && existsSync(file) && statSync(file).isFile() ? route.fulfill({status: 200, path: file}) : route.fulfill({status: 404, body: ''});
    });
    const open = async html => {
      current = html;
      await tab.goto('http://fixture.test/_next/static/chunks/fixture.html', {waitUntil: 'load'});
      await tab.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(image => image.decode().catch(() => undefined))); });
    };
    const wide = viewport.width >= 1024;
    for (const fixture of fixtures) {
      const size = `${viewport.width}x${viewport.height}`, name = `${fixture.key}-${size}`;
      // The same result without a standing, in the same browser at the same size: what must not move is measured against it.
      await open(page(bare(fixture)));
      const before = await tab.evaluate(measure);
      await open(page(panel(fixture)));
      const seen = await tab.evaluate(measure);
      const b = seen.block;
      check(!seen.overflow && !before.overflow, `${name}: no horizontal overflow`);
      check(seen.split === wide && before.split === wide, `${name}: ${wide ? 'two columns' : 'one column'} at this width`);
      check(before.copies === 0 && seen.copies === 2 && seen.shown === 1 && !!b, `${name}: of the two copies exactly one is displayed`);
      check(b.line === fixture.line && b.lineHeight <= 22, `${name}: it reads "${fixture.line}" on one line`);
      check(same(seen.share, before.share), `${name}: the share button is where it is without the standing (${before.share.top} to ${before.share.bottom}, with it ${seen.share.top} to ${seen.share.bottom})`);
      check(fixture.join ? same(seen.join, before.join) : !seen.join && !before.join, `${name}: the invitation is where it is without the standing`);
      check(!seen.facts === !before.facts && (!seen.facts || same(seen.facts, before.facts)), `${name}: the facts row has not moved`);
      if (wide) {
        check(b.home === 'column' && b.inHome && b.endsHome && b.top >= seen.entry.bottom, `${name}: the standing closes the leaderboard column, under the leaderboard`);
        check(seen.card.height === before.card.height && same(seen.card, before.card), `${name}: the card is exactly as tall as without the standing (${before.card.height}px)`);
        check(same(seen.next, before.next) && same(seen.nextCard, before.nextCard), `${name}: the next game has not moved (${before.nextCard.top} to ${before.nextCard.bottom})`);
        check(same(seen.entry, before.entry) && seen.column.top === before.column.top, `${name}: the leaderboard has not moved`);
        check(b.height <= 115, `${name}: the block stays compact (${b.height}px)`);
      } else {
        check(b.home === 'card' && b.inHome && b.endsHome && b.top >= seen.share.bottom, `${name}: the standing closes the card, under the share button`);
        check(b.bottom <= seen.card.bottom && seen.card.top === before.card.top, `${name}: the block lies inside the card`);
        const growth = Math.round((seen.card.height - before.card.height) * 10) / 10;
        check(growth > 0 && growth <= 125 && Math.abs(seen.column.top - before.column.top - growth) <= 0.5, `${name}: the card grows by ${growth}px below its share button, no more than 125, and only what follows the card moves by that much`);
        check(b.height <= 110, `${name}: the block stays compact (${b.height}px)`);
      }
      check(b.barCount === fixture.run.crowd.bars.length && b.emberBars === 1 && b.greyBars === b.barCount - 1, `${name}: one ember bar among ${b.barCount - 1} grey ones`);
      check(b.mineVisible && b.youInHome && b.youOverMine && b.youColour, `${name}: "You" sits over a visible ember bar, inside the ${b.home}`);
      check(/^Bar chart of all runs, from .+ to .+\. Your run is in bar \d+ of \d+\.$/.test(b.label) && b.numerals, `${name}: the chart has its spoken label, numerals are tabular`);
      await tab.screenshot({path: path.join(out, `${name}.png`), fullPage: true});
      report.push({name, home: b.home, blockHeight: b.height, cardHeight: seen.card.height, cardWithoutStanding: before.card.height, share: [seen.share.top, seen.share.bottom], nextCard: [seen.nextCard.top, seen.nextCard.bottom], fonts: seen.fonts});
      if (fixture.key !== 'draft') continue;
      // The day-complete state: the compact card carries the sentence, and no chart is displayed anywhere.
      await open(page(panel(fixture, {compact: true})));
      const done = await tab.evaluate(measure);
      check(!done.overflow && done.copies === 0 && done.block === null && done.compactLine === fixture.line, `${name}: the compact card carries the sentence and the screen no chart`);
      await tab.screenshot({path: path.join(out, `${fixture.key}-day-complete-${size}.png`), fullPage: true});
      report.push({name: `${fixture.key}-day-complete-${size}`, cardHeight: done.card.height, compactLine: done.compactLine, fonts: done.fonts});
    }
    // Forced colours drop backgrounds. The bars are drawn in system colours then, and the player's bar differs from the rest.
    await tab.emulateMedia({forcedColors: 'active', reducedMotion: 'reduce'});
    await open(page(panel(fixtures[0])));
    const forced = await tab.evaluate(() => {
      const block = [...document.querySelectorAll('.rc-crowd')].find(node => node.getClientRects().length > 0);
      // One fresh probe per system colour, as for the tokens above.
      const system = name => { const probe = document.createElement('span'); probe.style.backgroundColor = name; document.body.append(probe); const value = getComputedStyle(probe).backgroundColor; probe.remove(); return value; };
      const canvas = system('Canvas'), canvasText = system('CanvasText'), highlight = system('Highlight');
      const bars = [...block.querySelectorAll('.rc-crowd-bars i')];
      return {active: matchMedia('(forced-colors: active)').matches, canvas, canvasText, highlight,
        others: [...new Set(bars.filter(bar => !bar.matches('.you')).map(bar => getComputedStyle(bar).backgroundColor))], mine: getComputedStyle(block.querySelector('.rc-crowd-bars i.you')).backgroundColor};
    });
    check(forced.active && forced.others.length === 1 && forced.others[0] === forced.canvasText && forced.others[0] !== forced.canvas, `${viewport.width}: in forced colours the bars are drawn in the text colour, not lost in the background`);
    check(forced.mine === forced.highlight && forced.mine !== forced.canvas && forced.mine !== forced.others[0], `${viewport.width}: in forced colours the player's bar still differs from the others`);
    await tab.screenshot({path: path.join(out, `draft-forced-colours-${viewport.width}x${viewport.height}.png`), fullPage: true});
    await tab.emulateMedia({forcedColors: 'none', reducedMotion: 'reduce'});
    check(refused.length === 0, `${viewport.width}: the fixture asked for nothing outside the disk (${refused.slice(0, 3).join(', ')})`);
    await context.close();
  }
} finally { await browser.close(); }
writeFileSync(path.join(out, 'report.json'), JSON.stringify({checkedAt: new Date().toISOString(), method: 'Static fixture: real ResultPanel markup, compiled CSS, files from disk only; no server, database or outside request', checks, shots: report}, null, 2) + '\n');
console.log(`${checks} crowd standing UI checks passed: runRank, where the standing sits, what it must not move, compact card, forced colours, and ${report.length} screenshots in ${out}. No server, no database, no outside request.`);
