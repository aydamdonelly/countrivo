// Real SSR components and native browser pixels; no game submissions or database writes.
import assert from 'node:assert/strict';
import Module from 'node:module';
import {createRequire} from 'node:module';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {require as tsxRequire} from 'tsx/cjs/api';

const base = process.env.COUNTRIVO_QA_BASE ?? 'http://localhost:3290';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('Local only.');
const originalLoad = Module._load;
const originalCss = Module._extensions['.css'];
Module._extensions['.css'] = () => undefined;
Module._load = function(request, parent, isMain) {
  if (request === 'server-only') return {};
  if (request.endsWith('.css')) return {};
  if (/(?:^|\/)game-play-link$/.test(request)) return {GamePlayLink:({children, href}) => React.createElement('a', {href}, children)};
  if (/(?:^|\/)navigation-link$/.test(request)) return {NavigationLink:({children, href, className, ...props}) => React.createElement('a', {href, className, 'data-game':props['data-game']}, children)};
  return originalLoad.call(this, request, parent, isMain);
};
let checks = 0;
const check = (value, label) => {assert(value, label); checks++;};
const out = '.check-render/daily-clay';
mkdirSync(out, {recursive:true});
let games, Clay, COLOR_FRAMES, GameTiles, GameRow, readDone, dailyRefs;
try {
  ({Clay, COLOR_FRAMES} = tsxRequire('../src/ui/clay.tsx', import.meta.url));
  // 23 December 2026: the home draws its nine games as tiles (src/features/home/game-tiles.tsx); the card of the October home is gone.
  ({GameTiles} = tsxRequire('../src/features/home/game-tiles.tsx', import.meta.url));
  ({GameRow} = tsxRequire('../src/ui/game-row.tsx', import.meta.url));
  ({readDone} = tsxRequire('../src/server/progress.ts', import.meta.url));
  const all = tsxRequire('../src/content/table.ts', import.meta.url).TABLE_GAMES;
  const {getAllGames,getDailyGames}=tsxRequire('../src/lib/data/registry.ts',import.meta.url);
  const {practiceBoards}=tsxRequire('../src/features/home/practice-page.tsx',import.meta.url);
  ({dailyRefs}=tsxRequire('../src/features/play/server.ts',import.meta.url));
  // 24 December 2026: the owner's order of the nine dailies, Country Draft first, then the practice drills.
  const order=['country-draft','geo-wordle','size-up','flag-mixer','higher-or-lower','pinpoint','stat-guesser','blind-pick','flag-quiz','speed-flags','capital-quiz'];
  const slugs=items=>items.map(item=>item.slug);
  check(JSON.stringify(slugs(getAllGames()))===JSON.stringify(order),'Central roster follows the registry order');
  check(JSON.stringify(slugs(all))===JSON.stringify(order),'All visual presentations follow the complete central roster');
  check(JSON.stringify(slugs(dailyRefs()))===JSON.stringify(slugs(getDailyGames())),'Next-game choices follow the central daily order');
  const tileOrder=[...renderToStaticMarkup(React.createElement(GameTiles,{locale:'en',dailies:dailyRefs(),day:{available:false},scores:{},open:new Set()})).matchAll(/class="home-tile" data-game="([a-z-]+)"/g)].map(match=>match[1]);
  check(JSON.stringify(tileOrder)===JSON.stringify(slugs(getDailyGames())),'The home tiles follow the central daily order, all nine');
  const practice=practiceBoards('en');
  check(JSON.stringify(slugs(practice.dailies))===JSON.stringify(slugs(getDailyGames()))&&JSON.stringify([...slugs(practice.dailies),...slugs(practice.drills)].sort())===JSON.stringify([...order].sort()),'Practice lists every game: the dailies in the central order, then the drills');
  games = all.filter(game => getDailyGames().some(daily=>daily.slug===game.slug));
} finally {
  Module._load = originalLoad;
  if (originalCss) Module._extensions['.css'] = originalCss;
  else delete Module._extensions['.css'];
}
// Dailies whose clay has no generated colour frame. Size Up's folded map (stat-area-km2) is one frame that is
// in colour as it is, so it shows in its original tone and has no "-color" bitmap; it stays here for good.
// A daily that is waiting for its colour frame is listed here until the frame is committed.
const plainDone = new Set(['size-up']);
const framed = games.filter(game => !plainDone.has(game.slug));
check(games.every(game => plainDone.has(game.slug) !== COLOR_FRAMES.has(`${game.clay}/${game.done}`)), 'Every daily either has a generated colour frame or is named as one without');
let renderId = 0;
const render = (Component, props) => renderToStaticMarkup(React.createElement(Component, props), {identifierPrefix:`fixture-${renderId++}-`});
const day = '2026-10-28', edition = 'daily-clay-test';
const scores = Object.fromEntries(games.map(game => [game.slug, '0']));
const done = (date = day, e = edition) => readDone({get:() => ({value:encodeURIComponent(JSON.stringify({d:date,e,g:scores}))})},day,edition);
// One tile of the home as its first HTML: the whole list is rendered and the game's own <li> cut out.
const tile = (game, props) => {
  const html = render(GameTiles, {locale:'en',dailies:dailyRefs(),day:{available:false},scores:{},open:new Set(),...props});
  const start = html.indexOf(`<li class="home-tile" data-game="${game.slug}"`);
  assert(start >= 0, `${game.slug}: has a tile on the home`);
  return html.slice(start, html.indexOf('</li>', start));
};
for (const game of games) {
  // 25 November 2026 design pass: every tile shows its generated colour frame, played or not;
  // a finished daily is marked by its score badge, never by colour alone.
  // A daily without a generated frame shows its own frame in the original tone, in every state alike.
  const tone = plainDone.has(game.slug) ? 'original' : 'color';
  for (const [kind, props, expected] of [
    ['fresh', {}, tone],
    ['in progress', {open:new Set([game.slug])}, tone],
    ['on the board above', {current:game.slug}, tone],
    ['complete, including zero score', {scores:done()}, tone],
    ['yesterday', {scores:done('2026-10-27')}, tone],
    ['another edition', {scores:done(day,'old-edition')}, tone],
  ]) {
    const html = tile(game, props);
    check(html.includes(`data-clay-tone="${expected}"`), `${game.slug}: ${kind} has ${expected} in first HTML`);
    check(!html.includes('<filter')&&!html.includes('filter:'), `${game.slug}: no SVG tint or inline filter`);
    check(html.includes(`/${game.done}-color.webp`) === (expected === 'color'), `${game.slug}: ${kind} shows the generated colour bitmap`);
  }
  const row=render(GameRow,{slug:game.slug,title:game.title,href:`/games/${game.slug}/play?mode=daily`,dailyCompleted:true});
  check(row.includes(`data-clay-tone="${tone}"`)&&row.includes(`/${game.done}-color.webp`)===(tone==='color'), `${game.slug}: daily rows share the tile's artwork (${tone})`);
  check(render(GameRow,{slug:game.slug,title:game.title,href:`/games/${game.slug}/play?mode=practice`}).includes(`data-clay-tone="${tone}"`), `${game.slug}: practice rows show the same artwork`);
  // An object with a single frame has nothing to alternate with: the lead card draws one image and no stop motion.
  if (game.idle === game.done && plainDone.has(game.slug)) {
    const lead = tile(game, {current:game.slug});
    check(!lead.includes('clay-animated') && (lead.match(/<img /g) ?? []).length === 1, `${game.slug}: a one-frame object is drawn once on the tile of the game on the board, without stop motion`);
  }
}
const allHtml = render(GameTiles,{locale:'en',dailies:dailyRefs(),day:{available:false},scores,open:new Set()});
check((allHtml.match(/data-state="done"/g)??[]).length===games.length,'The full completed set marks every daily as done, a zero score included');
check(!allHtml.includes('<filter')&&!allHtml.includes('clay-material'), 'The full completed set contains no procedural SVG material');

