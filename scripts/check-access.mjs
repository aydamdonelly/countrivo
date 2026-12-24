// The site for people who use no mouse, hear the page read out or enlarge it: the skip link, the landmarks,
// the names of controls and 400 % zoom, on a handful of pages in both languages. Read-only: every POST is aborted.
//
//   COUNTRIVO_QA_BASE=http://localhost:<port> PLAYWRIGHT_MODULE=<playwright-core/index.mjs> node scripts/check-access.mjs
//
// What it holds:
//   1. The first stop of the Tab key is the skip link, it is visible while it has the focus, it says where it
//      leads in the page's language, and Enter puts the focus into the game (or the main part of the page).
//   2. One main per page; the header and the foot stand beside it, never inside; the header is a banner and the
//      foot a content-info landmark (no sectioning element between them and the body).
//   3. Every link, button and field has a name; no link carries a status region of its own, the page has one;
//      a German page marks the English names of the games as English.
//   4. At 320 by 256 CSS px (a 1280 by 1024 window at 400 %) nothing is wider than the window, with a streak in
//      the header too, and nothing that sticks to the lower edge takes more than a third of the height.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const base = process.env.COUNTRIVO_QA_BASE ?? 'http://localhost:3290';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('This check is local only.');
if (!process.env.PLAYWRIGHT_MODULE) throw new Error('Set PLAYWRIGHT_MODULE to an installed playwright-core/index.mjs.');
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });

// game: the page holds a board, so the skip link leads to the game. foot: the page ends with the site's foot.
const PAGES = [
  { path: '/', game: true, foot: true },
  { path: '/games/geo-wordle', game: true, foot: true },
  { path: '/games/higher-or-lower/play?mode=practice', game: true, foot: true },
  { path: '/quiz/capitals-of-europe', game: true, foot: true },
  { path: '/leaderboard', foot: true },
  { path: '/party', foot: true },
  { path: '/practice', foot: true },
  { path: '/you', foot: true },
  { path: '/weekly', foot: true },
  { path: '/about', foot: true },
  { path: '/no-such-page', status: 404 },
];
const ENGLISH_ONLY = [{ path: '/countries/france', foot: true }, { path: '/categories/population', foot: true }, { path: '/sources', foot: true }];
const SKIP = { en: { game: 'Skip to the game', content: 'Skip to the content' }, de: { game: 'Zum Spiel', content: 'Zum Inhalt' } };
const GAME_NAMES = ['Higher or Lower', 'GeoWordle', 'Flag Quiz', 'Pinpoint', 'Size Up', 'Stat Guesser', 'Flag Mixer', 'Blind Pick', 'Country Draft'];

const only = process.env.COUNTRIVO_ACCESS_ONLY?.split(',');
let checks = 0;
const failures = [];
function check(value, label) { checks++; if (!value) failures.push(label); }

async function open(context, url) {
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  await page.route('**/*', route => {
    const request = route.request();
    if (request.method() !== 'GET' && request.method() !== 'HEAD') return route.abort('blockedbyclient');
    if (new URL(request.url()).origin !== new URL(base).origin) return route.abort('blockedbyclient');
    return route.continue();
  });
  const response = await page.goto(base + url, { waitUntil: 'networkidle' });
  // The skip link moves the focus with a script (before that it is a plain link to the main part): wait until React
  // has taken the page over. The props stand on the link a moment before its handlers answer, hence the pause.
  await page.waitForFunction(() => { const link = document.querySelector('.skip-link'); return !!link && Object.keys(link).some(key => key.startsWith('__reactProps')); });
  await page.waitForTimeout(250);
  // The tools of next dev are no part of the site; on some pages they stand before the body in the order of the Tab key.
  await page.evaluate(() => document.querySelectorAll('nextjs-portal').forEach(node => node.remove()));
  return { page, status: response?.status() ?? 0 };
}

