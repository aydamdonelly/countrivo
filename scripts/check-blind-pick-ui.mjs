import assert from 'node:assert/strict';
import Module, { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Blind Pick in the play frame, held in a real browser. Every POST is intercepted; game and usage state stay in memory.
// What it holds: a tap chooses and only the button locks, nothing is invented while a move is out, the board never
// changes shape, every ranking and the one undo stay on a phone screen, the rank is the figure of a tile, the help
// sheet explains the scoring, the result names both boards, and German says all of it.
const require=createRequire(import.meta.url), load=Module._load;
Module._load=function(name,parent,main){return name==='server-only'?{}:load.call(this,name,parent,main);};
const {gameModule,legacyGameModule}=require('../src/games/blind-pick/module.ts');
const {STAT_DEFINITIONS,statDefinition,statLabel,statWording,worldRankQuality}=require('../src/lib/game-logic/blind-pick/display.ts');
const {computeResult}=require('../src/lib/game-logic/blind-pick/scoring.ts');
const {blindView}=require('../src/server/blind-session.ts');
const base=process.env.COUNTRIVO_QA_BASE??'http://localhost:3290';
if(!['localhost','127.0.0.1'].includes(new URL(base).hostname))throw new Error('Local QA only');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const out='.check-render/blind-pick';mkdirSync(out,{recursive:true});
const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date());
const artworkSeen=new Set();
const viewportChecks=[];
let checks=0;
function check(ok,label){assert(ok,label);checks++;}
// React reads a string that starts with $ as a reference ("$7 425" would be chunk 7), so such strings are escaped as $$.
const flight=value=>JSON.stringify(value,(_key,item)=>(typeof item==='string'&&item.startsWith('$')?`$${item}`:item));
const respond=(route,value)=>route.fulfill({status:200,contentType:'text/x-component',body:`0:{"a":"$@1","f":""}\n1:${flight(value)}\n`});
// The phone scenarios need a long country as the second one dealt. Which seed deals it moves with every change of
// the pool (it was 16 until Taiwan replaced Israel on 11 December 2026), so the fixture looks the seed up.
const LONG_COUNTRY='Saint Vincent and the Grenadines';
const longSeed=Array.from({length:5000},(_,index)=>index+1).find(seed=>gameModule.create(seed,'practice',day).g.config.countries[1]?.name===LONG_COUNTRY);
assert(longSeed,`A practice seed deals ${LONG_COUNTRY} second`);

