// The public leaderboard page and the way off it, on the real local pages at 320, 390 and 1440 px:
//   - Blind Pick ranks the lower result first and names its target, in both languages;
//   - places: equal results share one, the first three carry three different clay awards, nobody below does;
//   - every other player's row has a quiet 44 px control to report or block, its form opens inside the row with
//     the focus on it, blocking asks once more, Cancel gives the focus back, and nothing of it is sent here;
//   - twenty-letter names do not push a row out of the window;
//   - "Delete my name and results" asks first, keeps everything when the request is lost and clears this browser
//     when it is answered.
// The name field of your own row is the same component on a result and on this page; a device has such a row only
// after a finished daily, which no check may play here. Its rules are held on the bundled result frame by
// scripts/check-result-frame.mjs (refused, lost and repeated names, change, removal, the flag picker).
//
// Local only. Every POST is answered or aborted in the browser; no report, block, name or deletion reaches a server.
// Needs players on today's local boards (the local database has them after POST /__players?n=30).
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const installed=process.env.PLAYWRIGHT_MODULE;
if(!installed)throw new Error('Set PLAYWRIGHT_MODULE to an installed playwright-core/index.mjs.');
const {chromium}=await import(pathToFileURL(installed).href);
const base=process.env.COUNTRIVO_QA_BASE??'http://localhost:3290';
if(!['localhost','127.0.0.1'].includes(new URL(base).hostname))throw new Error('Local QA only.');
const out='.check-render/leaderboard-entry';mkdirSync(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
let checks=0;const results=[];
const check=(ok,label)=>{assert(ok,label);checks++;};
const respond=(route,value)=>route.fulfill({status:200,contentType:'text/x-component',body:`0:{"a":"$@1","f":""}\n1:${value===undefined?'"$undefined"':JSON.stringify(value)}\n`});
const LONG='WWWWWWWWWWWWWWWWWWWW';
try{
 for(const width of [320,390,1440]){
  const context=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce'});
  const page=await context.newPage(),errors=[];page.setDefaultTimeout(20000);
  page.on('pageerror',error=>errors.push(error.message));
  // `actions` counts what a player's press would have sent to the server; the usage beacon (a list) is answered apart.
  let actions=0,answer=route=>route.abort('failed');
  await page.route('**/*',async route=>{
   const request=route.request();
   if(request.method()!=='POST')return new URL(request.url()).origin===new URL(base).origin?route.continue():route.abort();
   if(!request.headers()['next-action'])return route.fulfill({status:204});
   let first;try{first=JSON.parse(request.postData()??'null')?.[0];}catch{first=undefined;}
   if(Array.isArray(first))return respond(route,true);
   actions++;return answer(route);
  });
  const fits=async label=>check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${label} at ${width} px: no horizontal overflow`);
  const ready=selector=>page.waitForFunction(selector=>{const node=document.querySelector(selector);return node&&Object.keys(node).some(key=>key.startsWith('__reactProps'));},selector);

  // Blind Pick: the lower result leads.
  for(const [path,rule,target] of [['/games/blind-pick/leaderboard','Fewer extra rank points wins. Equal scores share a place.','+10 over best fit'],['/de/games/blind-pick/leaderboard','Je weniger Plätze über dem Optimum, desto besser. Gleiche Ergebnisse teilen sich einen Platz.','+10 über dem Optimum']]){
   const response=await page.goto(`${base}${path}`,{waitUntil:'networkidle'});
   check(response.status()===200,`${path} renders`);
   if(rule)check(await page.getByText(rule,{exact:true}).isVisible(),'Blind Pick explains the lower-is-better ranking');
   check((await page.locator('.lb-target').textContent()).includes(target),`${path} names its real target (${target})`);
   const board=await page.getByRole('list').filter({has:page.locator('.lb-game')}).first().locator('.lb-game').evaluateAll(rows=>rows.map(row=>({rank:Number(row.querySelector('.rank-num')?.textContent),over:Number(row.querySelector('.lb-score, .num:last-of-type')?.textContent.replace(/[^\d-]/g,''))})));
   check(board.length>=4,`${path}: today's local board has players (${board.length})`);
   check(board.every((row,index)=>index===0||row.over>=board[index-1].over),`${path}: fewer extra points stand higher (${board.map(row=>row.over).join(', ')})`);
   check(board.every(row=>row.rank===1+board.filter(other=>other.over<row.over).length),`${path}: a place is one more than the players with fewer extra points`);
   await fits(path);
  }

  // A board where more is better: places, awards, rows.
  await page.goto(`${base}/games/flag-quiz/leaderboard`,{waitUntil:'networkidle'});
  await ready('.lb-report');
  const list=page.getByRole('list',{name:'Player results',exact:true}),rows=list.locator('.lb-game');
  const seen=await rows.evaluateAll(rows=>rows.map(row=>({rank:Number(row.querySelector('.rank-num')?.textContent),podium:row.querySelector('.rank-marker')?.getAttribute('data-podium')??null,medal:row.querySelector('.rank-medal')?new URL(row.querySelector('.rank-medal').src).pathname:null,
   score:parseInt(row.querySelector('.lb-score')?.textContent??'',10),heard:row.querySelector('.rank-marker .sr-only')?.textContent??'',you:row.hasAttribute('data-you'),controls:row.querySelectorAll('.lb-report').length,background:getComputedStyle(row).backgroundColor})));
  check(seen.length>=6,`Today's local Flag Quiz board has players (${seen.length})`);
  check(seen.every((row,index)=>index===0||row.score<=seen[index-1].score),`More flags stand higher (${seen.map(row=>row.score).join(', ')})`);
  check(seen.every(row=>row.rank===1+seen.filter(other=>other.score>row.score).length),`Equal results share a place, and a place is one more than the players ahead (${seen.map(row=>row.rank).join(', ')})`);
  check(seen.every(row=>row.heard===`Place ${row.rank}, `),'Every row says its place aloud, where a label on a plain row would stay unread');
  const awards={1:'/cl-20/',2:'/cl-21/',3:'/cl-22/'};
  check(seen.every(row=>row.rank<=3?row.podium===String(row.rank)&&row.medal?.includes(awards[row.rank]):row.podium===null&&row.medal===null),'Places 1, 2 and 3 carry their own clay award, shared by equal results; nobody below carries one');
  check(new Set(seen.filter(row=>row.medal).map(row=>row.medal)).size===new Set(seen.filter(row=>row.rank<=3).map(row=>row.rank)).size,'Every place of the podium has a different award');
  check(seen.filter(row=>!row.you).every(row=>row.background==='rgba(0, 0, 0, 0)'),'Every public row, podium included, has a transparent background');
  check(seen.every(row=>row.controls===(row.you?0:1)),'Every other player has one control to report or block; your own row has none');
  check(await list.locator('.lb-report').evaluateAll(nodes=>nodes.every(node=>{const s=getComputedStyle(node),r=node.getBoundingClientRect();return s.backgroundColor==='rgba(0, 0, 0, 0)'&&s.borderTopWidth==='0px'&&r.width>=44&&r.height>=44&&/^Report or block ./.test(node.getAttribute('aria-label')??'');})),'The controls are quiet icon buttons, at least 44 px square, and each names its player');
  await fits('Flag Quiz board');

  // Names as long as a name may be.
  await list.locator('.lb-name b').evaluateAll((nodes,name)=>nodes.forEach(node=>{node.textContent=name;}),LONG);
  await fits('Twenty-letter names');
  check(await rows.evaluateAll(rows=>rows.every(row=>{const box=row.getBoundingClientRect();return [...row.querySelectorAll('.rank-marker, .lb-report')].every(node=>{const r=node.getBoundingClientRect();return r.left>=box.left-1&&r.right<=box.right+1;})&&box.right<=innerWidth+1;})),'With twenty-letter names the place and the control stay inside every row');

  // Report or block: one form inside the row.
  const row=rows.first(),trigger=row.locator('.lb-report');
  await trigger.focus();await page.keyboard.press('Enter');
  const form=row.locator('.lb-report-form');await form.waitFor();
  await page.waitForFunction(()=>document.activeElement?.matches('.lb-report-form'));
  check(await form.evaluate(node=>document.activeElement===node),'The form takes the focus itself, so no picker opens on a phone');
  check(await trigger.getAttribute('aria-expanded')==='true','The control says that its form is open');
  await form.locator('.lb-report-name b').evaluate((node,name)=>{node.textContent=name;},LONG);
  await fits('Open report form');
  const rowBox=await row.boundingBox(),formBox=await form.boundingBox();
  check(formBox.x>=rowBox.x-1&&formBox.x+formBox.width<=rowBox.x+rowBox.width+1,'The form stays inside its player row');
  const reason=form.getByRole('combobox');
  check(await reason.isEnabled()&&await reason.evaluate(node=>node.getBoundingClientRect().height>=48&&parseFloat(getComputedStyle(node).fontSize)>=16),'The reason is a 48 px field with 16 px text');
  check(await form.getByRole('button',{name:'Send report',exact:true}).evaluate(node=>node.getBoundingClientRect().height>=48&&node.getBoundingClientRect().width>=node.form.clientWidth-25),'Send report is full width and at least 48 px high');
  await page.screenshot({path:`${out}/report-${width}.png`,fullPage:true});
  await form.getByRole('button',{name:'Block player',exact:true}).click();
  check(await reason.count()===0&&await form.getByRole('button',{name:'Send report',exact:true}).count()===0,'Asking about a block shows no report field and no Send');
  check(await form.getByRole('button',{name:'Confirm block player',exact:true}).evaluate(node=>document.activeElement===node),'The confirmation takes the focus');
  check(await form.locator('button').evaluateAll(nodes=>nodes.length===2&&nodes.every(node=>{const r=node.getBoundingClientRect();return r.width>=44&&r.height>=48;})),'Confirm and Cancel are 48 px targets');
  await form.evaluate(node=>node.requestSubmit());await page.waitForTimeout(100);
  check(actions===0,'A submit while the block is asked sends no report');
  await page.screenshot({path:`${out}/block-confirm-${width}.png`,fullPage:true});
  await form.getByRole('button',{name:'Cancel',exact:true}).click();
  check(await form.count()===0&&await trigger.evaluate(node=>document.activeElement===node),'One Cancel closes the form and gives the focus back to its control');
  await trigger.press('Enter');await form.waitFor();await page.keyboard.press('Escape');
  check(await form.count()===0&&await trigger.evaluate(node=>document.activeElement===node),'Escape does the same');
  check(actions===0,'Nothing of this was sent');

  // "Delete my name and results" on the privacy page.
  await context.addInitScript(()=>{if(!sessionStorage.getItem('qa-seeded')){localStorage.setItem('countrivo_leaderboard_name','"Previous Name"');localStorage.setItem('countrivo_leaderboard_flag','"DEU"');localStorage.setItem('cv_usage_queue','[]');localStorage.setItem('other-site-key','stays');sessionStorage.setItem('qa-seeded','1');}});
  await page.goto(`${base}/privacy`,{waitUntil:'networkidle'});
  await ready('.you-forget');
  const forget=page.getByRole('button',{name:'Delete my name and results',exact:true});
  check(await forget.evaluate(node=>node.getBoundingClientRect().height>=44),'The control to delete everything is a 44 px target');
  await forget.click();
  const ask=page.getByRole('group').filter({hasText:'This cannot be undone.'});
  check(await ask.getByText('Delete every result, your name and your streak? This cannot be undone.',{exact:true}).isVisible()&&actions===0,'Deleting asks first and sends nothing yet');
  await ask.getByRole('button',{name:'Cancel',exact:true}).click();
  check(await forget.isVisible()&&actions===0&&await page.evaluate(()=>localStorage.getItem('countrivo_leaderboard_name'))==='"Previous Name"','Cancel keeps everything');
  await forget.click();
  await ask.getByRole('button',{name:'Yes, delete everything',exact:true}).click();
  await ask.getByRole('alert').waitFor();
  check((await ask.getByRole('alert').textContent())==='Could not delete. Try again.'&&actions===1,'A lost request says so');
  check(await page.evaluate(()=>localStorage.getItem('countrivo_leaderboard_name'))==='"Previous Name"'&&new URL(page.url()).pathname==='/privacy','A lost request deletes nothing in this browser and leaves the page');
  check(await ask.getByRole('button',{name:'Yes, delete everything',exact:true}).isEnabled(),'It can be tried again');
  await fits('Privacy with the question open');
  answer=route=>respond(route,undefined);
  await Promise.all([page.waitForURL(url=>new URL(url).pathname==='/'),ask.getByRole('button',{name:'Yes, delete everything',exact:true}).click()]);
  const left=await page.evaluate(()=>({own:Object.keys(localStorage).filter(key=>/^(countrivo_leaderboard|cv_usage_queue$)/.test(key)),other:localStorage.getItem('other-site-key')}));
  check(actions===2&&left.own.length===0,`An answered request clears the name, the flag and the usage queue of this browser (${left.own.join(', ')})`);
  check(left.other==='stays','Nothing but Countrivo\'s own keys is touched');
  check(errors.length===0,`No browser errors: ${errors.join('; ')}`);
  results.push({width,actionsAnsweredLocally:actions,players:seen.length});await context.close();
  console.log(`leaderboard ${width} px: places, awards, report form, long names, deletion`);
 }
 writeFileSync(`${out}/report.json`,JSON.stringify({checks,scope:'Real local pages; every POST answered or aborted in the browser. No report, block, name or deletion written.',results},null,2)+'\n');
 console.log(`Leaderboard page: ${checks} checks passed at 320, 390 and 1440 px; every POST answered in the browser, nothing written.`);
}finally{await browser.close();}