/** Everything the landmarks and the names owe, read from the page as it stands. */
function readPage(gameNames) {
  const visible = node => { const box = node.getBoundingClientRect(), style = getComputedStyle(node); return box.width > 0 && box.height > 0 && style.visibility !== 'hidden' && style.display !== 'none'; };
  const landmarkParent = node => node.parentElement?.closest('main, article, aside, nav, section, [role="main"]') ?? null;
  const text = node => (node.textContent ?? '').replace(/\s+/g, ' ').trim();
  const labelled = node => (node.getAttribute('aria-labelledby') ?? '').split(/\s+/).map(id => text(document.getElementById(id) ?? document.createElement('i'))).join(' ').trim();
  const named = node => {
    if (node.getAttribute('aria-label')?.trim() || labelled(node) || node.getAttribute('title')?.trim()) return true;
    if (node.matches('input, select, textarea')) {
      if (['hidden', 'submit', 'button', 'reset'].includes(node.type)) return true;
      return !!(node.id && document.querySelector(`label[for="${CSS.escape(node.id)}"]`)) || !!node.closest('label');
    }
    const clone = node.cloneNode(true);
    clone.querySelectorAll('[aria-hidden="true"]').forEach(hidden => hidden.remove());
    if (text(clone)) return true;
    return [...clone.querySelectorAll('img[alt], svg[aria-label], [aria-label]')].some(inner => (inner.getAttribute('alt') ?? inner.getAttribute('aria-label') ?? '').trim());
  };
  const describe = node => `${node.tagName.toLowerCase()}${node.className && typeof node.className === 'string' ? '.' + node.className.trim().split(/\s+/).join('.') : ''}${node.getAttribute('href') ? `[href="${node.getAttribute('href')}"]` : ''}`;
  const mains = [...document.querySelectorAll('main, [role="main"]')];
  const header = document.querySelector('header.site-header'), foot = document.querySelector('footer.site-foot');
  const controls = [...document.querySelectorAll('a[href], button, input, select, textarea, [role="button"], [role="radio"], [role="slider"], [role="combobox"]')].filter(node => !node.closest('[aria-hidden="true"]') && !node.closest('[hidden]') && visible(node));
  // A name of a game that is the whole text of its element stands as a name of its own.
  const lone = [...document.querySelectorAll('.chain-name, .home-tile-title, .site-foot-group a, .play-title, .practice-tile-copy > b, .lbp-pick-name > b, .hub-card h3')].flatMap(node => {
    const own = [...node.childNodes].filter(child => child.nodeType === 3 || (child.nodeType === 1 && !child.matches('small, .sr-only, .navigation-status'))).map(child => child.textContent).join('').trim();
    return gameNames.includes(own) ? [{ what: describe(node), name: own, lang: (node.querySelector('[lang]') ?? node.closest('[lang]'))?.getAttribute('lang') ?? '' }] : [];
  });
  return {
    lang: document.documentElement.lang,
    mains: mains.length,
    mainId: mains[0]?.id ?? '',
    nested: mains.filter(main => main.parentElement?.closest('main, [role="main"]')).length,
    headerIn: header ? describe(landmarkParent(header) ?? document.createElement('none')) : 'missing',
    footIn: foot ? describe(landmarkParent(foot) ?? document.createElement('none')) : 'missing',
    headerBeforeMain: !!header && !!mains[0] && !!(header.compareDocumentPosition(mains[0]) & Node.DOCUMENT_POSITION_FOLLOWING),
    footAfterMain: !!foot && !!mains[0] && !!(mains[0].compareDocumentPosition(foot) & Node.DOCUMENT_POSITION_FOLLOWING),
    h1InMain: !!mains[0]?.querySelector('h1'),
    h1: document.querySelectorAll('h1').length,
    nameless: controls.filter(node => !named(node)).map(describe),
    statusInLinks: document.querySelectorAll('a [role="status"], a[role="status"], a [aria-live]').length,
    emptyStatusSpans: document.querySelectorAll('a .navigation-status').length,
    announcers: document.querySelectorAll('.navigation-announcer[role="status"]').length,
    announcerText: text(document.querySelector('.navigation-announcer') ?? document.createElement('i')),
    lone,
  };
}

