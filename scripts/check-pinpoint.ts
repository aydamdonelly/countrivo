import assert from 'node:assert/strict';
import {geography,centroids,sovereignIso3,countries} from '../src/lib/data/loader';
import {mulberry32} from '../src/lib/seeded-random';
import {distanceToCountry,greatCircleKm,borderDistanceKm} from '../src/lib/game-logic/geography';
import {createPinpoint,pinpointView,pinpointPoints,dropPin,nextPinpoint} from '../src/lib/game-logic/pinpoint/engine';
import {gameModule,type PinpointAction} from '../src/games/pinpoint/module';
import {codec} from '../src/games/pinpoint/codec';
import {landBox,pathBox} from '../src/games/_shared/map-view';
import {mapCountryPaths} from '../src/lib/data/map-country-paths';
import {projectPoint} from '../src/lib/game-logic/map-projection';
const paris={lat:48.8566,lng:2.3522};
assert.equal(distanceToCountry(paris,'FRA')?.inside,true,'Paris lies in France');
assert.equal(distanceToCountry(paris,'FRA')?.km,0,'inside score uses zero border distance');
assert.equal(distanceToCountry({lat:35.68,lng:139.76},'JPN')?.inside,true,'Tokyo lies in Japan');
assert.equal(distanceToCountry({lat:0,lng:0},'JPN')?.inside,false,'ocean point is not inside Japan');
assert.equal(Math.round(greatCircleKm({lat:0,lng:179},{lat:0,lng:-179})),222,'shortest antimeridian distance');
assert.equal(pinpointPoints(25,99),200,'within 25km gets full points regardless of crowding');
assert.equal(pinpointPoints(2000,0),57,'ocean distance penalty cannot award 170');
assert.equal(pinpointPoints(50,7),0,'countries passed penalty reaches zero');
assert.equal(pinpointPoints(3000,0),0,'3000km gets no points');
const bangladeshBhutan=borderDistanceKm("BGD","BTN");assert(bangladeshBhutan!==null&&bangladeshBhutan>=40&&bangladeshBhutan<=60,"Bangladesh and Bhutan are about 50 km apart at their nearest borders");
for(let seed=0;seed<30;seed++){
 let state=createPinpoint(mulberry32(seed));const original=state;
 assert.deepEqual(state,createPinpoint(mulberry32(seed)),'seeded board deterministic');
 assert.equal(new Set(state.countries.map(c=>c.iso3)).size,5,'five distinct countries');
 assert(new Set(state.countries.slice(0,3).map(c=>countries.find(p=>p.iso3===c.iso3)?.region)).size>=3,'early targets span three regions');
 const view=pinpointView(state);
 assert.equal(view.current,null,'no target polygon before drop');assert.equal(view.results.length,0,'no future answers before drop');
 assert(!('countries' in view),'future names are not in the public view');
 assert.equal(view.nextView,undefined,'no later target before committing the current pin');
 assert.equal(dropPin(state,91,0),state,'invalid latitude rejected');
 const log:PinpointAction[]=[];
 for(let round=0;round<5;round++){
  const target=state.countries[state.round],centre=centroids[target.iso3];
  assert(centre&&geography.countries[target.iso3]&&sovereignIso3.includes(target.iso3));
  const action:PinpointAction={t:'drop',lat:Math.round(centre[0]*10000)/10000,lng:Math.round(centre[1]*10000)/10000};
  log.push(action);state=gameModule.reduce(state,action);
  assert.equal(state.phase,'reveal');assert.equal(gameModule.progress(state).current,null,'answered round does not stay marked current');assert(pinpointView(state).current?.path,'committed reveal includes only that country');
  assert.equal(state.results.at(-1)?.points,(state.results.at(-1)?.basePoints??0)*(round===4?2:1),'round five alone doubles');
  assert.equal(gameModule.reduce(state,action),state,'committed pin cannot be changed');
  const reveal=pinpointView(state),preview=reveal.nextView;
  if(round<4){
   assert(preview&&preview.phase==='placing'&&preview.round===round+1,'only the immediate next named target can be previewed');
   assert.equal(preview.current,null,'next target polygon and nearest point stay hidden');
   assert.equal(preview.nextView,undefined,'preview cannot expose further rounds');
   assert.deepEqual(preview.results,[],'preview carries no result at all: the board reads the committed rounds from the confirmed view, so no outline is sent twice');
   assert.equal(preview.score,reveal.score,'preview cannot change the confirmed score');
   assert.deepEqual({...preview,results:reveal.results.map(r=>r.iso3)},{...pinpointView(nextPinpoint(state),'en',false),results:pinpointView(nextPinpoint(state),'en',false).results.map(r=>r.iso3)},'preview equals canonical public next projection, without its results');
  }else assert.equal(preview,undefined,'final result is never previewed before saving');
  log.push({t:'next'});state=nextPinpoint(state);
 }
 assert.equal(state.phase,'finished');assert(gameModule.done(state));assert(state.score>=0&&state.score<=1200);
 const replay=codec.dec(codec.enc(log)).reduce(gameModule.reduce,original);
 assert.deepEqual(replay,state,'codec replay keeps scoring and all five pins');
 const payload=gameModule.payload(state,{mode:'daily',dateKey:'2026-10-13',startedAt:'2026-10-13T12:00:00Z'});
 assert.equal(payload.scoreRaw,state.results.reduce((n,r)=>n+r.points,0));assert.equal(payload.scoreMax,1200);
}
assert.throws(()=>codec.dec('dNaN,1;'));assert.throws(()=>codec.dec('d910000,0;'));assert.throws(()=>codec.dec('d0,0'));
// The table redesign (23 December 2026): what a reveal carries, and that an open round carries none of it.
{
 let state=createPinpoint(mulberry32(3));const target=state.countries[0].iso3,c=centroids[target];
 const open=pinpointView(state,'de');
 assert.deepEqual(Object.keys(open.country).sort(),['iso2','iso3','name'],'an open round names its country and shows its flag, nothing else');
 assert.equal(open.results.length,0);assert.equal(open.current,null);
 state=dropPin(state,Math.max(-60,Math.min(80,c[0]-14)),c[1]>0?c[1]-22:c[1]+22);
 const stored=state.results[0],shown=pinpointView(state,'en').current,german=pinpointView(state,'de').current;
 assert(shown&&german);assert((stored.nearer??[]).length<=6,'a round remembers at most six nearer countries');
 assert.equal((stored.nearer??[]).length,Math.min(6,stored.away),'and as many as there were, up to six');
 assert(!(stored.nearer??[]).includes(target),'the target is never nearer than itself');
 assert.equal(shown.nearer.length,shown.cost>0?(stored.nearer??[]).length:0,'the nearer countries are shown only when they cost points');
 assert.equal(shown.points,stored.points);assert(shown.cost>=0&&shown.cost<=170);
 assert(shown.source&&shown.story&&shown.source.text.startsWith(shown.story),'a reveal tells the first sentence of the story it has in full');
 assert.notEqual(german.where,shown.where,'the place is told in the reader\'s language');
 const next=nextPinpoint(state),after=pinpointView(next);
 assert(after.results[0].path.length<=shown.path.length,'a round that is over keeps the light outline');
}
// After a pin the map frames the land one means by a country, with the piece the pin was measured to: 720 units are the world.
{
 const wide=(iso3:string,lat:number,lng:number)=>{const box=landBox(mapCountryPaths[iso3],projectPoint({lat,lng}));assert(box,`${iso3} has a box`);return box.maxX-box.minX;};
 for(const [iso3,lat,lng,most] of [['FRA',43.3,5.4,40],['NLD',52.4,4.9,14],['NZL',-41.3,174.8,30],['USA',40.7,-74,120],['ESP',40.4,-3.7,32],['PRT',38.7,-9.1,24]] as const)
  assert(wide(iso3,lat,lng)<=most,`${iso3} is framed by its main land, not by its far islands (${wide(iso3,lat,lng).toFixed(0)} units)`);
 const guiana=landBox(mapCountryPaths.FRA,projectPoint({lat:4,lng:-53})),europe=projectPoint({lat:46,lng:2});
 assert(guiana&&guiana.minX<projectPoint({lat:4,lng:-52}).x&&guiana.maxX>europe.x,'a pin beside French Guiana frames that piece and the main land');
 for(const iso3 of Object.keys(mapCountryPaths)){const all=pathBox(mapCountryPaths[iso3]),c=centroids[iso3];if(!all||!c)continue;const box=landBox(mapCountryPaths[iso3],projectPoint({lat:c[0],lng:c[1]}));assert(box&&box.minX>=all.minX&&box.maxX<=all.maxX&&box.minY>=all.minY&&box.maxY<=all.maxY,`${iso3}: the box lies inside the outline's own box`);}
}
console.log("check-pinpoint: geometry, secrecy, scoring and codec checks passed across 30 deterministic five-round boards");
