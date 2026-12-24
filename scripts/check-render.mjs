// Regression checks for the October Table redesign. Visual walkthroughs use Chrome's extension.
// PLAYWRIGHT_MODULE points to an existing playwright-core installation; no repo dependency is added.
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const modulePath=process.env.PLAYWRIGHT_MODULE;
if(!modulePath)throw new Error('Set PLAYWRIGHT_MODULE to the installed playwright-core/index.mjs path.');
const {chromium}=await import(pathToFileURL(modulePath).href);
const args=process.argv.slice(2);
const option=(name,fallback)=>{const index=args.indexOf(name);return index>=0?args[index+1]:fallback;};
const base=option('--base','http://localhost:3290');
const out=option('--out','.check-render/table');
const readOnly=args.includes('--read-only');
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
let checks=0,failures=0;
const results=[];
function check(ok,label,details=''){checks++;results.push({ok,label,details});if(!ok){failures++;console.error(`FAIL ${label}: ${details}`);}}
// Every kind of page once, the German side included. The game landing and the two practice pages came from
// check-growth-release.mjs, which also pinned the habit row, the calendar file and the worked example of October;
// those three left the site, and what is left of that check is this list.
const routes=['/','/practice','/games','/games/geo-wordle','/games/size-up/leaderboard','/practice/urban-geography','/practice/europe-flags','/quiz','/weekly','/party','/you','/feedback',
  '/countries','/countries/portugal','/categories','/categories/population','/lists/countries-in-africa','/leaderboard','/archive','/about','/sources','/privacy','/terms','/support','/imprint',
  '/de','/de/practice','/de/games','/de/games/geo-wordle','/de/leaderboard','/de/quiz','/de/weekly','/de/party','/de/you','/de/about'];
