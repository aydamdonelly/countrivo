// The quiz pages by region in a real browser, both languages. Local only; nothing is written: every
// request that is not a GET is aborted (the map quiz makes none, the practice boards are only opened).
//
// Every page is the quiz: 200, the topic as the one headline, the board in the first HTML, the set as a
// list with one row per country, its language twin, and nothing wider than a phone. The map quizzes are
// played: a wrong tap shows the right country and waits, a right tap scores and goes on by itself, the
// missed ones come back, the result stands in the frame and "One more" deals a fresh board.
//
//   COUNTRIVO_QA_BASE=http://localhost:3490 PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs \
//     node --import tsx scripts/check-quiz-pages.mjs
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { ALL_QUIZ_TOPICS, isQuizPublished, quizPath, quizWords } = require('../src/content/quiz-topics.ts');
const { scopeCountries } = require('../src/lib/data/quiz.ts');
const { mapPool, pickLand, regionMap } = require('../src/features/quiz/map-geometry.ts');
const { getTodayDateKey } = require('../src/lib/daily-seed.ts');

const base = process.env.COUNTRIVO_QA_BASE ?? 'http://localhost:3490';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('This check is local only.');
if (!process.env.PLAYWRIGHT_MODULE) throw new Error('Set PLAYWRIGHT_MODULE to an installed playwright-core/index.mjs.');
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);

let checks = 0, failures = 0;
const check = (ok, label, details = '') => { checks += 1; if (!ok) { failures += 1; console.error(`FAIL ${label}${details === '' ? '' : `: ${details}`}`); } };
const today = getTodayDateKey();
const topics = ALL_QUIZ_TOPICS.filter(topic => isQuizPublished(topic, today));
const only = process.env.QUIZ_ONLY ? new Set(process.env.QUIZ_ONLY.split(',')) : null;
// QUIZ_TRACE=1 says where the check is and how long it has been there: a round that does not end is found that way.
const began = Date.now(), trace = text => { if (process.env.QUIZ_TRACE) console.error(`[${((Date.now() - began) / 1000).toFixed(1)} s] ${text}`); };
const tag = (html, pattern) => [...html.matchAll(pattern)].map(match => match[1]);
const unescape = text => text.replaceAll('&amp;', '&').replaceAll('&#x27;', "'").replaceAll('&quot;', '"');

// 1. The first HTML of every page in both languages, as a crawler and a reader without scripts get it.
for (const topic of topics) for (const locale of ['en', 'de']) {
  if (only && !only.has(topic.slug)) continue;
  const path = `${locale === 'de' ? '/de' : ''}${quizPath(topic)}`, words = quizWords(topic, locale);
  const response = await fetch(base + path, { redirect: 'manual' });
  const html = await response.text();
  check(response.status === 200, `${path} answers`, response.status);
  check(new RegExp(`<html[^>]* lang="${locale}"`).test(html), `${path} is a ${locale} document`);
  const titles = tag(html, /<h1[^>]*>(.*?)<\/h1>/g).map(text => unescape(text.replace(/<[^>]+>/g, '')));
  // The flags pages take their headline from the Flag Quiz board; a map or capitals page must say its topic and nothing else at that level.
  if (topic.kind === 'flags') check(titles.length >= 1, `${path} has a headline`);
  else check(titles.length === 1 && titles[0] === words.name, `${path} has its topic as the one headline`, JSON.stringify(titles));
  check(html.includes('class="play-stage') || html.includes('quick-remote') || html.includes('play-table'), `${path} carries its board in the first HTML`);
  const n = scopeCountries(topic.scope).length;
  const rows = topic.kind === 'flags' ? tag(html, /<ul class="quiz-flags">(.*?)<\/ul>/gs).join('').split('<li').length - 1 : tag(html, /<tbody>(.*?)<\/tbody>/gs).join('').split('<tr').length - 1;
  check(rows === n, `${path} lists every country of its set`, `${rows} of ${n}`);
  const title = unescape(tag(html, /<title>(.*?)<\/title>/g)[0] ?? '');
  // The country pages have no German twin: both languages link the one page there is.
  const linked = new Set(tag(html, /href="\/countries\/([a-z0-9-]+)"/g));
  check(scopeCountries(topic.scope).every(country => linked.has(country.slug)), `${path} links every country of its set`, `${linked.size} of ${n}`);
  const canonical = tag(html, /<link rel="canonical" href="([^"]+)"/g)[0] ?? '';
  check(canonical.endsWith(path), `${path} is its own canonical`, canonical);
  for (const [lang, twin] of [['en', quizPath(topic)], ['de', `/de${quizPath(topic)}`], ['x-default', quizPath(topic)]]) {
    check(new RegExp(`<link rel="alternate" hrefLang="${lang}" href="[^"]*${twin.replaceAll('/', '\\/')}"`, 'i').test(html), `${path} names its ${lang} twin`);
  }
  check(title === words.metaTitle.replace('{n}', String(n)), `${path} has its title`, title);
  // The page's own copy is its article; the board above it belongs to its game.
  const article = (html.match(/<article class="game-article quiz-article"[\s\S]*?<\/article>/)?.[0] ?? '').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ');
  check(article.length > 400 && !/[—!]/.test(`${article} ${words.name} ${words.lead} ${title}`), `${path} has no em dash and no exclamation mark in its copy`);
  const ld = tag(html, /<script type="application\/ld\+json">(.*?)<\/script>/gs).flatMap(text => { try { return JSON.parse(text)['@graph'] ?? []; } catch { return []; } });
  const page = ld.find(node => node['@type'] === 'WebPage');
  check(page?.inLanguage === locale && page?.url?.endsWith(path), `${path} describes itself in ${locale}`, JSON.stringify(page?.inLanguage));
  check(ld.some(node => node['@type'] === 'BreadcrumbList'), `${path} has its breadcrumb`);
  if (topic.kind === 'map') {
    const asked = mapPool(topic.scope, scopeCountries(topic.scope).map(country => country.iso3)).length;
    const lands = new Set(tag(html, /class="mq-(?:land|ring)" data-iso="([A-Z]{3})"/g));
    check(lands.size === asked, `${path} draws every country a round can ask for`, `${lands.size} of ${asked}`);
    check(/<noscript>.*?<\/noscript>/s.test(html), `${path} says what it needs without scripts`);
  }
}

