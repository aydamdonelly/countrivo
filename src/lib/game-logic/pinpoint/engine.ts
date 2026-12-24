import { centroids, countries, countryBorders, capitalsAccepted, geography, sovereignIso3 } from '@/lib/data/loader';
import {CAPITAL_OVERRIDES} from '@/content/capitals';
import { seededShuffle } from '@/lib/seeded-random';
import { distanceToCountry, type GeoPoint } from '@/lib/game-logic/geography';
import { projectPoint } from '@/lib/game-logic/map-projection';
import { getStatValue } from '@/lib/data/ranks';
import { countryStories } from '@/lib/data/country-stories';
import { mapCountryPaths } from '@/lib/data/map-country-paths';
import { firstSentence } from '@/lib/game-logic/geo-wordle/engine';
import { countryName } from '@/i18n/countries';
import { joinAnd } from '@/i18n/format';
import { englishCountry } from '@/i18n/english';
import { germanCountry, isPluralCountry, sentenceStart } from '@/i18n/german';
import type { Locale } from '@/i18n/locale';
import { inRegion } from '@/i18n/regions';
import { distancePoints, pinpointPoints } from './scoring';
export { pinpointPoints } from './scoring';

export const PINPOINT_ROUNDS = 5;
export const PINPOINT_MAX = 1200;
export interface PinpointCountry {iso3:string;name:string}
/** How many of the countries that lay nearer a pin than its target a round remembers: the seventh costs nothing more. */
export const NEARER_KEPT = 6;
export interface PinpointRoundResult {
 iso3:string;name:string;lat:number;lng:number;distanceKm:number;away:number;
 basePoints:number;points:number;inside:boolean;nearest:GeoPoint;path:string;fact:string;sourceUrl:string;
 /** The countries nearer the pin than the target, nearest first, at most NEARER_KEPT of them. */
 nearer?:string[];
}
export interface PinpointState {
 countries:PinpointCountry[];round:number;phase:'placing'|'reveal'|'finished';score:number;results:PinpointRoundResult[];
}
/** A committed round as a player sees it, in their language. Nothing in it exists before the pin is dropped. */
export interface PinpointReveal {
 iso3:string;iso2:string;name:string;lat:number;lng:number;distanceKm:number;away:number;
 basePoints:number;points:number;inside:boolean;nearest:GeoPoint;
 /** The country's outline: the exact one for the round on screen, the light one of the site's maps for the rounds before. */
 path:string;
 /** `Mongolia is in Eastern Asia, bordering Russia and China.` */
 where:string;
 /** Up to three neighbours, projected, to label around the answer on the reveal map. */
 neighbours:{name:string;x:number;y:number}[];
 /** The first sentence of the country's story, and the whole of it with its source. */
 story:string|null;
 source:{text:string;label:string;url:string}|null;
 /**
  * What the countries nearer the pin cost this round, and those countries, projected: empty when they cost nothing.
  * The round on screen brings their outlines along, so the board needs no atlas of its own; the rounds before do not.
  */
 cost:number;
 nearer:{iso3:string;x:number;y:number;path?:string}[];
}
export interface PinpointView {
 round:number;
 /** The target of the round: its name in the reader's language and its flag. Nothing here says where it is. */
 country:PinpointCountry&{iso2:string};
 phase:PinpointState['phase'];score:number;
 results:PinpointReveal[];current:PinpointReveal|null;
 /** A named next target, with no border, coordinates or uncommitted result. */
 nextView?:PinpointView;
}
const LARGE = new Set(['CAN','USA','MEX','BRA','ARG','COL','PER','CHL','VEN','BOL','DZA','AGO','EGY','ETH','ZAF','NGA','KEN','TZA','COD','SDN','MDG','MLI','NER','TCD','MRT','NAM','BWA','ZMB','MOZ','ZWE','RUS','CHN','IND','AUS','KAZ','MNG','IDN','SAU','IRN','PAK','AFG','THA','MMR','VNM','TUR','FRA','ESP','DEU','POL','UKR','SWE','FIN','NOR','GBR','NZL']);
const sovereign = new Set(sovereignIso3);
const pool = countries.filter(c=>sovereign.has(c.iso3)&&geography.countries[c.iso3]);

