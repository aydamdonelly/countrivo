// No word is torn over two lines, no figure stands on another line than its unit, and the name of a game looks like the
// text it stands in. In a real browser, local only, makes no move.
//
//   COUNTRIVO_QA_BASE=http://localhost:3600 PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs node scripts/check-torn-words.mjs [widths]
//
// Every kind of page from the five sitemaps (of the country, list and ranking pages the ones with the longest
// addresses, which have the longest names), the pages outside them and all archives, at 320, 360, 820 and 1280 px.
// A word may break where the browser hyphenates it: in an element with `hyphens: auto`, from twelve letters on
// (src/styles/base.css). Everything else that breaks inside is a column too narrow for what stands in it: on
// 24 December 2026 "Mauretanien" stood letter by letter under each other in yesterday's answers on a small phone.
// The map quiz asks for another country on every visit, so there every name is put in the place of the one asked for.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { strayNames } from './stray-names.mjs';

const base = process.env.COUNTRIVO_QA_BASE ?? 'http://localhost:3600';
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) throw new Error('local servers only');
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const widths = (process.argv[2] ?? '320,360,820,1280').split(',').map(Number);
const SAMPLE = 14, WORKERS = 6;
const data = file => JSON.parse(readFileSync(new URL(`../src/data/${file}`, import.meta.url), 'utf8'));
const english = data('countries.json').map(country => country.name), german = Object.values(data('country-names-de.json'));

const locs = text => [...text.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => new URL(match[1]).pathname);
const maps = [...(await (await fetch(`${base}/robots.txt`)).text()).matchAll(/Sitemap: (\S+)/g)].map(match => new URL(match[1]).pathname);
const listed = (await Promise.all(maps.map(async path => locs(await (await fetch(base + path)).text())))).flat();
if (listed.length < 300) throw new Error(`the sitemaps list ${listed.length} addresses`);
const kinds = new Map();
for (const path of listed) {
  const kind = /^\/(countries|lists|categories)\/./.exec(path)?.[1] ?? '';
  kinds.set(kind, [...kinds.get(kind) ?? [], path]);
}
const games = ['higher-or-lower', 'geo-wordle', 'flag-quiz', 'pinpoint', 'size-up', 'stat-guesser', 'flag-mixer', 'blind-pick', 'country-draft'];
const paths = [...new Set([
  ...[...kinds].flatMap(([kind, all]) => kind ? [...all].sort((a, b) => b.length - a.length).slice(0, SAMPLE) : all),
  ...['', '/de'].flatMap(prefix => [`${prefix}/you`, `${prefix}/weekly`, `${prefix}/party`, `${prefix}/archive`, `${prefix}/leaderboard`, `${prefix}/feedback`, ...games.map(slug => `${prefix}/games/${slug}/archive`)]),
])];

/** Runs in the page: what is torn, with the element it stands in. */
function torn() {
  const out = new Set(), walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const lines = range => {
    const tops = [];
    for (const rect of range.getClientRects()) if (rect.width > 0.5 && !tops.some(top => Math.abs(top - rect.top) < 6)) tops.push(rect.top);
    return tops.length;
  };
  const part = (node, from, length) => { const range = document.createRange(); range.setStart(node, from); range.setEnd(node, from + length); return range; };
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const element = node.parentElement;
    if (!node.textContent.trim() || element.closest('script, style, noscript, svg, [hidden], .sr-only, template')) continue;
    if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const box = element.getBoundingClientRect();
    if (box.width < 3 || box.height < 3) continue;
    const name = node_ => (node_?.className?.baseVal ?? node_?.className ?? '').toString().split(' ')[0];
    const where = `${element.tagName.toLowerCase()}.${name(element)} in .${name(element.parentElement?.closest('[class]'))}`;
    const hyphens = getComputedStyle(element).hyphens === 'auto';
    for (const match of node.textContent.matchAll(/[\p{L}\p{N}’'.,]{3,}/gu)) {
      if (hyphens && match[0].length >= 12) continue;
      if (lines(part(node, match.index, match[0].length)) > 1) out.add(`"${match[0]}" is torn (${where})`);
    }
    for (const match of node.textContent.matchAll(/\d (?:%|\$|km²|km\b|(?:Tsd|Mio|Mrd|Bio)\.|(?:million|billion|trillion|Millionen|Milliarden)\b)/gu)) {
      if (lines(part(node, match.index, match[0].length)) > 1) out.add(`"${node.textContent.slice(Math.max(0, match.index - 12), match.index + match[0].length + 6).trim()}": figure and unit on two lines (${where})`);
    }
  }
  return [...out];
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const faults = new Map(), jobs = widths.flatMap(width => paths.map(path => ({ width, path })));
let at = 0, seen = 0;
const note = (text, where) => faults.set(text, [...faults.get(text) ?? [], where]);
try {
  await Promise.all(Array.from({ length: WORKERS }, async () => {
    while (at < jobs.length) {
      const { width, path } = jobs[at++], phone = width < 700;
      const context = await browser.newContext({ viewport: { width, height: 800 }, isMobile: phone, hasTouch: phone, reducedMotion: 'reduce', locale: /^\/de(\/|$)/.test(path) ? 'de-DE' : 'en-GB' });
      const page = await context.newPage();
      await page.route('**/*', route => route.request().method() === 'POST' ? route.abort() : route.continue());
      const answer = await page.goto(base + path, { waitUntil: 'load' });
      if (!answer?.ok()) note(`status ${answer?.status()}`, `${width} ${path}`);
      // what is folded away or left undrawn below the window is read too
      await page.evaluate(() => {
        for (const details of document.querySelectorAll('details')) details.open = true;
        const style = document.createElement('style');
        style.textContent = '* { content-visibility: visible !important }';
        document.head.append(style);
      });
      await page.waitForTimeout(100);
      for (const text of [...await page.evaluate(torn), ...await page.evaluate(strayNames)]) note(text, `${width} ${path}`);
      if (/\/world-map-quiz$/.test(path)) {
        const asked = page.locator('.mq-country > span:last-child');
        for (const name of path.startsWith('/de/') ? german : english) {
          await asked.evaluate((element, text) => { element.textContent = text; }, name);
          for (const text of await page.evaluate(torn)) note(text, `${width} ${path}`);
        }
      }
      seen += 1;
      await context.close();
    }
  }));
} finally { await browser.close(); }

if (faults.size) {
  for (const [text, where] of faults) console.error(`${text}: ${where.slice(0, 3).join(', ')}${where.length > 3 ? ` and ${where.length - 3} more` : ''}`);
  console.error(`check-torn-words: ${faults.size} different faults on ${seen} pages`);
  process.exit(1);
}
console.log(`check-torn-words: ${seen} pages checked (${paths.length} addresses at ${widths.join(', ')} px); no word torn, every figure beside its unit, every game's name set like its text`);
