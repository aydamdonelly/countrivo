// Local route integration: completion arrives in first HTML; never submit a game.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const base=process.env.COUNTRIVO_QA_BASE??'http://localhost:3290';
if(!['localhost','127.0.0.1'].includes(new URL(base).hostname))throw new Error('Local only.');
if(!process.env.PLAYWRIGHT_MODULE)throw new Error('Set PLAYWRIGHT_MODULE.');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const response=await fetch(`${base}/games/higher-or-lower/play?mode=daily`);
assert.equal(response.status,200);
const initial=(await response.text()).replaceAll('\\"','"');
const edition=initial.match(/"edition":"([^"\\]+)"/)?.[1];
const day=initial.match(/"dateKey":"([^"\\]+)"/)?.[1];
assert(edition&&day,'Live play route supplies the current date and edition');
const scores={'country-draft':'140 / 195','geo-wordle':'3 guesses','size-up':'431 of 600','flag-mixer':'412 of 600','pinpoint':'920 / 1,200','blind-pick':'+7','higher-or-lower':'11 / 13','stat-guesser':'440 / 600'};
// 25 November 2026: every tile shows its game's colour frame (unplayed games must look inviting);
// a finished daily is marked by data-state="done" and its check badge, never by colour alone.
const registry=JSON.parse(readFileSync('src/data/game-registry.json','utf8'));
const order=registry.map(game=>game.slug);
const dailyOrder=registry.filter(game=>game.availableModes?.includes('daily')).map(game=>game.slug);
// Size Up's folded map is one frame, in colour as it is: original tone, no generated "-color" bitmap. Capital Quiz borrows the globe.
const noColourFrame=new Set(['size-up','capital-quiz']);
const colourTiles=slugs=>slugs.filter(slug=>!noColourFrame.has(slug)).length;
// 23 December 2026: the three pages draw their own tiles. The home has nine coloured tiles under the board, /games nine
// cards and the two drills, /practice the two drills first (they exist for practice only) and then the nine dailies.
const drillOrder=order.filter(slug=>!dailyOrder.includes(slug));
const TILES={'/':'.home-tile','/games':'.hub-card, .hub-drills .practice-tile','/practice':'.practice-page .practice-tile'};
const ROSTER={'/':dailyOrder,'/games':order,'/practice':[...drillOrder,...dailyOrder]};
const out='.check-render/daily-clay';mkdirSync(out,{recursive:true});
let checks=0,blockedPosts=0;
const check=(value,label)=>{assert(value,label);checks++;};
const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
async function contextWith({g={},d=day,e=edition,javaScriptEnabled=true,width=390,progress=false}={}){
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',javaScriptEnabled});
  await context.addCookies([{name:'cv_done',value:encodeURIComponent(JSON.stringify({d,e,g})),url:base},...(progress?[{name:'cv_p_country-draft',value:encodeURIComponent(`${day}|${edition}|${Date.now().toString(36)}|m`),url:base}]:[])]);
  await context.route('**/*',route=>{if(route.request().method()==='POST'){blockedPosts++;return route.abort('blockedbyclient');}return route.continue();});
  return context;
}
try{
  for(const fixture of [
    {label:'fresh',g:{},expected:0},
    {label:'progress',g:{},progress:true,expected:0},
    {label:'zero score',g:{'country-draft':'0'},expected:1},
    {label:'today',g:scores,expected:Object.keys(scores).length},
    {label:'yesterday',g:scores,d:'2000-01-01',expected:0},
    {label:'old edition',g:scores,e:'old-color-test-edition',expected:0},
  ]){
    const context=await contextWith({...fixture,javaScriptEnabled:false});
    try{
      const page=await context.newPage();
      for(const path of ['/','/games','/practice']){
        const response=await page.goto(base+path,{waitUntil:'domcontentloaded'});
        check(response.status()===200,`${fixture.label} ${path}: successful route`);
        const tiles=TILES[path],each=selector=>tiles.split(', ').map(one=>`${one}${selector}`).join(', ');
        const finished=await page.locator(each('[data-state="done"]')).count();
        check(finished===(path==='/practice'?0:fixture.expected),`${fixture.label} ${path}: daily completion state is correct in first HTML (${finished})`);
        const slugs=await page.locator(tiles).evaluateAll(tiles=>tiles.map(tile=>tile.dataset.game));
        check(JSON.stringify(slugs)===JSON.stringify(ROSTER[path]),`${path}: tiles follow the registry roster (the game on the board keeps its own place among the home's tiles)`);
        const colours=await page.locator(each(' [data-clay-tone="color"]')).count();
        check(colours===colourTiles(slugs),`${fixture.label} ${path}: every tile with a colour frame shows it, played or not (${colours})`);
        check(await page.locator(each(' [data-clay-tone="monochrome"]')).count()===0,`${path}: no tile is greyed out`);
        check(await page.locator(each(' [data-clay-tone="color"] img')).evaluateAll(images=>images.every(image=>/-color\.webp$/.test(image.getAttribute('src')))),`${path}: completed first HTML references generated color artwork`);
        // The in-progress daily is the board of the home; its tile says that it lies above.
        if(fixture.progress&&path==='/'){
          check(await page.locator('.home-tile[data-game="country-draft"][data-state="now"]').count()===1&&await page.locator('.home-tile[data-state="now"]').count()===1,'The in-progress daily is the one game on the board of the home');
          check((await page.locator('.home-tile[data-game="country-draft"] .home-tile-action').textContent())==='On the board above','The tile of the in-progress daily says where it is');
        }
      }
    }finally{await context.close();}
  }
  for(const fixture of [
    {label:'home-mixed',width:390,path:'/',g:{'country-draft':scores['country-draft'],'geo-wordle':scores['geo-wordle'],'blind-pick':scores['blind-pick']},expected:3},
    {label:'games-complete',width:1440,path:'/games',g:scores,expected:Object.keys(scores).length},
    {label:'home-complete',width:320,path:'/',g:scores,expected:Object.keys(scores).length},
  ]){
    const context=await contextWith(fixture);
    try{
      const page=await context.newPage();const errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      page.on('console',message=>{if(message.type()==='error'&&/hydration|did not match|server rendered/i.test(message.text()))errors.push(message.text());});
      await page.goto(base+fixture.path,{waitUntil:'domcontentloaded'});
      const tiles=TILES[fixture.path],each=selector=>tiles.split(', ').map(one=>`${one}${selector}`).join(', ');
      // 24 December 2026: tiles below the first screen load their picture when they come near, so each is brought into the window before it is decoded.
      check(await page.locator(each(' img')).evaluateAll(images=>images.some(image=>image.loading==='lazy')),'Tiles below the first screen wait with their picture');
      await page.locator(each(' img')).evaluateAll(async images=>{for(const image of images){image.scrollIntoView({block:'center'});await image.decode();}scrollTo(0,0);});
      check(await page.locator(each('[data-state="done"]')).count()===fixture.expected,'Hydration retains the server completion state');
      check(await page.locator(each(' filter')).count()===0,'Hydrated cards contain no SVG tint filter');
      check(await page.locator(each(' [data-clay-tone="color"] img')).evaluateAll(images=>images.every(image=>/-color(?:\.(?:128|256))?\.webp$/.test(new URL(image.currentSrc).pathname)&&getComputedStyle(image).filter==='none')),'Tile artwork uses decoded generated color files with no filter');
      check(await page.locator(each(' img')).evaluateAll(images=>images.every(image=>getComputedStyle(image).filter==='none')),'No tile artwork is filtered to grey');
      // The own result now stands in the text column beside the artwork: it must never lie over it.
      if(fixture.width<768)check(await page.locator('.home-tile-link, .hub-card-link').evaluateAll(cards=>cards.every(card=>{
        const badge=card.querySelector('.home-tile-own, .hub-card-own'),art=card.querySelector('.clay-object');
        if(!badge||!art)return true;
        const a=badge.getBoundingClientRect(),b=art.getBoundingClientRect();
        return a.left>=b.right+4||a.right+4<=b.left||a.top>=b.bottom+4||a.bottom+4<=b.top;
      })),'Mobile results keep a reserved gap beside or above all artwork');
      check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No horizontal overflow');
      check(errors.length===0,`No hydration/runtime errors: ${errors.join('; ')}`);
      await page.screenshot({path:`${out}/live-${fixture.label}-${fixture.width}.png`,fullPage:true});
    }finally{await context.close();}
  }
  writeFileSync(`${out}/route-report.json`,JSON.stringify({checkedAt:new Date().toISOString(),checks,day,edition,blockedPosts},null,2)+'\n');
  console.log(`${checks} live daily-color route checks passed: first HTML, hydration, date/edition, progress and practice; all POSTs blocked.`);
}finally{await browser.close();}