async function fixture(viewport,{legacy=false,mode='practice',seed=71,motion='reduce',locale='en'}={}){
  const context=await browser.newContext({viewport,isMobile:viewport.width<768,hasTouch:viewport.width<768,reducedMotion:motion});
  const page=await context.newPage();page.setDefaultTimeout(15000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const adapter=legacy?legacyGameModule:gameModule;
  let state=adapter.create(seed,mode,day),revision=0,failNext=false,hold;
  const moves=[];
  await page.route('**/*',async route=>{
    if(route.request().method()!=='POST')return route.continue();
    let args;
    try{args=JSON.parse(route.request().postData());}catch{return respond(route,{success:true});}
    const input=args[0];
    if(!['place','undo','seen'].includes(input?.action?.t))return respond(route,{success:true});
    moves.push(input.action);
    if(hold){const waiting=hold;hold=undefined;await waiting;}
    if(failNext){failNext=false;return respond(route,{success:false,view:blindView(state,locale),sessionToken:'local-fixture',revision,error:'Local retry fixture. Your board is still here.'});}
    state=adapter.reduce(state,input.action);revision++;
    const payload=adapter.done(state)?adapter.payload(state,{mode,dateKey:day,startedAt:new Date().toISOString()}):null;
    const run=payload?{id:900123,displayName:'guest-a12bc345',gameSlug:'blind-pick',mode,dailyDate:mode==='daily'?day:null,scoreRaw:payload.scoreRaw,scoreMax:payload.scoreMax,scoreSortValue:-payload.scoreRaw,scoreNormalized:1-payload.scoreRaw/payload.scoreMax,scoreDisplay:payload.scoreDisplay,rankDaily:mode==='daily'?1:null,percentileDaily:mode==='daily'?100:null,totalPlayersDaily:mode==='daily'?1:null,createdAt:new Date().toISOString(),resultJson:payload.resultJson}:undefined;
    return respond(route,{success:true,view:blindView(state,locale),sessionToken:'local-fixture',revision,run,publishedName:run?.displayName});
  });
  // The page opens on the server's own board; the first acknowledged move replaces it with the fixture's.
  await page.goto(`${base}${locale==='de'?'/de':''}/games/blind-pick${mode==='practice'?'/play?mode=practice':''}`,{waitUntil:'networkidle'});
  await page.waitForFunction(()=>{const b=document.querySelector('.bp-tile');return b&&Object.keys(b).some(k=>k.startsWith('__reactProps'));});
  return {page,moves,get state(){return state;},fail(){failNext=true;},hold(){let release;hold=new Promise(resolve=>{release=resolve;});return release;},async close(){check(errors.length===0,`No browser errors: ${errors.join('; ')}`);await context.close();}};
}

const tiles=page=>page.locator('.play-stage .bp-tiles > li');
const dockButton=page=>page.locator('.play-dock .btn-primary');
const settled=page=>page.waitForFunction(()=>!document.querySelector('.play[data-telling="run"]')&&!document.querySelector('.play-dock [aria-busy="true"]')&&!document.querySelector('.bp-tiles [aria-busy="true"]'));
async function place(page,index=0){
  const before=await page.locator('.play-stage .bp-tiles > li[data-state="placed"]').count();
  await page.locator('.play-stage .bp-tiles > li[data-state="open"] button').nth(index).click();
  await dockButton(page).click();
  await page.waitForFunction(count=>document.querySelectorAll('.play-stage .bp-tiles > li[data-state="placed"]').length===count,before+1);
  await page.waitForTimeout(60);await settled(page);
}

async function assets(page,selector='.play-stage .bp-tiles > li'){
  const images=await page.locator(`${selector} .bp-category-art img.clay-still`).evaluateAll(async els=>{
    await Promise.all(els.map(img=>img.decode().catch(()=>{})));
    return els.map(img=>({stat:img.closest('[data-stat]')?.dataset.stat,src:new URL(img.currentSrc).pathname,loaded:img.complete&&img.naturalWidth>0}));
  });
  check(images.length>0&&images.every(img=>img.loaded&&/^\/clay\/stat-[a-z0-9-]+\/rest(?:\.(?:128|256))?\.webp$/.test(img.src)),'Every ranking loads real Clay artwork');
  check(images.every(img=>!img.stat||img.src.includes(`/stat-${img.stat}/`)),'Clay artwork matches the ranking');
  images.forEach(img=>artworkSeen.add(img.src.split('/')[2].slice(5)));
}

async function geometry(page){
  return tiles(page).evaluateAll(els=>els.map(el=>{const r=el.getBoundingClientRect();return {slot:el.dataset.slot,x:r.x+scrollX,y:r.y+scrollY,w:r.width,h:r.height};}));
}
function sameGeometry(before,after,label){
  const changed=before.flatMap((a,i)=>!after[i]||a.slot!==after[i].slot||['x','y','w','h'].some(key=>Math.abs(a[key]-after[i][key])>=0.6)?[{before:a,after:after[i]}]:[]);
  check(before.length===after.length&&changed.length===0,`${label}: ${JSON.stringify(changed)}`);
}
async function noOverflow(page,label){
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label);
  // A name that is cut would end in an ellipsis: ranking names and units are one line, a placed country may take two, and three small ones in the narrow tiles of a computer.
  // One name in the world is longer than two lines of a phone's tile; it breaks off after "Saint Vincent and", and the tile's label says it in full.
  check(await page.evaluate(()=>[...document.querySelectorAll('.play-stage .bp-tile-name b,.play-stage .bp-tile-name small,.bp-ov-name')].filter(el=>el.getBoundingClientRect().width>0).every(el=>el.scrollWidth<=el.clientWidth+1)),`${label}: ranking names, their second line and the countries of the review are complete`);
  const tooLong=await page.evaluate(()=>[...document.querySelectorAll('.play-stage .bp-tile-who > span:last-child')].filter(el=>el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1&&!(innerWidth<768&&el.textContent==='Saint Vincent and the Grenadines')||el.getBoundingClientRect().height>(innerWidth<1024?2:3)*parseFloat(getComputedStyle(el).lineHeight)+1)
    .map(el=>`${el.textContent} (${el.scrollWidth}x${el.scrollHeight} in ${el.clientWidth}x${el.clientHeight}, line ${getComputedStyle(el).lineHeight})`));
  check(tooLong.length===0,`${label}: a placed country stands in its tile in full: ${tooLong.join('; ')}`);
  check(await page.evaluate(()=>[...document.querySelectorAll('.play-stage .bp-tiles > li')].every(el=>{
    const head=el.querySelector('.bp-tile-head').getBoundingClientRect(),foot=el.querySelector('.bp-tile-foot').getBoundingClientRect(),card=el.getBoundingClientRect();
    return head.bottom<=foot.top+1&&foot.bottom<=card.bottom+1&&[...el.querySelectorAll('.bp-tile-who,.bp-tile-rank')].every(child=>{const r=child.getBoundingClientRect();return r.top>=foot.top-1&&r.bottom<=foot.bottom+1&&r.left>=card.left&&r.right<=card.right+1;});
  })),`${label}: the name of a ranking and its country and rank fit their tile without overlap`);
  check(await page.evaluate(()=>{const name=document.querySelector('.bp-hero h2'),hero=document.querySelector('.bp-hero');if(!name)return true;const r=name.getBoundingClientRect(),h=hero.getBoundingClientRect();return name.scrollWidth<=name.clientWidth+1&&r.top>=h.top-1&&r.bottom<=h.bottom+1&&getComputedStyle(name).textOverflow!=='ellipsis';}),`${label}: the whole name of the current country fits its place`);
}
async function boardInViewport(page,size,label){
  const viewport=page.viewportSize();
  if(viewport.width<360||viewport.width>=768)return;
  const result=await page.evaluate(()=>{
    const dock=document.querySelector('.play-dock').getBoundingClientRect();
    const inside=el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=dock.top+1;};
    const slots=[...document.querySelectorAll('.play-stage .bp-tiles > li')],controls=[...document.querySelectorAll('.bp-hero,.bp-undo,.bp-sum')];
    return {scrollY,dockInside:dock.bottom<=innerHeight+1,slots:slots.map(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {slot:el.dataset.slot,inside:inside(el),uncovered:hit===el||el.contains(hit),bottom:r.bottom,height:r.height};}),controls:controls.map(el=>({class:el.className,inside:inside(el)}))};
  });
  check(Math.abs(result.scrollY)<1,`${label}: choosing a ranking never scrolls the board`);
  check(result.slots.length===size&&result.slots.every(slot=>slot.inside&&slot.uncovered),`${label}: all ${size} complete rankings are visible and unobscured at ${viewport.width}x${viewport.height}: ${JSON.stringify(result.slots)}`);
  check(result.controls.length===(size===8?3:2)&&result.controls.every(control=>control.inside)&&result.dockInside,`${label}: country, sum, Undo and the dock stay inside the viewport: ${JSON.stringify(result.controls)}`);
  viewportChecks.push({viewport,state:label,size,...result});
}
async function reducedMotion(page){
  check(await page.evaluate(()=>document.querySelectorAll('.bp').length>0&&[...document.querySelector('.bp').getAnimations({subtree:true})].every(a=>Number(a.effect?.getTiming().duration)<=1)),'Reduced motion has no moving board artwork or text');
}
async function scoring(page,size,stats){
  check(await page.locator('.play-stage details, .play-stage .bp-scoring').count()===0,'The board carries no rule card and no disclosure: scoring lives in the help sheet');
  await page.locator('.game-help-trigger').click();
  const panel=page.locator('.game-help-panel');await panel.locator('.bp-help').waitFor();
  const text=await panel.innerText();
  check(text.includes('Rank 1 is the highest value')&&text.includes('have a number there')&&text.includes('same countries, each once, for the lowest sum'),'The help sheet explains direction, data coverage and the shared-country optimum');
  check(text.includes('0 is perfect')&&text.includes('A weak rank can still be right')&&text.includes('take back one pick'),'The help sheet says what the result is, that a weak rank is no mistake, and names the one undo');
  check(await panel.locator('.bp-help dd').count()===size&&stats.every(stat=>text.includes(STAT_DEFINITIONS[stat])),'The help sheet defines every ranking of this board precisely');
  check(await panel.evaluate(node=>{const r=node.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1&&(node.scrollHeight<=node.clientHeight+1||['auto','scroll'].includes(getComputedStyle(node).overflowY));}),'The help sheet stays inside the screen and scrolls when it is long');
  await panel.locator('.game-help-close').click();
  check(await page.locator('.game-help-panel').evaluate(node=>getComputedStyle(node).display==='none'),'The help sheet closes');
}
async function semantics(page,size){
  const categories=await tiles(page).evaluateAll(els=>els.map(el=>({stat:el.dataset.stat,state:el.dataset.state,label:el.querySelector('.bp-tile').getAttribute('aria-label'),second:el.querySelector('.bp-tile-name small')?.textContent})));
  check(categories.length===size&&categories.filter(c=>c.state!=='placed'&&c.state!=='chosen').every(c=>c.label?.includes(STAT_DEFINITIONS[c.stat])),'Free rankings expose their precise definition to a screen reader');
  check(categories.filter(c=>c.state==='placed').every(c=>/rank \d+ of \d+/.test(c.label)),'Filled rankings say country, rank and field to a screen reader');
  check(categories.every(c=>c.second?.length>0&&c.second.length<=20),'The board uses short units');
}

