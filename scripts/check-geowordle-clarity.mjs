// Local synthetic acknowledgements cover neighbour feedback and completion without writing runs.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const require=createRequire(import.meta.url);
const {gameModule}=require('../src/games/geo-wordle/module.ts');
const {geoWordleView}=require('../src/lib/game-logic/geo-wordle/engine.ts');
const installed=process.env.PLAYWRIGHT_MODULE;
if(!installed)throw new Error('Set PLAYWRIGHT_MODULE to an installed playwright-core/index.mjs.');
const {chromium}=await import(pathToFileURL(installed).href);
const base=process.env.COUNTRIVO_QA_BASE??'http://localhost:3290';
if(!['localhost','127.0.0.1'].includes(new URL(base).hostname))throw new Error('Local QA only.');
const out='.check-render/geowordle-clarity';mkdirSync(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
let checks=0;const check=(ok,label)=>{assert(ok,label);checks++;};
try{
 for(const width of [390,1440]){
  const context=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce'}),page=await context.newPage();
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  let state={answerIso3:'PRK',guesses:[],clueAt:null,phase:'playing'},posts=0;
  const sequence=['FRA','JPN','RUS','PRK'];
  await page.route('**/*',async route=>{
   if(route.request().method()!=='POST')return route.continue();
   if(!route.request().headers()['next-action'])return route.fulfill({status:204});
   const index=posts++;
   state=index<sequence.length?gameModule.reduce(state,{t:'guess',iso3:sequence[index]}):{answerIso3:'PRK',guesses:[],clueAt:null,phase:'playing'};
   await new Promise(resolve=>setTimeout(resolve,250));
   return route.fulfill({status:200,contentType:'text/x-component',body:`0:{"a":"$@1","f":""}\n1:${JSON.stringify({success:true,view:geoWordleView(state),revision:posts,sessionToken:`clarity-${posts}`})}\n`});
  });
  await page.goto(`${base}/games/geo-wordle/play?mode=practice`,{waitUntil:'networkidle'});
  await page.waitForFunction(()=>{const input=document.getElementById('geo-guess');return input&&Object.keys(input).some(key=>key.startsWith('__reactProps'));});
  // The table redesign (23 December 2026): the map is the stage, the rows stand under it in the order they were made, the field is in the dock.
  check(await page.locator('.gw-tip').textContent()==='Choose a country, or type its name','The first move names both ways in: the map and the field');
  check(await page.locator('.gw-row[data-state="next"]').textContent()==='1Find the hidden country in six guesses. Each guess shows how far and which way.','The first row says the aim and what a guess will show');
  // The aim stands on the room of the first two rows, whole, and the six rows are as tall with it as without it.
  const aim=await page.evaluate(()=>{const row=document.querySelector('.gw-row[data-aim]'),text=row.querySelector('.gw-wait').getBoundingClientRect(),box=row.getBoundingClientRect(),list=document.querySelector('.gw-rows');const rowH=parseFloat(getComputedStyle(list).getPropertyValue('--gw-row'));return{inside:text.top>=box.top-0.5&&text.bottom<=box.bottom+0.5,two:Math.abs(box.height-2*rowH)<1,rows:list.querySelectorAll('.gw-row').length,shown:[...list.querySelectorAll('.gw-row')].filter(node=>node.getClientRects().length).length};});
  check(aim.inside&&aim.two&&aim.rows===6&&aim.shown===5,`The aim fits the room of two rows (${JSON.stringify(aim)})`);
  check(await page.locator('.gw-answer-land, .gw-answer-label').count()===0&&!(await page.locator('.play').innerText()).includes('North Korea'),'No result or answer before completion');
  check((await page.locator('.gw-cols').first().locator('span').allTextContents()).join('|')==='Guess|Distance|Direction','The rows have their column words');
  check(await page.locator('.gw-entry .btn').count()===0,'No button stands in the dock before a country is chosen');
  await page.screenshot({path:`${out}/start-${width}.png`});
  for(const [index,name] of ['France','Japan','Russia'].entries()){
   const field=page.getByRole('combobox',{name:'Country',exact:true}),button=page.getByRole('button',{name:`Guess ${name}`,exact:true});
   await field.fill(index===2?'russ':name);
   if(index===0)await page.getByRole('option',{name:'France',exact:true}).click();
   else if(index===1){check(await button.isVisible(),'A name written out in full offers its guess by name');await button.click();}
   else{
    await field.press('Enter');
    check(await field.inputValue()==='Russia'&&await button.isVisible()&&posts===2,'Enter on the beginning of a name takes the first country of the list into the field and guesses nothing yet');
    await field.press('Enter');
   }
   const waiting=page.locator('.gw-row[data-state="waiting"]');
   await waiting.waitFor();
   check((await waiting.textContent())===`${index+1}${name}`,'The row a guess will fill shows the country while the server answers');
   check(await page.getByRole('combobox',{name:'Country',exact:true}).getAttribute('readonly')!==null,'Pending input stays focused and cannot submit another guess');
   if(index===0){check(posts===1,'Selecting a suggestion sends exactly one guess immediately');await page.screenshot({path:`${out}/pending-${width}.png`});}
   check(await waiting.locator('.gw-km, .gw-band, .gw-dir').count()===0,'Pending answers do not invent distance feedback');
   await page.waitForFunction(count=>document.querySelectorAll('.gw-row[data-state="told"]').length===count,index+1);
   await waiting.waitFor({state:'detached'});
   if(index===1){await page.locator('.gw[data-zoomed]').waitFor();check(await page.getByRole('button',{name:'Whole world',exact:true}).isEnabled(),'After a close guess the map frames where the country can still be, and one button brings the world back');}
  }
  check(await page.locator('.gw-map').evaluate(node=>!!(node.compareDocumentPosition(document.querySelector('.gw-rows'))&Node.DOCUMENT_POSITION_FOLLOWING)&&!!(document.querySelector('.gw-rows').compareDocumentPosition(document.getElementById('geo-guess'))&Node.DOCUMENT_POSITION_FOLLOWING)),'The map stands first, the rows under it, the field last');
  check((await page.locator('.gw-row[data-state="told"]').first().locator('.gw-name').textContent())==='France'&&(await page.locator('.gw-row[data-state="told"]').last().locator('.gw-name').textContent())==='Russia','The rows keep the order of the guesses, the next row stands under the newest');
  const neighbour=page.locator('.gw-row[data-state="told"]').last();
  check(await neighbour.locator('.gw-band').textContent()==='neighbour','Shared border gets an unambiguous verdict in words');
  check(await neighbour.locator('.gw-km').textContent()==='0 km','A neighbour is 0 km away');
  check((await neighbour.locator('.sr-only').textContent()).startsWith('Russia: a neighbour of the hidden country'),'A screen reader hears a neighbour, not a distance');
  const fills=await page.locator('.gw-map .gw-land').evaluateAll(paths=>paths.map(path=>getComputedStyle(path).fill));
  check(new Set(fills).size>=2,'Confirmed cold and close guesses have distinct map colours');
  check(await page.locator('.gw-band').filter({hasText:/^cold$/}).count()===1,'Heat feedback also has text');
  check(await page.getByRole('button',{name:'Zoom in',exact:true}).evaluate(node=>node.getBoundingClientRect().width>=44&&node.getBoundingClientRect().height>=44),'The map has 44 px buttons to zoom and to go back to the world');
  await page.getByRole('button',{name:'Outline',exact:true}).click();
  check(await page.locator('.gw-ask').textContent()==='Costs 1 guess.Show itNot now','The outline names its price before it is taken');
  await page.getByRole('button',{name:'Not now',exact:true}).click();
  check(posts===3,'Cancelling outline consumes no server move');
  await page.screenshot({path:`${out}/neighbour-${width}.png`});
  await page.getByRole('combobox',{name:'Country',exact:true}).fill('North Korea');
  await page.getByRole('button',{name:'Guess North Korea',exact:true}).click();
  await page.locator('.play[data-phase="done"]').waitFor();
  const hero=page.locator('.result-hero');
  check((await hero.boundingBox()).y>=0,'Completion shows the result at the top');
  check((await hero.innerText()).includes('North Korea in 4'),'A found country is told as the guess it took');
  check(await hero.locator('.flag, img').count()>=1,'The answer carries its flag');
  check(await page.locator('.gw-answer-map:visible').count()===1&&await page.locator('.gw-answer-map:visible .gw-answer-land').count()===1,'The answer is highlighted on one visible map');
  check(await page.locator('.gw-answer-map:visible .gw-answer-label').textContent()==='North Korea','The map labels the answer by name');
  check(await page.locator('.gw-answer-map:visible .gw-route').count()===3,'A line runs from every miss to the answer');
  check(!(await hero.innerText()).includes('Closest:'),'A win needs no closest-guess line (a loss names it)');
  check(await page.locator('.place-story:visible').count()===1&&await page.locator('.place-story:visible .place-story-source').getAttribute('href').then(href=>/^https:\/\//.test(href??'')),'The story of the country stands in the result, with its source');
  check(await page.locator('.gw-review .rrow').count()===4,'All committed attempts stand in the review');
  const bonus=page.getByRole('button',{name:'Start',exact:true});
  const resultOrder=await bonus.evaluate(node=>{
   const follows=selector=>{const other=document.querySelector(selector);return Boolean(other&&(other.compareDocumentPosition(node)&Node.DOCUMENT_POSITION_FOLLOWING));};
   return {afterNext:follows('.play-next'),afterReview:follows('.gw-review'),feedbackCount:document.querySelectorAll('.site-feedback-line').length};
  });
  check(resultOrder.afterNext&&resultOrder.afterReview,'The bonus stands below the next game and the review, never in front of them');
  check(resultOrder.feedbackCount<=1,'At most one feedback line');
  await bonus.scrollIntoViewIfNeeded();
  check(await bonus.isVisible(),'Bonus remains accessible below the result');
  check(await bonus.evaluate(node=>{const box=node.getBoundingClientRect();return document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)?.closest('button')===node;}),'Bonus control is not covered by another element');
  await page.screenshot({path:`${out}/result-${width}.png`});
  // A result takes no press for 700 ms after it has come (src/features/play/press-guard.ts); this check is faster than a hand.
  await page.waitForTimeout(750);
  await bonus.click();
  for(const country of ['South Korea','Russia','China'])await page.locator('.gw-bonus-tile').filter({hasText:country}).click();
  await page.getByRole('button',{name:'Check',exact:true}).click();
  check(await page.getByRole('status').filter({hasText:'All found.'}).isVisible(),'Bonus reports success in words');
  check(await page.getByRole('button',{name:'Russia: correct',exact:true}).count()===1,'Bonus option correctness is accessible');
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await page.getByRole('button',{name:'Pyongyang',exact:true}).click();
  check(await page.getByRole('status').filter({hasText:'Correct.'}).isVisible(),'Capital reports correctness in words');
  await page.getByRole('button',{name:'One more',exact:true}).first().click();
  await page.locator('.gw-tip').waitFor();
  check(await page.locator('.gw-row[data-state="told"]').count()===0,'Replay starts a fresh playable view');
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'No horizontal overflow');
  check(errors.length===0,`No browser errors: ${errors.join('; ')}`);
  await context.close();
 }
 writeFileSync(`${out}/report.json`,JSON.stringify({checks,scope:'Synthetic local server acknowledgements; no persisted runs'},null,2)+'\n');
 console.log(`GeoWordle clarity: ${checks} checks passed at 390 and 1440 px; no runs written.`);
}finally{await browser.close();}