// 2. The pages in a browser.
const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
async function open(width, height, options = {}) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 800, isMobile: width < 800, ...options });
  await context.route('**/*', route => { const request = route.request(); return request.method() === 'GET' && request.url().startsWith(base) ? route.fallback() : route.abort(); });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  return { context, page, errors };
}

/** A point on screen where a tap means this country: on its ring, or in its outline where the board's own rule (pickLand) gives it. */
async function pointOf(page, lands, iso3) {
  const points = await page.evaluate(iso => {
    const svg = document.querySelector('.mq-map'), matrix = svg.getScreenCTM(), frame = svg.getBoundingClientRect();
    // A point counts only where the map is what a finger meets: not under the dock, a bar or a button.
    const inside = at => at.x > frame.left + 2 && at.x < frame.right - 2 && at.y > frame.top + 2 && at.y < frame.bottom - 2 && at.y < innerHeight - 1 && at.y > 1 && svg.contains(document.elementFromPoint(at.x, at.y));
    const unit = at => ({ ...at, ux: (at.x - matrix.e) / matrix.a, uy: (at.y - matrix.f) / matrix.d, scale: matrix.a });
    const ring = document.querySelector(`.mq-ring[data-iso="${iso}"] path`);
    if (ring) {
      const [x, y] = ring.getAttribute('d').slice(1).split('h')[0].split(' ').map(Number);
      const at = { x: x * matrix.a + matrix.e, y: y * matrix.d + matrix.f };
      return inside(at) ? [{ ...unit(at), under: document.elementsFromPoint(at.x, at.y).find(element => element.classList.contains('mq-land'))?.getAttribute('data-iso') ?? null }] : [];
    }
    const land = document.querySelector(`.mq-land[data-iso="${iso}"]`);
    if (!land) return [];
    const box = land.getBBox(), found = [];
    for (let i = 1; i < 48; i += 1) for (let j = 1; j < 48; j += 1) {
      const point = svg.createSVGPoint(); point.x = box.x + box.width * i / 48; point.y = box.y + box.height * j / 48;
      if (!land.isPointInFill(point)) continue;
      const at = { x: point.x * matrix.a + matrix.e, y: point.y * matrix.d + matrix.f };
      if (!inside(at)) continue;
      const under = document.elementsFromPoint(at.x, at.y).find(element => element.classList.contains('mq-land'))?.getAttribute('data-iso') ?? null;
      if (under === iso) found.push({ ...unit(at), under });
    }
    return found;
  }, iso3);
  return points.find(point => pickLand(lands, point.ux, point.uy, point.scale, point.under) === iso3) ?? null;
}