try {
  for (const locale of ['en', 'de']) {
    const pages = locale === 'en' ? [...PAGES, ...ENGLISH_ONLY] : PAGES;
    for (const target of pages) {
      const url = (locale === 'de' ? '/de' : '') + (target.path === '/' && locale === 'de' ? '' : target.path) || '/';
      // COUNTRIVO_ACCESS_ONLY=/de,/party runs a part of the pages; the whole list is the check.
      if (only && !only.includes(url)) continue;
      const at = `${url}:`;

      // ── keyboard and landmarks, on a desktop window ─────────────────────────────────────────────────────
      const desktop = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
      try {
        const { page, status } = await open(desktop, url);
        check(status === (target.status ?? 200), `${at} answers ${status}, expected ${target.status ?? 200}`);
        const read = await page.evaluate(readPage, GAME_NAMES);
        check(read.lang === locale, `${at} html lang is "${read.lang}"`);
        check(read.mains === 1, `${at} ${read.mains} main landmarks, expected exactly one`);
        check(read.nested === 0, `${at} a main inside a main`);
        check(read.mainId === 'content', `${at} the main has no id "content" for the skip link`);
        check(read.headerIn === 'none', `${at} the header stands inside ${read.headerIn}, so it is no banner`);
        check(read.headerBeforeMain, `${at} the header does not come before the main`);
        if (target.foot) {
          check(read.footIn === 'none', `${at} the foot stands inside ${read.footIn}, so it is no content-info landmark`);
          check(read.footAfterMain, `${at} the foot does not come after the main`);
        }
        check(read.h1 === 1 && read.h1InMain, `${at} ${read.h1} h1, inside the main: ${read.h1InMain}`);
        check(read.nameless.length === 0, `${at} controls without a name: ${read.nameless.slice(0, 5).join(', ')}`);
        check(read.statusInLinks === 0 && read.emptyStatusSpans === 0, `${at} ${read.statusInLinks} status regions and ${read.emptyStatusSpans} idle status spans inside links`);
        check(read.announcers === 1 && read.announcerText === '', `${at} ${read.announcers} shared status regions, saying "${read.announcerText}" at rest`);
        if (locale === 'de') {
          const unmarked = read.lone.filter(one => one.lang !== 'en');
          check(unmarked.length === 0, `${at} English game names without lang="en": ${unmarked.slice(0, 4).map(one => `${one.name} in ${one.what}`).join('; ')}`);
          if (target.path === '/') check(read.lone.length >= 18, `${at} only ${read.lone.length} game names found on the German home (chain, tiles, foot)`);
        } else check(read.lone.every(one => one.lang === 'en'), `${at} a game name in an element of another language`);

        // The first Tab.
        await page.keyboard.press('Tab');
        // The link comes into view with the focus. A loaded machine now and then paints that a few frames late (1 of 25
        // pages in one run of three), so it gets two seconds to arrive; a link that stays outside still fails below.
        await page.waitForFunction(() => { const node = document.activeElement; return !!node && node.matches('.skip-link') && node.getBoundingClientRect().top >= 0; }, null, { timeout: 2000 }).catch(() => {});
        const skip = await page.evaluate(() => {
          const node = document.activeElement, box = node?.getBoundingClientRect();
          return node && box ? { cls: node.className, text: node.textContent, href: node.getAttribute('href'), top: box.top, left: box.left, right: box.right, bottom: box.bottom, width: box.width, height: box.height,
            seen: document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2) === node } : null;
        });
        const words = SKIP[locale][target.game ? 'game' : 'content'];
        check(skip?.cls === 'skip-link', `${at} the first Tab reaches "${skip?.text}" (${skip?.cls}), not the skip link`);
        check(skip?.text === words, `${at} the skip link says "${skip?.text}", expected "${words}"`);
        check(!!skip && skip.seen && skip.top >= 0 && skip.left >= 0 && skip.right <= 1280 && skip.height >= 44, `${at} the focused skip link is not visible in the window (${JSON.stringify(skip)})`);
        check(skip?.href === '#content', `${at} without scripts the skip link leads to "${skip?.href}"`);
        await page.keyboard.press('Enter');
        const landed = await page.evaluate(() => {
          const node = document.activeElement;
          return { tag: node?.tagName, cls: typeof node?.className === 'string' ? node.className : '', inMain: !!node?.closest('main'), inStage: !!node?.closest('.play-stage, .play-table'), top: node?.getBoundingClientRect().top ?? -1 };
        });
        check(landed.inMain && landed.tag !== 'BODY', `${at} after the skip link the focus is on ${landed.tag}.${landed.cls}, outside the main`);
        if (target.game) check(landed.inStage, `${at} "${words}" leads to ${landed.tag}.${landed.cls}, not into the game`);
        check(landed.top >= -1 && landed.top < 800, `${at} the place the skip link leads to is not in the window (top ${landed.top})`);
        // The next Tab goes on inside the main part, not back to the header.
        await page.keyboard.press('Tab');
        const next = await page.evaluate(() => ({ inMain: !!document.activeElement?.closest('main'), inHeader: !!document.activeElement?.closest('header.site-header'), what: document.activeElement?.tagName }));
        check(next.inMain && !next.inHeader, `${at} the Tab after the skip link lands on ${next.what} outside the main`);
        await page.close();
      } finally { await desktop.close(); }

      // ── 400 % zoom: 320 by 256 CSS px ───────────────────────────────────────────────────────────────────
      const zoomed = await browser.newContext({ viewport: { width: 320, height: 256 }, reducedMotion: 'reduce' });
      try {
        const { page } = await open(zoomed, url);
        const measure = () => page.evaluate(() => {
          const width = document.documentElement.clientWidth, height = window.innerHeight;
          const wide = [...document.querySelectorAll('body *')].filter(node => {
            if (node.closest('[aria-hidden="true"], .sr-only, .skip-link') || node.closest('svg')) return false;
            const box = node.getBoundingClientRect();
            if (box.width === 0 || box.height === 0 || box.right <= width + 1) return false;
            // What scrolls inside a box of its own (a table, a strip) is not wider than the window.
            for (let up = node.parentElement; up && up !== document.body; up = up.parentElement) { const flow = getComputedStyle(up).overflowX; if (flow !== 'visible') return false; }
            return true;
          }).slice(0, 4).map(node => `${node.tagName.toLowerCase()}.${typeof node.className === 'string' ? node.className : ''} to ${Math.round(node.getBoundingClientRect().right)}`);
          const stuck = [...document.querySelectorAll('body *')].filter(node => {
            const style = getComputedStyle(node);
            if (style.position !== 'sticky' && style.position !== 'fixed') return false;
            if (style.position === 'sticky' && style.bottom === 'auto') return false;
            const box = node.getBoundingClientRect();
            return box.height > height / 3 && box.width > width / 2 && box.bottom >= height - 1 && box.top < height && style.visibility !== 'hidden' && style.display !== 'none';
          }).map(node => `${node.tagName.toLowerCase()}.${typeof node.className === 'string' ? node.className : ''} ${Math.round(node.getBoundingClientRect().height)} px`);
          return { scroll: document.documentElement.scrollWidth, width, height, wide, stuck };
        });
        const plain = await measure();
        check(plain.scroll <= plain.width + 1, `${at} at 320 by 256 the page is ${plain.scroll} px wide (${plain.wide.join('; ')})`);
        check(plain.stuck.length === 0, `${at} at 320 by 256 a bar at the lower edge takes more than a third of the height: ${plain.stuck.join('; ')}`);
        // A browser without a played day has no streak in the header. The flame and a count of three digits are put
        // where the server would put them, with the server's own markup (src/ui/streak.tsx), to hold the header's width.
        const hadStreak = await page.evaluate(() => {
          const side = document.querySelector('.site-header-side');
          if (!side || getComputedStyle(side.closest('.site-header')).display === 'none') return null;
          if (side.querySelector('.st')) return true;
          const flame = document.createElement('span');
          flame.className = 'st';
          flame.innerHTML = '<svg class="fl" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"></svg><b class="num">365</b>';
          side.insertBefore(flame, side.querySelector('.header-language'));
          side.dataset.streak = 'true';
          return false;
        });
        if (hadStreak !== null) {
          const streak = await measure();
          check(streak.scroll <= streak.width + 1, `${at} at 320 by 256 with a streak in the header the page is ${streak.scroll} px wide (${streak.wide.join('; ')})`);
          const header = await page.evaluate(() => { const you = document.querySelector('.site-header .header-you')?.getBoundingClientRect(); return you ? { right: you.right, width: you.width, height: you.height } : null; });
          check(!!header && header.right <= 320 && header.width >= 44 && header.height >= 44, `${at} "You" in the header with a streak: ${JSON.stringify(header)}`);
        }
        await page.close();
      } finally { await zoomed.close(); }
      console.log(`${url}: landmarks, skip link, names and 320 by 256 hold.`);
    }
  }
} finally { await browser.close(); }

if (failures.length) { console.error(failures.map(line => `FAIL ${line}`).join('\n')); assert.fail(`${failures.length} of ${checks} access checks failed.`); }
console.log(`${checks} access checks passed on ${PAGES.length * 2 + ENGLISH_ONLY.length} pages in two languages; every write blocked.`);
