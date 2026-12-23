import assert from 'node:assert/strict';
import Module,{createRequire} from 'node:module';
import {mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const base=process.env.COUNTRIVO_QA_BASE??'http://localhost:3290';
if(!['localhost','127.0.0.1'].includes(new URL(base).hostname))throw new Error('Local QA only');
let checks=0;
function check(ok,label){assert(ok,label);checks++;}

// The name a guest result is published under by itself comes from the device's last named DAILY result only.
// Practice results had a name field until 21 December 2026; a name typed there must never reach a public board.
// The real module runs against an in-memory table: no database, no network.
{
 const require=createRequire(import.meta.url),load=Module._load;
 Module._load=function(name,parent,main){return name==='server-only'?{}:load.call(this,name,parent,main);};
 const stub=(path,exports)=>{const id=require.resolve(path);require.cache[id]={id,filename:id,loaded:true,exports};};
 let table=[];const published=[];
 const select=()=>{
  let rows=[...table],limit=Infinity;
  const query={
   eq(column,value){rows=rows.filter(row=>row[column]===value);return query;},
   neq(column,value){rows=rows.filter(row=>row[column]!==value);return query;},
   not(column,operator,value){assert(operator==='is'&&value===null,'The fixture table knows "not is null" only');rows=rows.filter(row=>row[column]!==null&&row[column]!==undefined);return query;},
   order(column,{ascending}){rows.sort((a,b)=>(a[column]<b[column]?-1:a[column]>b[column]?1:0)*(ascending?1:-1));return query;},
   limit(count){limit=count;return query;},
   abortSignal(){return query;},
   async maybeSingle(){return {data:rows.slice(0,limit)[0]??null,error:null};},
  };
  return query;
 };
 const database={from(name){assert.equal(name,'countrivo_runs');return {select};},
  rpc(name,args){published.push({name,...args});return {returns:async()=>({data:[{id:args.p_run_id,device_id:args.p_device,mode:'daily',status:'complete',display_name:args.p_name,place_country_code:args.p_place}],error:null})};}};
 stub('../src/server/anonymous-identity.ts',{gameDatabase:()=>database});
 stub('../src/server/abuse-identity.ts',{dailyNetworkHash:async()=>'fixture-network'});
 const {publishRememberedName}=require('../src/server/remembered-name.ts');
 Module._load=load;
 const fresh=id=>({id,device_id:'device-a',mode:'daily',status:'complete',archived:false,display_name:'guest-a12bc345',date_key:'2026-12-21',edition:'fixture',place_country_code:null});
 const earlier=(id,mode,name,at,extra={})=>({id,device_id:'device-a',mode,status:'complete',display_name:name,place_country_code:'de',moderation_hidden:false,published_at:at,...extra});
 table=[earlier(1,'practice','Practice Only','2026-12-01T10:00:00Z')];
 check((await publishRememberedName(fresh(9))).display_name==='guest-a12bc345'&&published.length===0,'A name that was only ever typed on a practice result is not published on the next daily');
 table=[earlier(1,'daily','Daily Ada','2026-12-01T10:00:00Z'),earlier(2,'practice','Practice Zed','2026-12-10T10:00:00Z')];
 check((await publishRememberedName(fresh(9))).display_name==='Daily Ada'&&published.length===1&&published[0].name==='countrivo_publish_name'&&published[0].p_name==='Daily Ada'&&published[0].p_place==='de',`A later practice name does not replace the remembered daily name (${JSON.stringify(published)})`);
 table=[earlier(1,'daily','Daily Ada','2026-12-01T10:00:00Z'),earlier(2,'daily','Daily Bea','2026-12-05T10:00:00Z'),{...earlier(3,'daily','Other Device','2026-12-09T10:00:00Z'),device_id:'device-b'}];
 published.length=0;
 check((await publishRememberedName(fresh(9))).display_name==='Daily Bea'&&published.length===1,'The latest named daily result of the same device is the one remembered');
 table=[earlier(1,'daily','Daily Ada','2026-12-01T10:00:00Z')];published.length=0;
 check((await publishRememberedName({...fresh(9),mode:'practice'})).display_name==='guest-a12bc345'&&published.length===0,'A practice result is never published by itself');
}

const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const out='.check-render/guest-results';mkdirSync(out,{recursive:true});
const respond=(route,value)=>route.fulfill({status:200,contentType:'text/x-component',body:`0:{"a":"$@1","f":""}\n1:${JSON.stringify(value)}\n`});
try{
 for(const width of [320,390,1440])for(const mode of ['daily','practice']){
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
  const page=await context.newPage();page.setDefaultTimeout(15000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  let name='guest-a12bc345',posts=0,fail=false;
  const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date());
  const run=()=>({id:991234,displayName:name,gameSlug:'higher-or-lower',mode,dailyDate:mode==='daily'?day:null,scoreRaw:10,scoreMax:13,scoreSortValue:10,scoreNormalized:10/13,scoreDisplay:'10 / 13',rankDaily:mode==='daily'?1:null,percentile:null,isPersonalBest:false,resultJson:{},completedAt:new Date().toISOString(),dailyNameCount:1,leaderboard:{available:true,entries:[],playerCount:1,gameSlug:'higher-or-lower',dateKey:day}});
  await page.route('**/*',async route=>{
   if(route.request().method()!=='POST')return route.continue();
   if(!route.request().headers()['next-action'])return route.fulfill({status:204});
   posts++;
   const args=JSON.parse(route.request().postData());
   if(args[0]&&typeof args[0]==='object')return respond(route,{success:true,view:{kind:'higher-or-lower',mode,phase:'finished',round:10,total:10,score:'10 / 13',progress:{done:10,total:10,label:'score',value:'10'},shareText:'Local QA',history:[],flagSrc:'',options:[],picked:null,correctIndex:null,fact:null,source:null,doubled:false},run:run(),publishedName:name,sessionToken:'local-fixture',revision:1});
   if(fail){fail=false;return respond(route,{success:false,error:'Connection interrupted. Try again.'});}
   name=args[1]?.trim()||'guest-a12bc345';
   return respond(route,{success:true,run:run(),publishedName:name});
  });
  await page.goto(`${base}/games/higher-or-lower/play?mode=${mode}`,{waitUntil:'networkidle'});
  await page.waitForFunction(()=>{const b=document.querySelector('.qr-call');return b&&Object.keys(b).some(k=>k.startsWith('__reactProps'));});
  await page.locator('.qr-call').first().click();
  const entry=page.locator('.leaderboard-entry');await entry.waitFor();
  const input=entry.locator('input[name=displayName]');
  if(mode==='practice'){
   // A practice result is never public: it keeps its saved row and offers no name form.
   check(await entry.locator('input,form,button').count()===0,'A practice result offers no name form');
   check(!(await entry.textContent()).includes('guest-'),'A practice result shows no guest name');
   check((await entry.locator('.standing-you .standing-label').textContent())==='You','The practice row is labelled You');
   check((await entry.locator('.standing-title').textContent())==='Your saved result','The practice block keeps its heading');
   check(posts===1,'A practice result sends no publication request');
  }else{
  check(await input.isVisible(),'Guest can immediately enter an optional name');
  check(await input.getAttribute('required')===null,'No mandatory name');
  check((await entry.textContent()).includes('saved automatically as guest-a12bc345'),'Automatic persistence is explicit');
  check(posts===1,'Result UI does not need another publication request');
  check(mode==='daily'?(await entry.locator('.standing-you .rank-num').textContent())==='1':!(await entry.textContent()).includes('You’re #'),'Only daily results have a rank');
  await entry.getByRole('button',{name:'Add me',exact:true}).click();
  await entry.locator('.standing-label b').getByText('guest-a12bc345',{exact:true}).waitFor();
  check((await entry.textContent()).includes('guest-a12bc345'),'Blank name keeps the saved guest');
  await entry.getByRole('button',{name:'Change',exact:true}).click();
  await input.fill('Player Test');fail=true;
  await entry.getByRole('button',{name:'Save',exact:true}).click();
  await entry.getByRole('alert').waitFor();
  check(await input.inputValue()==='Player Test','Failed rename retains the draft');
  await entry.getByRole('button',{name:'Save',exact:true}).click();
  await entry.locator('.standing-label b').getByText('Player Test',{exact:true}).waitFor();
  }
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No horizontal overflow');
  const feedback=page.locator('.site-feedback-line');
  check(await feedback.isVisible(),'Result feedback invitation is visible');
  check(await feedback.getAttribute('aria-label')==='Give feedback','Feedback CTA is present');
  await feedback.scrollIntoViewIfNeeded();
  await page.screenshot({path:`${out}/${mode}-${width}.png`,fullPage:true});
  check(errors.length===0,`No client errors: ${errors.join('; ')}`);
  await context.close();
 }
 console.log(`Guest result UI: ${checks} checks passed; all POSTs intercepted, no writes.`);
}finally{await browser.close();}