async function rankPresentation(page,state){
  const ranks=await page.locator('.play-stage .bp-tiles > li[data-state="placed"]').evaluateAll(els=>els.map(el=>{
    const number=el.querySelector('.bp-tile-rank b'),quality=el.querySelector('.bp-tile-name small'),r=number.getBoundingClientRect(),card=el.getBoundingClientRect();
    return {slot:Number(el.dataset.slot),rank:number.textContent,quality:quality.textContent,label:el.querySelector('.bp-tile').getAttribute('aria-label'),font:parseFloat(getComputedStyle(number).fontSize),family:getComputedStyle(number).fontFamily,labelFont:parseFloat(getComputedStyle(el.querySelector('.bp-tile-name b')).fontSize),inside:r.left>=card.left&&r.right<=card.right-1};
  }));
  for(const item of ranks){
    const owner=state.g.placements.indexOf(item.slot),rank=state.g.config.costMatrix[owner][item.slot],of=state.g.config.of[item.slot];
    check(item.rank===String(rank)&&item.quality===worldRankQuality(rank,of)&&item.label.includes(`rank ${rank} of ${of}`),'Rank, its quality word and its field come from the exact confirmed country and ranking');
    check(item.font>=22&&item.font>=item.labelFont*1.5&&item.inside&&!/system-ui/.test(item.family.split(',')[0]),`The rank is the figure of its tile, in the display face, and fits: ${JSON.stringify(item)}`);
  }
  const sum=state.g.placements.reduce((all,slot,index)=>all+state.g.config.costMatrix[index][slot],0);
  check(await page.locator('.play-score b').innerText()===String(sum)&&(await page.locator('.bp-sum b').innerText())===`Ranks so far ${sum}`,'Bar and board show the sum of exactly the ranks that are on the board');
}

