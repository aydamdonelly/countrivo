// Isolated component fixtures: no Next routes, server actions or database connection.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFileSync,mkdirSync,writeFileSync,existsSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
const require=createRequire(import.meta.url);
require.extensions['.css']=()=>{};
const {createGame,openCountry,appoint}=require('../src/lib/game-logic/country-draft/engine.ts');
const {draftView}=require('../src/lib/game-logic/country-draft/public-view.ts');
const {createPinpoint,dropPin,pinpointView}=require('../src/lib/game-logic/pinpoint/engine.ts');
const {projectPoint}=require('../src/lib/game-logic/map-projection.ts');
const {mulberry32}=require('../src/lib/seeded-random.ts');
const {revealFrame}=require('../src/games/pinpoint/board.tsx');
const {verdictWord,PIN_TEXT}=require('../src/games/pinpoint/text.ts');
let checks=0;const check=(ok,message)=>{assert(ok,message);checks++;};
for(let seed=0;seed<20;seed++)for(const pin of [{lat:48,lng:2},{lat:0,lng:179},{lat:0,lng:-179},{lat:-64,lng:0}]){
 // The table redesign frames a reveal with a box (centre, width, height) instead of a zoom factor; the promise is the same.
 const reveal=pinpointView(dropPin(createPinpoint(mulberry32(seed)),pin.lat,pin.lng)).current,v=revealFrame(reveal);
 for(const p of [projectPoint(reveal),projectPoint(reveal.nearest)]){
  check(p.x>=v.x-v.w/2-.01&&p.x<=v.x+v.w/2+.01,'fit contains pin and target horizontally');
  check(p.y>=v.y-v.h/2-.01&&p.y<=v.y+v.h/2+.01,'fit contains pin and target vertically');
 }
 check(v.w<=720.01&&v.w>=30,'fit stays within the supported frames');
 const word=verdictWord(reveal,PIN_TEXT.en,'en');check(reveal.inside?word.includes(reveal.name):/^[\d,]+ km away$/.test(word),'the verdict names the country or the distance');
}
const initial=createGame(31),people=openCountry(initial,0),seated=appoint(people,0,0);
const pinGame=createPinpoint(mulberry32(31));pinGame.countries[0]={iso3:'FRA',name:'France'};
const pinInside=dropPin(pinGame,48.8566,2.3522),pinOutside=dropPin(pinGame,40.7,-74);
const fixtures={draftPeople:draftView(people),draftSeated:draftView(seated),pinStart:pinpointView(pinGame),pinInside:pinpointView(pinInside),pinOutside:pinpointView(pinOutside)};
const output='.check-render/board-ux';mkdirSync(output,{recursive:true});
const built=await build({stdin:{contents:`import React,{useState} from 'react';import{createRoot}from'react-dom/client';import{Board as Draft}from'./src/games/country-draft/board';import{Board as Pin}from'./src/games/pinpoint/board';import{MapDefs}from'./src/games/_shared/map-defs';function Fixture(){const [f,show]=useState(globalThis.fixture);globalThis.showFixture=show;const actions=globalThis.actions??=[];return f.game==='draft'?<Draft view={f.view} busy={false} commitBusy={false} act={action=>actions.push(action)}/>:<><MapDefs/><Pin view={f.view} busy={false} waiting={false} act={action=>actions.push(action)}/></>;}createRoot(document.getElementById('root')).render(<Fixture/>);`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,platform:'browser',format:'iife',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'fixture-boundaries',setup(build){build.onResolve({filter:/\.css$/},args=>({path:args.path,namespace:'empty-css'}));build.onLoad({filter:/.*/,namespace:'empty-css'},()=>({contents:'',loader:'js'}));build.onResolve({filter:/^next\/link$/},()=>({path:'next-link',namespace:'fixture-link'}));build.onLoad({filter:/.*/,namespace:'fixture-link'},()=>({contents:"import React from 'react';export default function Link({children,prefetch,onNavigate,...props}){return React.createElement('a',props,children)};export function useLinkStatus(){return{pending:false}}",loader:'js',resolveDir:process.cwd()}));build.onResolve({filter:/^@\/features\/play\/preload-game-host$/},()=>({path:'preload-game-host',namespace:'fixture-preload'}));build.onLoad({filter:/.*/,namespace:'fixture-preload'},()=>({contents:'export function preloadGameHost(){}',loader:'js'}));}}]});
const tokens=readFileSync('src/styles/tokens.css','utf8').replace(/@import[^;]+;/g,'').replace('@theme',':root');
const css='@layer theme,base,components,utilities;@layer base{'+readFileSync('node_modules/tailwindcss/preflight.css','utf8')+'}'+tokens+['src/styles/base.css','src/styles/type.css','src/styles/ui.css','src/features/play/shell/play-shell.css','src/games/country-draft/draft.css','src/games/_shared/map.css','src/games/pinpoint/pinpoint.css'].map(p=>readFileSync(p,'utf8')).join('\n')+'main{max-width:720px;margin:auto;padding:20px}.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.text-mute{color:var(--color-mute)}.text-ember{color:var(--color-ember)}';
const server=createServer((req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1');
 if(url.pathname==='/fixture.js'){res.setHeader('Content-Type','text/javascript');res.end(built.outputFiles[0].text);return;}
 if(url.pathname==='/fixture.css'){res.setHeader('Content-Type','text/css');res.end(css);return;}
 if(url.pathname==='/'){
  const type=url.searchParams.get('fixture')??'pinStart';res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/fixture.css"><main id="root"></main><script>globalThis.fixture='+JSON.stringify({game:type.startsWith('draft')?'draft':'pin',view:fixtures[type]})+'</script><script src="/fixture.js"></script>');return;
 }
 const file=path.resolve('public','.'+url.pathname);
 if(file.startsWith(path.resolve('public')+path.sep)&&existsSync(file)){if(file.endsWith('.svg'))res.setHeader('Content-Type','image/svg+xml');res.end(readFileSync(file));return;}
 res.statusCode=404;res.end();
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
if(!process.env.PLAYWRIGHT_MODULE)throw new Error('Set PLAYWRIGHT_MODULE to installed playwright-core/index.mjs.');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
try{
 for(const viewport of [{width:320,height:568},{width:390,height:844},{width:844,height:390},{width:1440,height:900}]){
  const context=await browser.newContext({viewport,reducedMotion:'reduce'}),page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
  // BOARD_UX_ONLY=draft or =pin runs one game's fixtures: a lane can hold its own board while the other is rebuilt.
  for(const fixture of ['draftPeople','draftSeated','pinStart','pinInside','pinOutside'].filter(name=>!process.env.BOARD_UX_ONLY||name.startsWith(process.env.BOARD_UX_ONLY))){
   await page.goto(base+'/?fixture='+fixture);await page.locator(fixture.startsWith('draft')?'.dr':'.pp').waitFor();
   check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),fixture+' fits viewport '+viewport.width);
   if(fixture==='draftPeople'){
    check(!/\b(?:fit|fame|points|natural|strong|thin)\b/i.test(await page.locator('.dr-people').innerText()),'people show no point/fit preview');
    await page.locator('.dr-people[data-arrived]').waitFor();
    await page.locator('.dr-person').first().click();const options=page.locator('.dr-seats');
    check(await options.locator('button.dr-seat').count()===5&&!/\b(?:fit|fame|points|natural|strong|thin|\d+)\b/i.test(await options.innerText()),'job choice has no point/fit preview');
    await options.locator('button.dr-seat').first().click();
    check(await page.locator('.play-dock .btn').innerText()===`Seat ${fixtures.draftPeople.people[0].name} as Leader`,'the one button says who is seated where');
    check(await page.evaluate(()=>actions.length)===0,'choosing a person and a seat commits nothing');
    await page.locator('.dr-person').first().click();await page.locator('.dr-person').nth(1).click();
    check(await page.locator('.dr-person[aria-pressed="true"]').count()===1&&await page.evaluate(()=>actions.length)===0,'the person in the hand can be changed without a move');
    await page.locator('.play-dock .btn').click();
    check(await page.evaluate(()=>JSON.stringify(actions))===JSON.stringify([{t:'appoint',i:1,s:0}]),'the button commits exactly the shown person and seat, once');
   }
   if(fixture==='draftSeated'){
    check(await page.locator('.dr-reveal h2').innerText()===`${fixtures.draftSeated.seats[0].person.name} as Leader`,'reveal names chosen person and job');
    check(await page.locator('.dr-reveal .dr-note').innerText()===`${fixtures.draftSeated.seats[0].note}.`,'what the person was is visible before expanding anything');
    check(await page.locator('.dr details').count()===0,'the reveal hides nothing behind a disclosure');
    check(await page.locator('.dr-person:visible').count()===0,'old choices are no longer competing for attention');
    check(await page.locator('.dr-seats button').count()===0,'a filled cabinet row cannot appoint again');
    await page.locator('.play-dock .btn').click();check(await page.evaluate(()=>JSON.stringify(actions))===JSON.stringify([{t:'next'}]),'the one button goes on, once');
   }
   if(fixture.startsWith('pin')){
    const map=page.locator('.pp-map'),box=await map.boundingBox(),stage=await page.locator('.pp').boundingBox();
    check(box.width>=stage.width-(viewport.width>=1024?57:1)&&box.height>=(viewport.height<=520?96:200),'the map fills the stage (edge to edge on a phone, inside the table margin on a computer) and keeps its least height: '+JSON.stringify([box,stage,viewport]));
    const contrast=await page.locator('.pp-ground:not(.map-coarse)').evaluate(node=>{const c=getComputedStyle(node),rgb=v=>v.match(/[\d.]+/g).slice(0,3).map(Number),lum=v=>rgb(v).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0);const a=lum(c.stroke),b=lum(c.fill);return(Math.max(a,b)+.05)/(Math.min(a,b)+.05);});check(contrast>=3,'coastline contrast is at least3:1');
    // The coast is a file of its own (scripts/build-map-files.mjs): the page carries the coarse stand-in once and no fine coast, and the map draws the file.
    check(await page.locator('#map-coarse').count()===1&&await page.locator('#map-land').count()===0&&await page.locator('.pp-map use[href^="/maps/land."]').count()===1,'the coast comes from its file; the page carries only the coarse one, once');
    await page.waitForFunction(()=>document.querySelector('.pp-map use[href^="/maps/land."]').getBBox().width>700,null,{timeout:8000}).catch(()=>{});
    check(await page.locator('.pp-map use[href^="/maps/land."]').evaluate(node=>node.getBBox().width>700),'the coast file is drawn on the map');
    // The page looks every 80 ms whether the file is drawn (map-base.ts), so the coarse coast may stand for one look longer.
    await page.waitForFunction(()=>document.documentElement.dataset.map==='fine',null,{timeout:4000}).catch(()=>{});
    check(await page.evaluate(()=>document.documentElement.dataset.map==='fine'&&getComputedStyle(document.querySelector('.pp-map .map-coarse')).display==='none'),'the coarse coast leaves when the fine one stands');
    if(fixture==='pinStart'){
     check(await page.locator('.pp-answer,.pp-target,.pp-route,.pp-said').count()===0,'no answer shape or target point before commit');
     check((await page.locator('.pp-ask').innerText()).startsWith('Find France'),'the question stands above the map');
     check(await page.getByRole('button',{name:'Drop pin',exact:true}).count()===0,'no button before a pin stands');
     await map.focus();await page.keyboard.press('Enter');check(await page.getByRole('button',{name:'Drop pin',exact:true}).isEnabled(),'keyboard places a pin');
     check(await page.getByRole('button',{name:'Drop pin',exact:true}).evaluate(node=>node.getBoundingClientRect().height>=44),'the button is at least 44 px high');
     await page.keyboard.press('ArrowRight');await page.keyboard.press('Enter');check(await page.evaluate(()=>actions.filter(a=>a.t==='drop').length)===1,'keyboard commits once, no network');
    }else{
     check(await page.locator('.pp-answer').count()===1&&await page.locator('.pp-pin').count()===1,'the map shows the country and the pin');
     check(await page.locator('.pp-route').count()===(fixture==='pinOutside'?1:0),'a line joins a pin outside to the nearest border, and only then');
     const said=await page.locator('.pp-verdict b').innerText(),want=verdictWord(fixtures[fixture].current,PIN_TEXT.en,'en');check(said===want&&(fixture==='pinInside'?want==='Inside France':/^[\d,]+ km away$/.test(want)),'the verdict says where the pin stands in words: '+said+' / '+want);
     check((await page.locator('.pp-story').innerText()).length>20,'one sentence about the country follows the reveal');
     check(await page.getByRole('button',{name:'Next country',exact:true}).isVisible(),'the next step is one button');
    }
   }
   if(viewport.width===320){await page.addStyleTag({content:'html{font-size:200%} .t-meta{font-size:26px;line-height:36px}.t-body{font-size:32px;line-height:48px}.t-h3{font-size:38px;line-height:48px}.t-h2{font-size:48px;line-height:60px}'});check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),fixture+' survives200% text');}
   await page.screenshot({path:`${output}/${fixture}-${viewport.width}.png`,fullPage:true});
  }
  check(errors.length===0,'no client errors: '+errors.join(';'));await context.close();
 }
 writeFileSync(output+'/checks.json',JSON.stringify({checks,liveDatabaseWrites:false,fixtureOnly:true},null,2)+'\n');console.log(`Board UX: ${checks} isolated framing, explanation, secrecy, keyboard and responsive checks passed.`);
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
