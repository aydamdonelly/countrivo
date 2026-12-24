// Two widths and one left edge on a computer, and dates that stay whole on a phone. In a real browser, local only,
// makes no move.
//
//   COUNTRIVO_QA_BASE=http://localhost:3600 PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs node scripts/check-page-edge.mjs
//
// 1. At 390, 820, 1280, 1440 and 1920 px, in both languages, the content of every page around the games starts
//    where the wordmark of the header starts. The frame of the games (home below its board, all games, leaderboard) ends where
//    the header ends; every other page is the reading column of 1080 px, and so is the article under a game. A
//    heading that stands at the left stands exactly on that edge. No page is wider than its window.
// 2. At 320 to 390 px no date breaks in the middle (`Monday 28 / December`): the pages a stranger reaches without
//    having played, and the band of a result, which prints the short form on a phone.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const base = process.env.COUNTRIVO_QA_BASE ?? 'http://localhost:3600';
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) throw new Error('local servers only');
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
let checks = 0;
const faults = [];
const check = (ok, text) => { checks += 1; if (!ok) faults.push(text); };

const READ = 1080;
// kind: frame = as wide as the header, read = the reading column. box: the element whose content box is measured.
// head: the first heading stands on the left edge (false where a picture stands before it or the page is centred).
const PAGES = [
  { path: '/', kind: 'frame', box: '.home-below', head: false },
  { path: '/games', kind: 'frame', box: '.table-frame', head: true },
  { path: '/leaderboard', kind: 'frame', box: '.table-frame', head: false },
  { path: '/games/pinpoint/leaderboard', kind: 'frame', box: '.table-frame', head: false },
  { path: '/games/pinpoint', kind: 'read', box: '.game-article', head: true },
  { path: '/quiz/flags-of-africa', kind: 'read', box: '.game-article', head: false },
  { path: '/weekly', kind: 'read', box: '.table-frame', head: true },
  { path: '/party', kind: 'read', box: '.table-frame', head: false },
  { path: '/archive', kind: 'read', box: '.table-frame', head: false },
  { path: '/games/pinpoint/archive', kind: 'read', box: '.table-frame', head: false },
  { path: '/practice', kind: 'read', box: '.table-frame', head: true },
  { path: '/quiz', kind: 'read', box: '.table-frame', head: true },
  { path: '/about', kind: 'read', box: '.table-frame', head: false },
  { path: '/support', kind: 'read', box: '.table-frame', head: true },
  { path: '/privacy', kind: 'read', box: '.table-frame', head: true },
  { path: '/countries', kind: 'read', box: '.table-frame', head: true },
  { path: '/lists', kind: 'read', box: '.table-frame', head: true },
  { path: '/feedback', kind: 'read', box: '.table-frame', head: true },
  { path: '/no-such-page-check-page-edge', kind: 'read', box: '.table-frame', head: false },
];
const DATED = ['/', '/weekly', '/archive', '/leaderboard', '/games/pinpoint/archive'];

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  for (const locale of ['en', 'de']) {
    const prefix = locale === 'de' ? '/de' : '';
    for (const width of [390, 820, 1280, 1440, 1920]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce', locale: locale === 'de' ? 'de-DE' : 'en-GB' });
      const page = await context.newPage();
      await page.route('**/*', route => route.request().method() === 'POST' ? route.abort() : route.continue());
      for (const { path, kind, box, head } of PAGES) {
        // English-only pages have no German twin: the link there opens the English page.
        if (locale === 'de' && ['/countries', '/lists'].includes(path)) continue;
        const url = `${prefix}${path}` || '/';
        await page.goto(base + url, { waitUntil: 'load' });
        // The German page for an unknown address is drawn by the browser, not sent (Next's own error shell): a busy machine needs a moment.
        await page.locator(box).first().waitFor({ state: 'attached', timeout: 5000 }).catch(() => {});
        const seen = await page.evaluate(selector => {
          const inner = node => { if (!node) return null; const r = node.getBoundingClientRect(), s = getComputedStyle(node); return { left: r.left + parseFloat(s.paddingLeft), right: r.right - parseFloat(s.paddingRight) }; };
          const heading = [...document.querySelectorAll('main h1, main h2, .table-frame h1')].find(node => node.getBoundingClientRect().width > 0 && !node.closest('.play, .sr-only'));
          // A phone and a tablet give the header's room to a running game: the edge is then the number itself.
          const head = document.querySelector('.site-header-in'), gutter = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--gutter'));
          return { header: head && head.getBoundingClientRect().width === 0 ? { left: gutter, right: document.documentElement.clientWidth - gutter } : inner(head), box: inner(document.querySelector(selector)), heading: heading ? heading.getBoundingClientRect().left : null, over: document.documentElement.scrollWidth - innerWidth };
        }, box);
        const where = `${width} ${url}`;
        check(seen.over <= 0, `${where}: ${seen.over} px wider than the window`);
        if (!seen.header || !seen.box) { check(false, `${where}: no header or no ${box}`); continue; }
        check(Math.abs(seen.box.left - seen.header.left) <= 1, `${where}: the content starts at ${Math.round(seen.box.left)}, the header at ${Math.round(seen.header.left)}`);
        const wide = seen.header.right - seen.header.left, wanted = kind === 'frame' ? wide : Math.min(READ, wide);
        check(Math.abs(seen.box.right - seen.box.left - wanted) <= 1, `${where}: the ${kind === 'frame' ? 'frame' : 'reading column'} is ${Math.round(seen.box.right - seen.box.left)} px wide, not ${Math.round(wanted)}`);
        if (head) check(seen.heading !== null && Math.abs(seen.heading - seen.header.left) <= 1, `${where}: the heading stands at ${seen.heading === null ? 'nowhere' : Math.round(seen.heading)}, the left edge is ${Math.round(seen.header.left)}`);
      }
      await context.close();
    }
    for (const width of [320, 360, 375, 390]) {
      const context = await browser.newContext({ viewport: { width, height: 664 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', locale: locale === 'de' ? 'de-DE' : 'en-GB' });
      const page = await context.newPage();
      await page.route('**/*', route => route.request().method() === 'POST' ? route.abort() : route.continue());
      for (const path of DATED) {
        const url = `${prefix}${path}` || '/';
        await page.goto(base + url, { waitUntil: 'load' });
        const broken = await page.evaluate(() => {
          const months = 'January|February|March|April|May|June|July|August|September|October|November|December|Januar|Februar|März|Mai|Juni|Juli|Oktober|Dezember|Jan|Feb|Mar|Mär|Apr|Jun|Jul|Aug|Sep|Oct|Okt|Nov|Dec|Dez';
          const days = 'Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag|Mon|Tue|Wed|Thu|Fri|Sat|Sun|Mo|Di|Mi|Do|Fr|Sa|So';
          const date = new RegExp(`(?:(?:${days})\\.?,?[ \\u00a0])?\\d{1,2}\\.?[ \\u00a0](?:${months})\\b\\.?(?:[ \\u00a0]\\d{4})?`, 'g');
          const out = [];
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const parent = node.parentElement;
            // Running text of an article may break where it likes; this is about lines of the interface.
            if (!parent || parent.closest('script, style, noscript, .sr-only, .yesterday-list, .game-article, .place-story')) continue;
            const style = getComputedStyle(parent);
            if (style.visibility === 'hidden' || style.display === 'none') continue;
            for (const match of node.data.matchAll(date)) {
              const range = document.createRange();
              range.setStart(node, match.index); range.setEnd(node, match.index + match[0].length);
              const lines = new Set([...range.getClientRects()].filter(rect => rect.width > 0).map(rect => Math.round(rect.top)));
              if (lines.size > 1) out.push(match[0]);
            }
          }
          return out;
        });
        check(broken.length === 0, `${width} ${url}: a date breaks in the middle: ${broken.join(', ')}`);
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
}

// The band of a result cannot be opened without playing: its two forms of the date are held at the source.
const result = readFileSync('src/features/play/result/result-screen.tsx', 'utf8'), resultCss = readFileSync('src/features/play/result/result-screen.css', 'utf8');
check(result.includes('result-date-short') && result.includes('shortBoardDate(dateKey, locale)') && result.includes('result-date-long'), 'result band: the date has a short and a long form');
check(/\.result-kicker > span:last-child \{[^}]*white-space: nowrap/.test(resultCss) && /\.result-date-long \{ display: none; \}/.test(resultCss), 'result band: the date does not wrap and a phone prints the short form');

if (faults.length) { console.error(faults.join('\n')); console.error(`check-page-edge: ${faults.length} of ${checks} checks failed`); process.exit(1); }
console.log(`check-page-edge: ${checks} checks passed (one left edge and two widths at 390, 820, 1280, 1440 and 1920 in two languages; no date broken on a phone)`);