async function undoControl(page){
  const undo=await page.locator('.bp-undo').evaluate(el=>{
    const button=el.getBoundingClientRect(),grid=document.querySelector('.play-stage .bp-tiles').getBoundingClientRect(),dock=document.querySelector('.play-dock').getBoundingClientRect();
    return {height:button.height,width:button.width,top:button.top,bottom:button.bottom,grid:grid.bottom,dock:dock.top,screen:innerWidth};
  });
  // On a wide screen the dock is not sticky and the page may scroll; on a phone Undo has to stand above the dock.
  check(undo.height>=44&&undo.width>=44&&undo.top>=undo.grid-1&&(undo.screen>=768||undo.bottom<=undo.dock+1),`Undo keeps a 44 px target under the board and above the dock: ${JSON.stringify(undo)}`);
  check(await page.locator('.play-table .btn-primary').count()<=1,'A view never has more than one ink button');
  check(await page.locator('.bp-undo').evaluate(button=>getComputedStyle(button).backgroundColor==='rgba(0, 0, 0, 0)'),'Undo is text, never a second filled button');
}

async function scenario(viewport,{legacy=false,finalUndo=false,mode='practice'}={}){
  const {width,height}=viewport,key=`${width}x${height}`;
  const size=legacy?6:8,main=!legacy&&!finalUndo;
  const f=await fixture(viewport,{legacy,mode,seed:width<768?(main&&mode==='practice'?longSeed:16):71}),{page,moves}=f;
  check(await tiles(page).count()===8,'A new board has eight rankings');
  check(await page.locator('.round-marks i').count()===8&&await page.locator('.round-marks').getAttribute('aria-label')==='Country 1 of 8','The bar counts the countries');
  check(await page.locator('.bp-hero .bp-ask').innerText().then(text=>/^Where does .+ rank best\?$/.test(text)),'The country is asked as a question');
  check((await page.locator('.bp-sum').innerText()).includes('Lower is better'),'The board says which direction is better before the first pick');
  await undoControl(page);
  check(await page.locator('.bp-undo').isDisabled()&&(await page.locator('.bp-undo').innerText()).startsWith('Undo last pick'),'Undo is on the board from the start and needs a saved pick');
  check(await page.locator('.play-stage .bp-tiles > li[data-state="open"] button[aria-pressed="false"]').count()===8,'Every ranking can be chosen');
  check(await page.evaluate(()=>getComputedStyle(document.querySelector('.play-stage .bp-tiles')).gridTemplateColumns.split(' ').length)===(width<768?2:4),'A phone keeps two columns and a desktop four');
  check(await dockButton(page).count()===0&&await page.locator('.play-dock .play-hint').innerText()==='Choose a ranking','Before a choice the dock says what to do and offers no button');
  const stats=f.state.g.config.categories.map(c=>c.slug);
  await assets(page);await semantics(page,8);await scoring(page,8,await tiles(page).evaluateAll(els=>els.map(el=>el.dataset.stat)));await noOverflow(page,'Initial board has no horizontal overflow');
  await page.evaluate(()=>scrollTo(0,0));await boardInViewport(page,8,'empty');
  if(main)await page.screenshot({path:`${out}/empty-${key}.png`,fullPage:true});
  const empty=await geometry(page);
  // A tap chooses, and can be changed; only the button locks.
  await page.locator('.play-stage .bp-tiles > li[data-state="open"] button').nth(2).click();
  check(moves.length===0&&await page.locator('.play-stage .bp-tiles > li[data-state="chosen"]').count()===1,'A tap chooses a ranking and commits nothing');
  check((await dockButton(page).innerText()).startsWith('Put it on '),'The one button says which ranking it locks');
  await page.locator('.play-stage .bp-tiles > li[data-state="open"] button').first().click();
  check(moves.length===0&&await page.locator('.play-stage .bp-tiles > li[data-state="chosen"]').getAttribute('data-slot')==='0','The choice can change until the button is pressed');
  sameGeometry(empty,await geometry(page),'Empty and chosen tiles keep identical bounds');
  const originalCountry=await page.locator('.bp-hero h2').textContent();
  const release=f.hold();await dockButton(page).click();await page.locator('.play-stage .bp-tiles > li[aria-busy="true"]').waitFor();
  const waiting=page.locator('.play-stage .bp-tiles > li[aria-busy="true"]');
  check((await waiting.textContent()).includes(originalCountry),'A held placement shows the chosen country on its ranking');
  check(await waiting.locator('.bp-tile-rank').count()===0&&!/\d/.test(await waiting.locator('.bp-tile-foot').textContent()),'A held placement invents no rank');
  check(await page.locator('.bp-hero h2').textContent()===originalCountry,'The next country stays hidden until confirmation');
  check(await page.locator('.play-stage .bp-tiles button:disabled').count()===8,'No ranking can race the held request');
  check(await page.locator('.bp-undo').isDisabled()&&await dockButton(page).isDisabled(),'Neither Undo nor the button can race a held placement');
  sameGeometry(empty,await geometry(page),'Empty and pending tiles keep identical bounds');await reducedMotion(page);
  await boardInViewport(page,8,'placement pending');
  if(main)await page.screenshot({path:`${out}/pending-${key}.png`,fullPage:true});
  release();await page.waitForFunction(n=>document.querySelector('.round-marks')?.getAttribute('aria-label')===`Country 2 of ${n}`,size);
  await page.waitForTimeout(60);await settled(page);
  check(await tiles(page).count()===size,'The confirmed board respects the current or the legacy size');
  check(await page.locator('.play-stage .bp-tiles > li[data-state="placed"] .bp-tile-rank b').count()===1,'The rank appears with the confirmation');
  check(await page.locator('.play-stage .bp-tiles > li[data-state="chosen"]').count()===0&&await dockButton(page).count()===0,'A new country starts with nothing chosen');
  await rankPresentation(page,f.state);
  if(!legacy)await undoControl(page);
  await boardInViewport(page,size,'placement confirmed');
  if(!legacy)sameGeometry(empty,await geometry(page),'Pending and confirmed tiles keep identical bounds');
  await assets(page);await semantics(page,size);await reducedMotion(page);
  if(main)await page.screenshot({path:`${out}/board-${key}.png`,fullPage:true});
  if(main){
    const current=await page.locator('.bp-hero h2').textContent(),before=await geometry(page);
    if(width<768)check(current===LONG_COUNTRY,'The phone fixture exercises a full long country name');
    await noOverflow(page,'A long country fits the hero');
    f.fail();const retryRelease=f.hold();await page.locator('.play-stage .bp-tiles > li[data-state="open"] button').first().click();await dockButton(page).click();await page.locator('.play-stage .bp-tiles > li[aria-busy="true"]').waitFor();
    sameGeometry(before,await geometry(page),'A long country on a pending tile preserves every tile bound');await noOverflow(page,'A long country fits the pending board');
    await boardInViewport(page,size,'long-country pending');
    if(width<768)await page.screenshot({path:`${out}/long-country-pending-${key}.png`,fullPage:true});
    retryRelease();await page.getByRole('alert').waitFor();
    check(await page.locator('.bp-hero h2').textContent()===current,'A failed placement keeps the current country');
    check(await page.locator('.play-stage .bp-tiles > li[data-state="placed"]').count()===1,'A failed placement keeps the saved board');
    check(await page.locator('.play-stage .bp-tiles > li[data-landed]:not([data-state="placed"])').count()===0&&await page.locator('.play[data-telling="run"]').count()===0,'A failed placement tells no rank');
    sameGeometry(before,await geometry(page),'Error recovery preserves tile bounds');
    const failed=moves.at(-1);await page.getByRole('button',{name:'Try again',exact:true}).click();
    await page.waitForFunction(()=>document.querySelectorAll('.play-stage .bp-tiles > li[data-state="placed"]').length===2);
    await page.waitForTimeout(60);await settled(page);
    check(JSON.stringify(moves.at(-1))===JSON.stringify(failed),'Retry sends the same intended placement');
    sameGeometry(before,await geometry(page),'A saved long country preserves tile bounds');await noOverflow(page,'A saved long country fits its tile');
    await boardInViewport(page,size,'long-country confirmed');
    check((await page.locator('.play-stage .bp-tiles > li[data-state="placed"]').last().locator('.bp-tile').getAttribute('aria-label')).includes(LONG_COUNTRY)||width>=768,'The whole long name reaches a screen reader');
    const undoRelease=f.hold();await page.locator('.bp-undo').click();await page.waitForFunction(()=>document.querySelector('.bp-undo').disabled);
    check(await page.locator('.play-stage .bp-tiles > li[data-state="placed"]').count()===2,'A held undo keeps both saved placements until confirmation');
    sameGeometry(before,await geometry(page),'A held undo preserves tile bounds');await reducedMotion(page);
    await boardInViewport(page,size,'undo pending');
    undoRelease();await page.waitForFunction(()=>document.querySelectorAll('.play-stage .bp-tiles > li[data-state="placed"]').length===1);
    await settled(page);
    check((await page.locator('.bp-undo').innerText()).includes('Undo used'),'The undo is visibly spent');
    check(await page.locator('.bp-undo').isDisabled(),'A second undo is not offered');
    check(await page.locator('.bp-hero h2').textContent()===current,'Undo returns the same country for another choice');
    check(await page.locator('.play-stage .bp-tiles > li[data-landed]').count()===0&&await page.locator('.play[data-telling="run"]').count()===0,'Undo never tells the rank of a tile that stayed again');
    check((await page.locator('.bp .sr-only[role="status"]').textContent())===`Taken back: ${current}. Choose a ranking again.`,'The undo is announced with the country that came back');
    await rankPresentation(page,f.state);
    sameGeometry(before,await geometry(page),'A confirmed undo preserves tile bounds');
    await boardInViewport(page,size,'undo confirmed');
    await page.screenshot({path:`${out}/undo-${key}.png`,fullPage:true});
  }
  if(legacy)check(await page.locator('.bp-undo').count()===0,'A legacy six-country board has no undo');
  while(f.state.g.placements.length<size)await place(page);
  check(await page.getByRole('button',{name:'See the result',exact:true}).isVisible(),'A full board waits for an explicit step to the result');
  if(!legacy)await boardInViewport(page,size,'all placed');
  await rankPresentation(page,f.state);
  check(await page.locator('.result-hero').count()===0&&!moves.some(a=>a.t==='seen'),'The last placement does not open the result by itself');
  if(finalUndo){
    await page.locator('.bp-undo').click();await page.waitForFunction(()=>document.querySelectorAll('.play-stage .bp-tiles > li[data-state="placed"]').length===7);
    check(await page.locator('.round-marks').getAttribute('aria-label')==='Country 8 of 8','An undo of the last choice returns the eighth country');
    check(await page.locator('.bp-undo').isDisabled(),'An undo of the last choice spends the allowance');
    await place(page);await page.getByRole('button',{name:'See the result',exact:true}).waitFor();
  }
  await page.waitForTimeout(450);
  await page.getByRole('button',{name:'See the result',exact:true}).click();await page.locator('.result-hero').waitFor();
  const r=computeResult(f.state.g);
  check(moves.filter(a=>a.t==='seen').length===1,'The result is asked for exactly once');
  check((await page.locator('.result-line').innerText())===(r.over===0?`Your ranks add up to ${r.playerScore}. Nobody can do better with these countries.`:`Your ranks add up to ${r.playerScore}, the best possible was ${r.optimalScore}.`),'The result says both sums in one sentence');
  if(r.over>0)check(await page.locator('.result-score').evaluate(node=>{const b=node.querySelector('b');return `${(b.querySelector('.cu-size')??b).textContent.trim()} ${node.querySelector('small').textContent}`;})===`+${r.over} over perfect`,'The figure is the distance to the best board');
  check(await page.locator('.bp-tiles:visible').count()===1&&await page.locator('.bp-tiles:visible > li[data-state="placed"]').count()===size,'The picture of the result is the board as it was left');
  check(await page.locator('.bp-ov-rows > li').count()===size,'The review has one row for every ranking');
  check(await page.locator('.bp-ov-name').count()+await page.locator('.bp-ov-same').count()===size*2,'The review names the chosen country and the best one for every ranking');
  check(await page.locator('.bp-swaps li').count()===r.swaps.length,'The review lists exactly the swaps that would have helped');
  check(await page.locator('.site-feedback-line').first().isVisible(),'The result keeps the compact feedback line');
  await assets(page,'.bp-ov-rows > li');await noOverflow(page,'The result has no horizontal overflow');
  await page.screenshot({path:`${out}/${legacy?'legacy-6':finalUndo?'final-undo':mode}-${key}.png`,fullPage:true});
  void stats;
  await f.close();
}