/** The point for a tap on this country, the way a player gets there: straight away, or after bringing the map closer and moving it. */
async function reach(page, lands, iso3) {
  let point = await pointOf(page, lands, iso3);
  const land = lands.find(item => item.iso3 === iso3);
  for (let step = 0; !point && land && step < 5; step += 1) {
    if (await page.locator('.mq-zoom button').first().isDisabled()) break;
    await page.locator('.mq-zoom button').first().click();
    // Move the map until the country stands in the middle of it, as far as the map goes.
    for (let move = 0; move < 4; move += 1) {
      const at = await page.evaluate(({ cx, cy }) => { const svg = document.querySelector('.mq-map'), m = svg.getScreenCTM(), f = svg.getBoundingClientRect(); return { x: cx * m.a + m.e, y: cy * m.d + m.f, mx: f.left + f.width / 2, my: f.top + f.height / 2, w: f.width, h: f.height }; }, land);
      const dx = Math.max(-at.w * 0.4, Math.min(at.w * 0.4, at.mx - at.x)), dy = Math.max(-at.h * 0.4, Math.min(at.h * 0.4, at.my - at.y));
      if (Math.hypot(dx, dy) < 12) break;
      await page.mouse.move(at.mx - dx / 2, at.my - dy / 2); await page.mouse.down(); await page.mouse.move(at.mx, at.my, { steps: 3 }); await page.mouse.move(at.mx + dx / 2, at.my + dy / 2, { steps: 3 }); await page.mouse.up();
    }
    point = await pointOf(page, lands, iso3);
  }
  return point;
}
async function zoomOut(page) {
  for (let step = 0; step < 8 && !await page.locator('.mq-zoom button').nth(1).isDisabled(); step += 1) await page.locator('.mq-zoom button').nth(1).click();
}