if (!process.env.PLAYWRIGHT_MODULE) throw new Error('Set PLAYWRIGHT_MODULE to the installed playwright-core/index.mjs.');
const {chromium,webkit} = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const sharp = createRequire(import.meta.url)('sharp');
for(const game of framed){
  for(const width of [128,256,480]){
    const file=`public/clay/${game.clay}/${game.done}-color${width===480?'':`.${width}`}.webp`;
    const metadata=await sharp(file).metadata();
    check(metadata.width===width&&metadata.height===width&&metadata.hasAlpha,`${file}: correct square resolution and transparency`);
  }
}
const tokens = readFileSync('src/styles/tokens.css','utf8').replace(/@theme\s*\{/g,':root {');
const palette = {'country-draft':'draft','geo-wordle':'geo','pinpoint':'pin','blind-pick':'blind','higher-or-lower':'higher','stat-guesser':'stat'};
const rules = Object.entries(palette).map(([slug,token]) => `[data-game="${slug}"]{--game-accent:var(--color-game-${token})}`).join('');
const art = (game,tone) => `<div class="art" data-game="${game.slug}" data-tone="${tone}">${render(Clay,{object:game.clay,state:game.done,tone,loading:'eager',sizes:'480px'})}</div>`;
const fixture = `<html><head><base href="${base}/"><style>${tokens}\n${readFileSync('src/ui/clay.css','utf8')}\n${rules}\n*{box-sizing:border-box}body{margin:0;background:transparent;font:14px system-ui}.pair{display:flex}.art,.clay-object{position:relative;display:block;width:480px;height:480px}.clay-object img{display:block;width:100%;height:100%;object-fit:contain}.clay-motion-frame{position:absolute;inset:0}h2{margin:0;padding:12px}.tile{background:var(--game-accent);border-radius:12px;display:flex;flex-direction:column;align-items:center;padding:16px}.tile .art,.tile .clay-object{width:112px;height:112px}.tile h2{font-size:18px;text-align:center}.proof{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;padding:16px;background:var(--color-paper)}@media(max-width:500px){.proof{grid-template-columns:repeat(2,1fr);gap:12px;padding:12px}.tile .art,.tile .clay-object{width:72px;height:72px}.tile h2{font-size:16px}}</style></head><body>${framed.map(game=>`<section class="pair">${art(game,'monochrome')}${art(game,'color')}</section>`).join('')}</body></html>`;
const pixelReports = [];
// WebKit is driven where one is installed and named (PLAYWRIGHT_WEBKIT, as in check-native-map-navigation.mjs). The last
// line says which engines drew the artwork, so a run without WebKit never reads as one with it.
const engines = [['chromium',chromium],...(process.env.PLAYWRIGHT_WEBKIT?[['webkit',webkit]]:[])];
for (const [name, browserType] of engines) {
  const browser = await browserType.launch({headless:true,executablePath:name==='chromium'?process.env.PLAYWRIGHT_CHROMIUM??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':process.env.PLAYWRIGHT_WEBKIT});
  try {
    const page = await browser.newPage({viewport:{width:1000,height:900},reducedMotion:'reduce'});
    await page.route('**/*',route => route.request().method() === 'POST' ? route.abort('blockedbyclient') : route.continue());
    await page.setContent(fixture);
    await page.locator('img').evaluateAll(images => Promise.all(images.map(image => image.decode())));
    check(await page.locator('filter').count()===0, `${name}: artwork uses no SVG material`);
    check(await page.locator('[data-tone="color"] img').evaluateAll(images=>images.every(image=>/-color(?:\.(?:128|256))?\.webp$/.test(new URL(image.currentSrc).pathname)&&getComputedStyle(image).filter==='none')), `${name}: decoded generated color bitmaps have no filter`);
    for (const game of framed) {
      const raw = [];
      for (const tone of ['monochrome','color']) {
        const node = page.locator(`.art[data-game="${game.slug}"][data-tone="${tone}"]`);
        const buffer = await node.screenshot({omitBackground:true});
        raw.push(await sharp(buffer).ensureAlpha().raw().toBuffer());
      }
      let colorChroma=0,colorVisible=0,neutralVisible=0,neutralChroma=0,strongColor=0,edgeAlpha=0;
      for(let i=0;i<raw[0].length;i+=4){
        if(raw[0][i+3]>240){
          neutralVisible++;
          neutralChroma+=Math.max(...raw[0].subarray(i,i+3))-Math.min(...raw[0].subarray(i,i+3));
        }
        if(raw[1][i+3]>240){
          colorVisible++; const chroma=Math.max(...raw[1].subarray(i,i+3))-Math.min(...raw[1].subarray(i,i+3));
          colorChroma+=chroma;if(chroma>=25)strongColor++;
        }
        const pixel=i/4,x=pixel%480,y=Math.floor(pixel/480);
        if(x<4||x>=476||y<4||y>=476)edgeAlpha=Math.max(edgeAlpha,raw[1][i+3]);
      }
      check(neutralVisible>2000&&colorVisible>2000, `${name} ${game.slug}: both original and generated objects are visible`);
      check(edgeAlpha<=1, `${name} ${game.slug}: color artwork keeps transparent padding without clipping`);
      check(neutralChroma/neutralVisible<1, `${name} ${game.slug}: the original artwork is monochrome, the generated frame carries the colour`);
      check(colorChroma/colorVisible>25&&strongColor/colorVisible>0.4, `${name} ${game.slug}: solid visible color, not a faint tint (${colorChroma/colorVisible})`);
      pixelReports.push({browser:name,game:game.slug,edgeAlpha,meanChroma:colorChroma/colorVisible,strongColorFraction:strongColor/colorVisible});
    }
    await page.evaluate(titles => {
      const proof=document.createElement('div');proof.className='proof';
      document.querySelectorAll('.pair').forEach(pair => {
        const art=pair.querySelector('[data-tone="color"]');
        const tile=document.createElement('div');tile.className='tile';tile.dataset.game=art.dataset.game;
        const title=document.createElement('h2');title.textContent=titles[art.dataset.game];
        tile.append(art,title);proof.append(tile);
      });
      document.body.replaceChildren(proof);
    },Object.fromEntries(games.map(game=>[game.slug,game.title])));
    for(const width of [320,1440]){
      await page.setViewportSize({width,height:900});
      check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), `${name} ${width}: no overflow`);
      await page.screenshot({path:`${out}/${name}-${width}.png`,fullPage:true});
    }
  } finally {await browser.close();}
}
writeFileSync(`${out}/report.json`,JSON.stringify({checkedAt:new Date().toISOString(),checks,pixelReports},null,2)+'\n');
console.log(`${checks} daily clay checks passed: central order, SSR mode/date/edition, dedicated color bitmaps and transparent padding in ${engines.map(([name])=>name).join(' and ')}${engines.length===1?' (no WebKit named in PLAYWRIGHT_WEBKIT: not drawn there)':''}; no writes.`);