// Freeze the real CSS animations of a reveal, then compare tile and text geometry at start, contact and rest.
async function motionScenario(){
  const f=await fixture({width:390,height:664},{seed:72,motion:'no-preference'}),{page}=f;
  await page.locator('.play-stage .bp-tiles > li[data-state="open"] button').first().click();
  const before=await geometry(page);
  await dockButton(page).click();
  await page.waitForFunction(()=>{
    const animations=document.querySelector('.bp')?.getAnimations({subtree:true})??[];
    if(!['rv-truth','bp-stamp'].every(name=>animations.some(a=>a.animationName===name)))return false;
    window.blindPickAnimations=animations.filter(a=>['rv-truth','bp-stamp','rv-gap'].includes(a.animationName));
    for(const animation of window.blindPickAnimations){animation.pause();animation.currentTime=0;}
    return true;
  });
  const targets=await page.evaluate(()=>window.blindPickAnimations.map(a=>({name:a.animationName,part:a.effect.target.matches('.flag')?'flag':a.effect.target.matches('.bp-tile-rank b')?'rank':'other'})));
  check(targets.length>=2&&targets.every(a=>a.part!=='other'),`Only the flag and the rank of the new tile move: ${JSON.stringify(targets)}`);
  const frame=time=>page.evaluate(async time=>{
    for(const animation of window.blindPickAnimations)animation.currentTime=time;
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const rects=selector=>[...document.querySelectorAll(selector)].map(el=>{const r=el.getBoundingClientRect();return [r.x+scrollX,r.y+scrollY,r.width,r.height];});
    return {cards:rects('.play-stage .bp-tiles > li'),text:rects('.bp-hero h2,.bp-tile-name b,.bp-tile-name small,.bp-tile-who > span:last-child,.bp-undo,.bp-sum'),art:window.blindPickAnimations.map(a=>getComputedStyle(a.effect.target).transform+getComputedStyle(a.effect.target).opacity)};
  },time);
  const start=await frame(0),contact=await frame(500),rest=await frame(1100);
  const stationary=(a,b,label)=>check(['cards','text'].every(key=>a[key].length===b[key].length&&a[key].every((rect,i)=>rect.every((value,j)=>Math.abs(value-b[key][i][j])<0.6))),label);
  stationary(start,contact,'While the flag lands every tile and every line of text stays where it is');
  stationary(start,rest,'While the rank stamps every tile and every line of text stays where it is');
  check(JSON.stringify(start.art)!==JSON.stringify(rest.art),'Flag and rank visibly change across the frames of the reveal');
  await page.screenshot({path:`${out}/motion-place-contact-390.png`,fullPage:true});
  await page.evaluate(()=>{for(const a of window.blindPickAnimations??[])a.finish();});
  await page.waitForFunction(()=>!document.querySelector('.play[data-telling="run"]'));
  sameGeometry(before,await geometry(page),'A told placement leaves every tile where it was');
  check(await page.locator('.play-stage .bp-tiles > li[data-state="placed"] .bp-tile-name small').evaluate(node=>getComputedStyle(node).visibility==='visible'),'The quality word stands once the rank is told');
  await noOverflow(page,'The normal-motion board has no overflow');await f.close();
}