async function settled(page){await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(Array.from(document.images).filter(image=>{const r=image.getBoundingClientRect();return image.checkVisibility()&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth;}).map(image=>image.decode().catch(()=>undefined)));});}
for(const width of [320,390,1440]){
  const context=await browser.newContext({viewport:{width,height:width===1440?900:844},reducedMotion:'reduce'});
  const page=await context.newPage();
  for(const route of routes){
    const errors=[];const handle=(error)=>errors.push(error.message);page.on('pageerror',handle);
    const response=await page.goto(base+route,{waitUntil:'networkidle'});
    await settled(page);
    const label=`${route} @${width}`;
    check(response?.status()===200,label+' HTTP',String(response?.status()));
    const measured=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth+1,badLinks:Array.from(document.querySelectorAll('a[href]')).filter(a=>/\/(auth|friends|profile)(\/|$)/.test(new URL(a.href,location.href).pathname)).map(a=>a.textContent),broken:Array.from(document.images).filter(image=>{const r=image.getBoundingClientRect();return image.checkVisibility()&&r.top<innerHeight&&r.bottom>0&&r.left<innerWidth&&r.right>0&&!image.naturalWidth;}).map(image=>image.getAttribute('src'))}));
    // A quiz flag is addressed by an HMAC of the server's secret, so its name tells nothing. The files in public/ carry the
    // names of the production secret; under any other secret (every local server) the address is right and the file is not
    // there. Such a picture is held to the form of its address here, and the files to their number below (one per flag).
    // That they load is seen on the live site only. Any other picture has to load.
    const opaque=measured.broken.filter(src=>/^\/(?:clay-flags\/quiz\/[0-9a-f]{40}\.webp|quiz-flags\/[0-9a-f]{40}\.svg)$/.test(src??''));
    measured.broken=measured.broken.filter(src=>!opaque.includes(src));
    if(route==='/practice/europe-flags')check(opaque.length>0||measured.broken.length===0,label+' quiz flags keep their opaque address');
    check(!measured.overflow,label+' no page overflow');
    check(!measured.badLinks.length,label+' no account navigation',measured.badLinks.join(','));
    check(!measured.broken.length,label+' visible assets loaded',measured.broken.join(','));
    check(!errors.length,label+' browser runtime',errors.join(';'));
    if(['/','/countries/portugal','/leaderboard','/lists/countries-in-africa'].includes(route))await page.screenshot({path:path.join(out,`${route.replaceAll('/','_')||'home'}-${width}.png`),animations:'disabled'});
    page.off('pageerror',handle);
  }
  console.log(`checked editorial surfaces @${width}`);
  await context.close();
}
{
  const flags=readdirSync('public/flags').filter(name=>name.endsWith('.svg')).length;
  // What ships is what the repository holds: one keyed picture per flag in each folder. A local server adds the same
  // pictures under the names of its made-up secret (scratch harness, local-flags.mjs); those are never committed, and
  // they come as whole sets, so a folder holds the shipped set once and local sets beside it, never a part of one.
  const keyed=name=>/^[0-9a-f]{40}\.(?:svg|webp)$/.test(name);
  const shipped=folder=>execFileSync('git',['ls-files',folder],{encoding:'utf8'}).split('\n').filter(file=>keyed(path.basename(file))).length;
  const onDisk=folder=>readdirSync(folder).filter(keyed).length;
  check(flags>240&&shipped('public/quiz-flags')===flags&&shipped('public/clay-flags/quiz')===flags,'one opaque quiz flag and one opaque clay flag per flag',`${flags} flags, ${shipped('public/quiz-flags')} and ${shipped('public/clay-flags/quiz')} opaque files in the repository`);
  check(onDisk('public/quiz-flags')%flags===0&&onDisk('public/clay-flags/quiz')%flags===0&&onDisk('public/quiz-flags')>=flags&&onDisk('public/clay-flags/quiz')===onDisk('public/quiz-flags'),'the flag folders hold whole sets only',`${flags} flags, ${onDisk('public/quiz-flags')} and ${onDisk('public/clay-flags/quiz')} opaque files on disk`);
}
const daily=['country-draft','geo-wordle','size-up','flag-mixer','pinpoint','flag-quiz','higher-or-lower','stat-guesser','blind-pick'];
for (const width of [320,390]) {
const context=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce'});
const page=await context.newPage();
for(const slug of [...daily,'speed-flags','capital-quiz']){
  const route=`/games/${slug}/play?mode=${daily.includes(slug)?'daily':'practice'}`;
  const response=await page.goto(base+route,{waitUntil:'networkidle'});await settled(page);
  check(response?.status()===200,`${slug} play HTTP @${width}`);
  check(!await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),`${slug} play fits phone @${width}`);
  await page.screenshot({path:path.join(out,`${slug}-${width}.png`),animations:'disabled'});
  if(daily.includes(slug)&&width===390){
    await page.emulateMedia({colorScheme:'light'});await settled(page);
    const light=await page.screenshot({animations:'disabled'});
    await page.emulateMedia({colorScheme:'dark'});await settled(page);
    const dark=await page.screenshot({animations:'disabled'});
    check(light.equals(dark),slug+' single theme');
  }
}
await context.close();
}
const noJs=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});
const plain=await noJs.newPage();
// Seven games play without JavaScript through native forms. The others say that they need it and name the seven:
// a map to tap (Pinpoint) or a clock that runs (the Flag Quiz sprint since 25 November 2026, Speed Flags).
const FORMS=['country-draft','geo-wordle','size-up','flag-mixer','higher-or-lower','stat-guesser','blind-pick'],NEEDS=['flag-quiz','pinpoint','speed-flags'];
for(const slug of [...FORMS,...NEEDS]){
  await plain.goto(`${base}/games/${slug}/play?mode=practice`,{waitUntil:'networkidle'});
  const controls=plain.locator('.no-script-controls');
  if(NEEDS.includes(slug)){
    // A daily says it in the place of its controls, a drill in a line of its own.
    const drill=slug==='speed-flags';
    if(!drill)check(await controls.isVisible(),slug+' no-JS controls visible');
    const notice=drill?plain.locator('noscript p'):controls;
    const said=(await plain.locator('body').innerText()).replace(/\s+/g,' ');
    check(await notice.count()===1&&await controls.locator('form,button,input,select').count()===0,slug+' offers no form it cannot honour without JS');
    check(said.includes('needs JavaScript')&&['Country Draft','GeoWordle','Higher or Lower','Stat Guesser','Flag Mixer','Size Up','Blind Pick'].every(title=>said.includes(title)),slug+' says that it needs JS and names the seven games that do not',said.slice(0,200));
    continue;
  }
  check(await controls.isVisible(),slug+' no-JS controls visible');
  check(await controls.locator('form[action]').count()>0,slug+' no-JS server form');
  check(await controls.locator('form[action] button').count()>0,slug+' no-JS form has a button to press');
  if(slug==='country-draft'&&!readOnly){
    await controls.locator('form button').first().click();
    await plain.waitForLoadState('networkidle');
    check(await plain.locator('.no-script-controls').getByText('Seat',{exact:false}).count()>0,'Draft no-JS practice resumes chosen country');
  }
}
await noJs.close();
writeFileSync(path.join(out,'report.json'),JSON.stringify({checks,failures,results},null,2)+'\n');
console.log(`check-render: ${checks} checks, ${failures} failures`);
await Promise.race([browser.close(),new Promise(resolve=>setTimeout(resolve,5000))]);
process.exit(failures?1:0);