export function createPinpoint(rng:()=>number):PinpointState {
 const shuffled=seededShuffle(pool,rng);
 const first=shuffled.filter(c=>LARGE.has(c.iso3)).slice(0,3);
 // Region diversity is guaranteed for the first three readable targets.
 const diverse=first.slice(0,1);
 for(const c of shuffled.filter(c=>LARGE.has(c.iso3)))if(!diverse.some(p=>p.region===c.region)&&diverse.length<3)diverse.push(c);
 const chosen=diverse.length===3 ? diverse : first;
 const fourth=shuffled.find(c=>LARGE.has(c.iso3)&&!chosen.some(p=>p.iso3===c.iso3));
 if(fourth)chosen.push(fourth);
 const fifth=shuffled.find(c=>!chosen.some(p=>p.iso3===c.iso3));
 if(fifth)chosen.push(fifth);
 if(chosen.length!==PINPOINT_ROUNDS)throw new Error('Pinpoint needs five mapped countries');
 return {countries:chosen.map(c=>({iso3:c.iso3,name:c.displayName})),round:0,phase:'placing',score:0,results:[]};
}
export function dropPin(state:PinpointState,lat:number,lng:number):PinpointState {
 if(state.phase!=='placing'||!Number.isFinite(lat)||!Number.isFinite(lng)||lat< -65||lat>85||lng< -180||lng>180)return state;
 const target=state.countries[state.round],pin={lat,lng};
 const distance=distanceToCountry(pin,target.iso3),shape=geography.countries[target.iso3];
 if(!distance||!shape)return state;
 // Every country nearer the pin than the target counts for the score; the nearest few are kept to be shown.
 const others=distance.km<=25?[]:pool.flatMap(c=>{if(c.iso3===target.iso3)return [];const other=distanceToCountry(pin,c.iso3);return other&&other.km<distance.km?[{iso3:c.iso3,km:other.km}]:[];});
 const away=others.length;
 const basePoints=pinpointPoints(distance.km,away),points=basePoints*(state.round===4?2:1);
 const country=pool.find(c=>c.iso3===target.iso3);
 const capital=CAPITAL_OVERRIDES[target.iso3];
 const fact=country?`${sentenceStart(englishCountry(country.iso3,country.displayName))} is ${inRegion(country.region)}.${capital?` ${capital.explanation}`:capitalsAccepted[target.iso3]?.length?` Its recorded capital is ${country.capital}.`:''}`:target.name;
 const result:PinpointRoundResult={...target,fact,sourceUrl:capital?.sourceUrl??'/sources#countries',lat,lng,distanceKm:distance.km,away,basePoints,points,inside:distance.inside,nearest:distance.nearest,path:shape.path,
  nearer:others.sort((a,b)=>a.km-b.km).slice(0,NEARER_KEPT).map(other=>other.iso3)};
 return {...state,phase:'reveal',score:state.score+points,results:[...state.results,result]};
}
export function nextPinpoint(state:PinpointState):PinpointState {
 if(state.phase!=='reveal')return state;
 return state.round===4?{...state,phase:'finished'}:{...state,round:state.round+1,phase:'placing'};
}
const countryByIso3=new Map(countries.map(c=>[c.iso3,c]));
function centre(iso3:string):{x:number;y:number}|null {
 const point=centroids[iso3];if(!point)return null;
 const p=projectPoint({lat:point[0],lng:point[1]});
 return {x:Math.round(p.x*10)/10,y:Math.round(p.y*10)/10};
}
/**
 * A committed round for the player: where the country lies, in words and as labelled neighbours, one line of
 * its story, and the countries that lay nearer the pin. Public geography, made only after the pin.
 */
function reveal(result:PinpointRoundResult,locale:Locale,exact:boolean):PinpointReveal {
 const country=countryByIso3.get(result.iso3);
 const name=countryName(locale,result.iso3,country?.displayName??result.name);
 const borders=country?(countryBorders[result.iso3]??country.borders).flatMap(iso3=>{const c=countryByIso3.get(iso3);return c&&sovereign.has(iso3)?[c]:[];})
  .sort((a,b)=>(getStatValue(b.iso3,'area-km2')??0)-(getStatValue(a.iso3,'area-km2')??0)).slice(0,3):[];
 const place=country?.subregion||country?.region||'';
 const names=borders.map(c=>countryName(locale,c.iso3,c.displayName));
 const many=isPluralCountry(result.iso3),first=sentenceStart(locale==='de'?germanCountry(result.iso3,name,'nom'):englishCountry(result.iso3,name));
 const beside=joinAnd(borders.map((c,i)=>locale==='de'?germanCountry(c.iso3,names[i],'acc'):englishCountry(c.iso3,names[i])),locale);
 const where=locale==='de'
  ?`${first} ${many?'liegen':'liegt'} ${inRegion(place,locale)} und ${borders.length?`${many?'grenzen':'grenzt'} an ${beside}`:`${many?'haben':'hat'} keine Landgrenze`}.`
  :`${first} is ${inRegion(place,locale)}, ${borders.length===0?'with no land border':borders.length===1?`next to ${beside}`:`bordering ${beside}`}.`;
 const neighbours=borders.flatMap((c,i)=>{const p=centre(c.iso3);return p?[{name:names[i],...p}]:[];});
 const story=countryStories[result.iso3];
 const cost=result.distanceKm<=25?0:Math.max(0,distancePoints(result.distanceKm)-result.basePoints);
 return {iso3:result.iso3,iso2:country?.iso2??'',name,lat:result.lat,lng:result.lng,distanceKm:result.distanceKm,away:result.away,
  basePoints:result.basePoints,points:result.points,inside:result.inside,nearest:result.nearest,
  path:exact?result.path:mapCountryPaths[result.iso3]??result.path,where,neighbours,
  story:story?firstSentence(story.story[locale]):null,source:story?{text:story.story[locale],label:story.source.label,url:story.source.url}:null,
  cost,nearer:cost>0?(result.nearer??[]).flatMap(iso3=>{const p=centre(iso3),outline=exact?mapCountryPaths[iso3]:undefined;return p?[outline?{iso3,...p,path:outline}:{iso3,...p}]:[];}):[]};
}
/** Only the named current target and already committed reveals leave the server. */
export function pinpointView(state:PinpointState,locale:Locale='en',preview=true):PinpointView {
 const target=state.countries[state.round],last=state.results.length-1;
 // The round on screen keeps its exact outline, because the map zooms into it; a finished board shows the world.
 const results=state.results.map((result,i)=>reveal(result,locale,state.phase==='reveal'&&i===last));
 const view:PinpointView={round:state.round,country:{iso3:target.iso3,name:countryName(locale,target.iso3,target.name),iso2:countryByIso3.get(target.iso3)?.iso2??''},
  phase:state.phase,score:state.score,results,current:state.phase==='placing'?null:results.at(-1)??null};
 // The next round shows while its confirmation is out. It carries no outline twice: the board reads the rounds before from the confirmed view.
 if(preview&&state.phase==='reveal'&&state.round<4)view.nextView={...pinpointView(nextPinpoint(state),locale,false),results:[]};
 return view;
}