// German: every word of the board, the help sheet and the result.
async function germanScenario(){
  const f=await fixture({width:390,height:664},{seed:71,locale:'de'}),{page}=f;
  check((await page.locator('.bp-undo').innerText()).startsWith('Zug zurücknehmen')&&await page.locator('.play-dock .play-hint').innerText()==='Wähl eine Rangliste','The German board speaks German before the first move');
  await place(page);
  const state=f.state,cfg=state.g.config,slot=state.g.placements[0];
  check(JSON.stringify(await tiles(page).evaluateAll(els=>els.map(el=>el.querySelector('.bp-tile-name b').textContent)))===JSON.stringify(cfg.categories.map(c=>statLabel(c.slug,'de'))),'Every ranking carries its German name');
  check((await page.locator('.play-stage .bp-tiles > li[data-state="placed"] .bp-tile').getAttribute('aria-label')).includes(`${statWording(cfg.categories[slot].slug,'de')}:`)&&(await page.locator('.play-stage .bp-tiles > li[data-state="placed"] .bp-tile-name small').innerText())===worldRankQuality(cfg.costMatrix[0][slot],cfg.of[slot],'de'),'A filled ranking says its rank in German');
  check(/^Wo steht .+ am besten\?$/.test(await page.locator('.bp-ask').innerText())&&(await page.locator('.bp-sum b').innerText()).startsWith('Plätze bisher '),'Question and running sum are German');
  await page.locator('.game-help-trigger').click();
  const help=await page.locator('.game-help-panel').innerText();
  check(cfg.categories.every(c=>help.includes(statDefinition(c.slug,'de')))&&help.includes('0 ist perfekt'),'The German help sheet defines every ranking and the scoring');
  await page.locator('.game-help-close').click();
  await page.locator('.play-stage .bp-tiles > li[data-state="open"] button').first().click();
  check(/^Auf .+ setzen$/.test(await dockButton(page).innerText()),'The German button locks in German');
  await dockButton(page).click();await page.waitForFunction(()=>document.querySelectorAll('.play-stage .bp-tiles > li[data-state="placed"]').length===2);await page.waitForTimeout(60);await settled(page);
  while(f.state.g.placements.length<8)await place(page);
  await page.waitForTimeout(450);
  await page.getByRole('button',{name:'Ergebnis ansehen',exact:true}).click();await page.locator('.result-hero').waitFor();
  const text=await page.locator('.play').innerText();
  check(!/\b(?:rank|ranks|Rank|Best|You|Swap|Population|Farmland|Lower is better|over the best board|Great|Strong|Weak)\b/.test(text),'A German result carries no English word of the game');
  check(/Deine Plätze ergeben \d+/.test(text)&&await page.locator('.bp-ov-rows > li').count()===8,'The German result says the sums and reviews every ranking');
  await noOverflow(page,'The German result has no horizontal overflow');
  await page.screenshot({path:`${out}/german-390x664.png`,fullPage:true});
  await f.close();
}
try{
  for(const viewport of [{width:360,height:640},{width:375,height:667},{width:390,height:664},{width:390,height:844},{width:1440,height:900}])await scenario(viewport);
  await scenario({width:390,height:664},{finalUndo:true,mode:'daily'});
  await scenario({width:390,height:844},{legacy:true});
  await motionScenario();
  await germanScenario();
  // Boards dated from the rotation on draw from twelve statistics, so the fixtures prove coverage, not one fixed set.
  check(artworkSeen.size>=8&&[...artworkSeen].every(stat=>Object.hasOwn(STAT_DEFINITIONS,stat)),'Deterministic fixtures load Clay artwork for every dealt statistic');
  writeFileSync(`${out}/report.json`,JSON.stringify({checkedAt:new Date().toISOString(),checks,noDatabaseWrites:true,viewportChecks},null,2)+'\n');
  console.log(`Blind Pick UI: ${checks} checks passed; all POSTs intercepted, no writes. Screenshots: ${out}`);
}finally{await browser.close();}