// Each page in its reader's language, and the German one once more for a browser set to English: there the offer of the
// other language stands above everything and the game still has to end at the lower edge of the window.
for (const topic of topics.filter(item => item.kind === 'map')) for (const [locale, width, height, browserLanguage] of [['en', 390, 664, 'en-US'], ['de', 360, 640, 'de-DE'], ['en', 1440, 900, 'en-US'], ['de', 390, 664, 'en-US']]) {
  if (only && !only.has(topic.slug)) continue;
  const offered = (locale === 'de') !== browserLanguage.startsWith('de');
  const path = `${locale === 'de' ? '/de' : ''}${quizPath(topic)}`, label = `${path}@${width}${offered ? ' with the language offer' : ''}`;
  trace(`${label} opens`);
  const { context, page, errors } = await open(width, height, { locale: browserLanguage });
  // 'load', then the board's own script: a production page keeps fetching the pages it links to long after it can be played.
  await page.goto(base + path, { waitUntil: 'load' });
  await page.waitForFunction(() => { const map = document.querySelector('.mq-map'); return map && Object.keys(map).some(key => key.startsWith('__reactProps')); }, null, { timeout: 15000 });
  const tap = point => (width < 800 ? page.touchscreen.tap(point.x, point.y) : page.mouse.click(point.x, point.y));
  check(!await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), `${label} is no wider than the screen`);
  check(await page.locator('.language-offer').count() === (offered ? 1 : 0), `${label} ${offered ? 'offers' : 'does not offer'} the other language`);
  if (width < 800) {
    // The dock holds the lower edge of the window whatever the page does, so its place alone proves nothing: the map has to end above it.
    await page.waitForFunction(() => document.querySelector('.play')?.style.getPropertyValue('--play-top') !== '', null, { timeout: 5000 }).catch(() => {});
    const fit = await page.evaluate(() => { const map = document.querySelector('.mq-map').getBoundingClientRect(), dock = document.querySelector('.play-dock').getBoundingClientRect(), ask = document.querySelector('.mq-country').getBoundingClientRect(); return { map: Math.round(map.bottom), dock: Math.round(dock.top), dockEnd: Math.round(dock.bottom), ask: Math.round(ask.top), window: innerHeight, scrolled: scrollY }; });
    check(fit.scrolled === 0 && fit.ask >= 0 && fit.map <= fit.dock + 1 && fit.dockEnd <= fit.window + 1, `${label} shows the asked country, the whole map and the dock without scrolling`, JSON.stringify(fit));
  }
  check(await page.locator('.play-dock .play-hint').isVisible() && await page.locator('.play-dock button').count() === 0, `${label} opens with a line that says what to do and no dead button`);
  const mapBox = await page.locator('.mq-map').boundingBox();
  check(mapBox && mapBox.height >= 200 && mapBox.width >= 280, `${label} gives the map room`, JSON.stringify(mapBox));
  const names = new Map(scopeCountries(topic.scope).map(country => [country.iso3, country]));
  const isos = await page.evaluate(() => [...new Set([...document.querySelectorAll('.mq [data-iso]')].map(element => element.getAttribute('data-iso')))]);
  // Every ring is as large on screen as a finger needs, however small its state.
  const lands = regionMap(topic.scope, scopeCountries(topic.scope).map(country => country.iso3)).lands;
  // A ring is meant within a finger's reach of its middle wherever no narrow outline or nearer ring claims the spot: at least straight on it.
  const scale = await page.evaluate(() => document.querySelector('.mq-map').getScreenCTM().a);
  const lost = lands.filter(land => land.small && pickLand(lands, land.cx, land.cy, scale, null) !== land.iso3 && !lands.some(other => other !== land && other.small && Math.hypot(other.cx - land.cx, other.cy - land.cy) * scale < 1));
  check(lost.length === 0, `${label} gives every small state a ring a finger can hit`, lost.map(land => land.iso3).join(' '));
  // Every country can be tapped where it is drawn: most at once, the smallest once the map is brought closer.
  const covered = [], closer = [];
  for (const iso3 of isos) {
    if (await pointOf(page, lands, iso3)) continue;
    closer.push(iso3);
    if (!await reach(page, lands, iso3)) covered.push(iso3);
    await zoomOut(page);
  }
  check(covered.length === 0, `${label} lets every country be tapped`, covered.join(' '));
  // A wide screen needs no zoom outside the island seas; a phone may, for a share that stays the exception.
  check(closer.length <= isos.length * (width < 800 ? 0.4 : 0.15), `${label} asks for the zoom only as an exception`, `${closer.length} of ${isos.length}: ${closer.join(' ')}`);

  trace(`${label} every country reached (${closer.length} by zoom), the round begins`);
  // One round: the first country is missed on purpose, the next ones are learnt from a miss and found on the second try.
  const learnt = new Map();
  let taps = 0, sawWrong = false, sawRetry = false, sawRight = false;
  for (let guard = 0; guard < 500 && !await page.locator('.play[data-phase="done"]').count(); guard += 1) {
    const phase = await page.getAttribute('.mq', 'data-phase').catch(() => null);
    if (guard % 25 === 24) trace(`${label} step ${guard + 1}, ${taps} taps, phase ${phase}`);
    const asked = (await page.textContent('.mq-country').catch(() => '')) ?? '';
    if (phase === 'ask') {
      if (await page.getAttribute('.mq', 'data-pass') === '2') sawRetry = true;
      const known = learnt.get(asked);
      const point = await reach(page, lands, known ?? isos[taps % isos.length]);
      taps += 1;
      if (!point) { await zoomOut(page); continue; }
      const before = Number(await page.textContent('.play-score b'));
      await tap(point);
      await page.waitForFunction(() => document.querySelector('.mq')?.getAttribute('data-phase') !== 'ask' || document.querySelector('.play[data-phase="done"]'), null, { timeout: 3000 }).catch(() => {});
      const now = await page.getAttribute('.mq', 'data-phase').catch(() => null);
      if (now === 'ask' && process.env.QUIZ_TRACE) {
        trace(`${label} tap ${taps} at ${Math.round(point.x)},${Math.round(point.y)} for ${known ?? isos[(taps - 1) % isos.length]} (asked ${asked}) changed nothing; there: ${await page.evaluate(at => document.elementsFromPoint(at.x, at.y).slice(0, 4).map(node => `${node.tagName}.${node.getAttribute('class') ?? ''}[${node.getAttribute('data-iso') ?? ''}]`).join(' < '), point)}; zoom ${await page.evaluate(() => document.querySelector('.mq-map').getScreenCTM().a.toFixed(2))}; told ${await page.locator('.mq-told').textContent().catch(() => '')}`);
        if (!process.env.QUIZ_SHOT_DONE) { process.env.QUIZ_SHOT_DONE = '1'; await page.screenshot({ path: `${process.env.QUIZ_TRACE_DIR ?? '.'}/quiz-stuck.png` }); }
      }
      if (now === 'wrong') {
        sawWrong = true;
        const answer = await page.evaluate(() => document.querySelector('.mq [data-state="answer"]')?.getAttribute('data-iso'));
        check(Boolean(answer), `${label} shows the right country after a miss`);
        if (answer) learnt.set(asked, answer);
        check(Number(await page.textContent('.play-score b')) === before, `${label} gives no point for a miss`);
        check(await page.locator('.play-dock button').count() === 1 && await page.locator('.mq-told').textContent() !== '', `${label} waits with one button and says what was tapped`);
        if (locale === 'en' && answer) check(names.get(answer)?.displayName === asked.trim(), `${label} marks the country that was asked for`, `${asked} vs ${names.get(answer)?.displayName}`);
      } else if (now === 'right') {
        sawRight = true;
        if (!sawRetry) check(Number(await page.textContent('.play-score b')) === before + 1, `${label} gives a point for a find`);
        else check(Number(await page.textContent('.play-score b')) === before, `${label} gives no point at the second try`);
      }
    } else if (phase === 'wrong') {
      await page.locator('.play-dock button').click();
    } else await page.waitForTimeout(120);
  }
  const stuck = await page.locator('.play[data-phase="done"]').count() === 1 ? '' : await page.evaluate(() => `phase ${document.querySelector('.mq')?.getAttribute('data-phase')}, pass ${document.querySelector('.mq')?.getAttribute('data-pass')}, asked ${document.querySelector('.mq-country')?.textContent}, score ${document.querySelector('.play-score')?.textContent}`).catch(() => 'page gone');
  check(stuck === '', `${label} plays to its result`, `${stuck}; ${taps} taps; learnt ${[...learnt].map(([name, iso]) => `${name}=${iso}`).join(' ')}`);
  check(sawWrong && sawRetry && sawRight, `${label} went through a miss, the second try and a find`, `${sawWrong} ${sawRetry} ${sawRight}`);
  check(await page.locator('.result-headline').isVisible() && await page.locator('.mq-review .rrow').count() === 10, `${label} tells the run and lists its ten countries`);
  check(await page.locator('.play-next button').first().isVisible(), `${label} offers one more round as its main action`);
  check(await page.locator('.result-links a[href$="/leaderboard"]').isHidden().catch(() => true), `${label} sends nobody to a leaderboard it is not on`);
  const cookie = (await context.cookies()).find(item => item.name === 'cv_map_best')?.value ?? '';
  check(new RegExp(`${topic.scope}:\\d+`).test(decodeURIComponent(cookie)), `${label} keeps the best of this browser`, cookie);
  const first = await page.evaluate(() => [...document.querySelectorAll('.mq-review .rrow .nm')].map(node => node.firstChild?.textContent).join('|'));
  // A fresh result takes no press for its first 700 ms, so that a tap meant for the last board does not deal the next one.
  await page.waitForTimeout(750);
  await page.locator('.play-next button').first().click();
  await page.waitForSelector('.mq[data-phase="ask"]', { timeout: 5000 }).catch(() => {});
  check(await page.locator('.mq[data-phase="ask"]').count() === 1 && await page.locator('.play-score b').textContent() === '0', `${label} deals a fresh board on "One more"`);
  check(await page.evaluate(() => document.querySelector('.play').getBoundingClientRect().top >= -1), `${label} stands at the top of the fresh board`);
  void first;
  check(errors.length === 0, `${label} runs without a script error`, errors.join(' | '));
  await context.close();
}

