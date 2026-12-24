import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
if (!process.env.PLAYWRIGHT_MODULE) throw new Error('Set PLAYWRIGHT_MODULE to an existing playwright-core/index.mjs.');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const base=process.env.COUNTRIVO_QA_BASE??'http://localhost:3290';
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const out='.check-render/intuitive';mkdirSync(out,{recursive:true});
const results=[];let checks=0;
const dailyCount=JSON.parse(readFileSync('src/data/game-registry.json','utf8')).filter(game=>game.availableModes?.includes('daily')).length;
function check(ok,label){assert(ok,label);checks++;}
// firstScreen: only the words that stand in the window as the page opens.
function visibleWords(firstScreen){
 // A game stands in the frame since 23 December 2026: on a wide window the chain of nine is on its left and today's board
 // on its right, and the page ends in the foot with every place of the site. All three are lists to look up, as on the home,
 // and are left out. What was counted before the frame is counted now against the same limit: the header and the game.
 const skip=firstScreen?'.play-board, .chain-list, .home-rows':'.play-board, .play-chain, .site-foot';
 const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let text='';
 for(let node=walker.nextNode();node;node=walker.nextNode()){
  const parent=node.parentElement;if(!parent||parent.closest('script,style,.sr-only,nextjs-portal'))continue;
  if(skip&&parent.closest(skip))continue;
  let hidden=false;
  for(let element=parent;element;element=element.parentElement){
   if(element.tagName==='DETAILS'&&!element.open&&!element.querySelector(':scope > summary')?.contains(parent)){hidden=true;break;}
   if(element.hasAttribute('popover')&&!element.matches(':popover-open')){hidden=true;break;}
  }
  if(hidden)continue;
  const range=document.createRange();range.selectNode(node);const box=range.getBoundingClientRect();
  if(box.width>1&&box.height>1&&(!firstScreen||box.top<innerHeight&&box.bottom>0))text+=' '+node.textContent;
 }
 return text.trim().split(/\s+/).filter(Boolean).length;
}
try {
 for(const width of [320,390,1440]) {
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'}),page=await context.newPage();
  page.setDefaultTimeout(15000);let posts=0;const errors=[];
  page.on('request',request=>{if(request.method()==='POST'&&request.headers()['next-action'])posts++;});
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',async route=>{if(route.request().method()==='POST'&&route.request().headers()['next-action'])await route.abort();else await route.continue();});
  for(const [name,path] of [['home','/'],['practice','/practice'],...['country-draft','flag-quiz','higher-or-lower','stat-guesser','geo-wordle','size-up','flag-mixer','pinpoint','blind-pick','speed-flags'].map(slug=>[slug,`/games/${slug}/play?mode=practice`])]) {
   const response=await page.goto(base+path,{waitUntil:'networkidle'});
   await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].filter(image=>{const r=image.getBoundingClientRect();return image.checkVisibility()&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth;}).map(image=>image.decode().catch(()=>{})));});
   check(response?.status()===200,`${name}@${width} HTTP`);
   check(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),`${name}@${width} no overflow`);
   // 23 December 2026: the home carries the day's leaderboard, the nine tiles and a foot with every place, and practice lists
   // all eleven boards and the same foot. Their whole pages are long by design, so for these two the measure is the first
   // screen (the window is 900 px tall); every game page is still counted whole.
   // On a wide window the day's leaderboard and the list of the nine stand beside the board: rows of names and
   // scores are a table to look up, not words to read first, and are left out of the count.
   const firstScreen=name==='home'||name==='practice';
   const words=await page.evaluate(visibleWords,firstScreen);
   check(words<110,`${name}@${width} must stay concise, got ${words} visible words${firstScreen?' in the first screen':''}`);
   if(name==='home'){
    check(await page.locator('.home-tiles .home-tile-link').count()===dailyCount,`Home shows one direct choice per daily (${dailyCount}, from the registry)`);
    check(await page.locator('.home-tiles a').count()===dailyCount,'Tiles carry no per-game Practice/Archive bars');
    check(await page.locator('.table-home > :not(.site-foot) a[href="/practice"]').count()===1&&await page.locator('.table-home > :not(.site-foot) a[href="/archive"]').count()===1,'Practice and Archive appear once, below the tiles (the foot aside)');
    check(await page.locator('.home-tile[data-state="now"]').count()===1&&await page.locator('.home-tile[data-state="now"]').first().evaluate(tile=>tile===tile.parentElement.firstElementChild)&&(await page.locator('h1').first().textContent())==='Nine geography games a day','A first visit sees one game ready to play, the first of the day, under one headline');
    check(await page.locator('.table-home .btn-primary:visible').count()===0,'Below the board no primary action competes with the game');
   }
   if(name==='country-draft'){check(await page.locator('.dr-country').count()===3,'Draft immediately displays choices');check(await page.locator('.game-help-panel').evaluateAll(nodes=>nodes.filter(node=>getComputedStyle(node).display!=='none').length)===0,'Draft rules do not block playing');}
   const help=page.locator('.game-help-trigger');
   if(await help.count()&&await help.isVisible()) {
    await help.click();check(await page.locator('.game-help-panel:popover-open').count()===1,'Help opens natively');
    await page.keyboard.press('h');await page.keyboard.press('n');await page.keyboard.press('1');
    check(posts===0,'Reading help cannot trigger game moves');
    await page.keyboard.press('Escape');check(await page.locator(':popover-open').count()===0,'Escape closes help');
    check(await help.evaluate(element=>element===document.activeElement),'Help restores keyboard focus');
   }
   await page.screenshot({path:`${out}/${name}-${width}.png`,animations:'disabled'});
   results.push({name,width,words});
   console.log(`${name}@${width}: ${words} visible words`);
  }
  check(posts===0,'Visual review writes no game runs');check(errors.length===0,`No runtime errors @${width}: ${errors.join('; ')}`);
  await context.close();
 }
 writeFileSync(`${out}/report.json`,JSON.stringify({checks,results},null,2)+'\n');
 console.log(`Intuitive UI: ${checks} checks passed. Visible words per initial screen: ${Math.min(...results.map(row=>row.words))}–${Math.max(...results.map(row=>row.words))}. No game runs written.`);
} finally {await browser.close();}