// 3. The overview: one card per part of the world, every live quiz reachable from it, in both languages.
for (const locale of ['en', 'de']) for (const width of [360, 1280]) {
  const path = `${locale === 'de' ? '/de' : ''}/quiz`;
  const { context, page, errors } = await open(width, 800);
  const response = await page.goto(base + path, { waitUntil: 'load' });
  check(response?.status() === 200, `${path}@${width} answers`);
  check(!await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), `${path}@${width} is no wider than the screen`);
  const links = await page.locator('.quiz-set a.quiz-tile').evaluateAll(list => list.map(link => link.getAttribute('href')));
  for (const topic of topics) check(links.includes(`${locale === 'de' ? '/de' : ''}${quizPath(topic)}`), `${path}@${width} leads to ${topic.slug}`);
  check(await page.locator('.quiz-set').count() === 6, `${path}@${width} has one card per part of the world`);
  const small = await page.locator('.quiz-set a.quiz-tile').evaluateAll(list => list.filter(link => link.getBoundingClientRect().height < 44).length);
  check(small === 0, `${path}@${width} has no tile lower than a finger`);
  check(errors.length === 0, `${path}@${width} runs without a script error`, errors.join(' | '));
  await context.close();
}

await browser.close();
console.log(`check-quiz-pages: ${topics.length} topics in two languages, ${checks} assertions, ${failures} failure(s)`);
process.exit(failures ? 1 : 0);
