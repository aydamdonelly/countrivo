import { countries, capitalsAccepted, centroids, geography, inGameGuesses, sovereignIso3 } from "@/lib/data/loader";
import { countryStories } from "@/lib/data/country-stories";
import { mapCountryPaths } from "@/lib/data/map-country-paths";
import {CAPITAL_OVERRIDES} from '@/content/capitals';
import { capitalName } from "@/i18n/capitals";
import { countryName } from "@/i18n/countries";
import { englishCountry } from "@/i18n/english";
import { germanCountry, isPluralCountry, sentenceStart } from "@/i18n/german";
import type { Locale } from "@/i18n/locale";
import { inRegion, regionName } from "@/i18n/regions";
import { getStatValue } from "@/lib/data/ranks";
import { borderDistanceKm, nearestPartBox, type MapBox } from "@/lib/game-logic/geography";
import { seededPick } from "@/lib/seeded-random";
import type { Country } from "@/types/country";

export { resolveGuess } from "./input";

export const MAX_GUESSES = 6;

/**
 * Proximity bands, cut by great-circle distance rather than by percentage.
 * The board colours the band, not the raw number, so the cuts have to land on
 * distances a player can actually reason about: a neighbour, a region, a
 * continent, the other side of the world.
 */
export type GeoBand = "hit" | "burning" | "hot" | "warm" | "cool" | "cold";

/** One submitted guess, fully resolved against the secret answer. */
export interface GeoGuess {
  iso3: string;
  name: string;
  iso2: string;
  distanceKm: number; // nearest-border km, or centre distance when no mapped border exists
  bearingDeg: number; // 0..360 direction FROM guess TO answer as drawn on the board map (0 if correct)
  arrow: string; // 8-way direction emoji; 🎯 when correct — share text + a11y fallback
  direction: string; // spelled-out bearing ("north-east"); "" when correct
  proximityPct: number; // 0..100, 100 when correct
  band: GeoBand;
  correct: boolean;
  distanceBasis: "borders" | "centres";
  sharedBorder?: boolean; // older saved guesses predate this explicit distinction
}

export interface GeoWordleState {
  answerIso3: string; // the secret country — never rendered until finished
  guesses: GeoGuess[];
  clueAt: number | null;
  phase: "playing" | "won" | "lost";
}

// N, NE, E, SE, S, SW, W, NW (index = round(bearing / 45) % 8)
const ARROWS = ["⬆️", "↗️", "➡️", "↘️", "⬇️", "↙️", "⬅️", "↖️"];
const DIRECTIONS = [
  "north",
  "north-east",
  "east",
  "south-east",
  "south",
  "south-west",
  "west",
  "north-west",
];
const MAX_DIST_KM = 20015; // ~half earth circumference, normalises proximity

/**
 * Upper distance bound per band, in km. Ordered nearest-first; the first entry
 * a distance fits under wins.
 */
const BANDS: ReadonlyArray<{ band: GeoBand; maxKm: number }> = [
  { band: "burning", maxKm: 500 },
  { band: "hot", maxKm: 1_500 },
  { band: "warm", maxKm: 3_000 },
  { band: "cool", maxKm: 6_000 },
  { band: "cold", maxKm: Infinity },
];

const byIso3 = new Map(countries.map((c) => [c.iso3, c]));

function toRad(d: number): number {
  return (d * Math.PI) / 180;
}
function toDeg(r: number): number {
  return (r * 180) / Math.PI;
}

/** Great-circle distance in km (haversine), R = 6371. */
function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(s)));
}

/**
 * Direction FROM a TO b as it looks on the board's flat world map, normalised to 0..360
 * (26 November 2026). The great-circle bearing it replaced sent Germany "north-east" to Palau,
 * which sits south-east of it on every map a player looks at. The board map is equirectangular
 * and does not wrap, so the arrow follows plain longitude and latitude differences.
 */
function mapBearingDeg(aLat: number, aLng: number, bLat: number, bLng: number): number {
  return (toDeg(Math.atan2(bLng - aLng, bLat - aLat)) + 360) % 360;
}

function compassIndex(bearing: number): number {
  return Math.round(bearing / 45) % 8;
}

function arrowFor(bearing: number): string {
  return ARROWS[compassIndex(bearing)];
}

function directionFor(bearing: number): string {
  return DIRECTIONS[compassIndex(bearing)];
}

/**
 * 0..100 "how warm are you" score.
 *
 * The old scale was linear over half the earth's circumference, which put a
 * guess 5,000 km off — a whole continent away — at 75% of a full bar. Nearly
 * every guess looked close and the bar barely moved, so it carried no signal.
 * Square-rooting the normalised distance spends most of the bar on the range
 * that actually decides the puzzle: 500 km reads 84%, 2,500 km reads 65%,
 * 9,000 km reads 33%.
 */
function proximityFor(distanceKm: number): number {
  const norm = Math.max(0, Math.min(1, distanceKm / MAX_DIST_KM));
  return Math.round(100 * (1 - Math.sqrt(norm)));
}

function bandFor(distanceKm: number, correct: boolean): GeoBand {
  if (correct) return "hit";
  return BANDS.find(({ maxKm }) => distanceKm < maxKm)?.band ?? "cold";
}

/** Countries usable as the secret AND as guesses (must have a centroid, removed states excluded). */
export function guessableCountries(): Country[] {
  return countries.filter((c) => inGameGuesses(c.iso3));
}

/** A country's centroid as `{ lat, lng }`, or null when it has none. */
export function centroidFor(iso3: string): { lat: number; lng: number } | null {
  const c = centroids[iso3];
  return c ? { lat: c[0], lng: c[1] } : null;
}

/** Resolve the secret country object for a state. */
export function answerCountry(state: GeoWordleState): Country | undefined {
  return byIso3.get(state.answerIso3);
}

/**
 * Countries that can be the hidden answer (26 November 2026): sovereign, mapped, and known
 * enough to find. Microstates and remote island states such as Palau, Nauru or Tuvalu stay
 * guessable but never hide: at least a million people, or a large country (Iceland, Guyana).
 */
export const ANSWER_MIN_POPULATION = 1_000_000;
export const ANSWER_LARGE_AREA_KM2 = 100_000;
export function answerPool(): Country[] {
  const sovereign = new Set(sovereignIso3);
  return guessableCountries().filter(c => {
    if (!sovereign.has(c.iso3) || !geography.countries[c.iso3]) return false;
    const population = getStatValue(c.iso3, "population") ?? 0, area = getStatValue(c.iso3, "area-km2") ?? 0;
    return population >= ANSWER_MIN_POPULATION || area >= ANSWER_LARGE_AREA_KM2;
  });
}

/**
 * Seeded, deterministic: consumes EXACTLY one seededPick draw so the same
 * getDailyRng(dateKey, edition) yields the same answer worldwide. No Math.random.
 */
export function createGeoWordle(rng: () => number): GeoWordleState {
  const pool = answerPool();
  const [answer] = seededPick(pool, 1, rng);
  return { answerIso3: answer.iso3, guesses: [], clueAt: null, phase: "playing" };
}

export function submitGuess(state: GeoWordleState, country: Country): GeoWordleState {
  if (state.phase !== "playing") return state;
  if (state.guesses.some((g) => g.iso3 === country.iso3)) return state; // ignore dup
  const answer = byIso3.get(state.answerIso3);
  const gC = centroids[country.iso3];
  const aC = answer ? centroids[answer.iso3] : undefined;
  if (!answer || !gC || !aC) return state; // defensive; both have centroids post-filter

  const correct = country.iso3 === answer.iso3;
  const touching = country.borders.includes(answer.iso3) || answer.borders.includes(country.iso3);
  const borderKm = geography.countries[country.iso3] ? (touching ? 0 : borderDistanceKm(country.iso3, answer.iso3)) : null;
  const distanceKm = correct ? 0 : borderKm ?? Math.round(haversineKm(gC[0], gC[1], aC[0], aC[1]));
  const bearing = correct ? 0 : mapBearingDeg(gC[0], gC[1], aC[0], aC[1]);
  const proximityPct = correct ? 100 : proximityFor(distanceKm);

  const guess: GeoGuess = {
    iso3: country.iso3,
    name: country.displayName,
    iso2: country.iso2,
    distanceKm,
    bearingDeg: bearing,
    arrow: correct ? "🎯" : arrowFor(bearing),
    direction: correct ? "" : directionFor(bearing),
    proximityPct,
    band: bandFor(distanceKm, correct),
    correct,
    distanceBasis: borderKm === null ? "centres" : "borders",
    sharedBorder: !correct && touching,
  };
  const guesses = [...state.guesses, guess];
  const phase: GeoWordleState["phase"] = correct
    ? "won"
    : guesses.length + (state.clueAt === null ? 0 : 1) >= MAX_GUESSES
      ? "lost"
      : "playing";
  return { ...state, guesses, phase };
}

/** Guesses used: a win uses guesses.length (1..6); a loss is recorded as 6. */
export function guessesUsed(state: GeoWordleState): number {
  return state.phase === "won" ? rowsUsed(state) : MAX_GUESSES;
}

export function rowsUsed(state:Pick<GeoWordleState,"guesses"|"clueAt">):number {return state.guesses.length + (state.clueAt === null ? 0 : 1);}
export function revealOutlineClue(state:GeoWordleState):GeoWordleState {
 if(state.phase !== "playing" || state.clueAt !== null || state.guesses.length < 2)return state;
 const used=state.guesses.length+1;
 return {...state,clueAt:state.guesses.length,phase:used>=MAX_GUESSES?"lost":"playing"};
}
export interface GeoAnswer {
 iso3:string;name:string;iso2:string;slug:string;capital:string;capitalsAccepted:readonly string[];capitalQuestion:string;capitalExplanation:string;
 capitalSourceUrl:string;capitalSourceLabel:string;borders:string[];region:string;nearestCountry:string|null;
 /** `Paraguay is in South America.`, in the reader's language. */
 where:string;
 /** The country's checked story with its source; null for a place without one. */
 story:{text:string;label:string;url:string}|null;
}
export interface GeoWordleView {
 phase:GeoWordleState["phase"];guesses:GeoGuess[];clueAt:number|null;
 clue:{path:string;viewBox:string;label:string|null}|null;answer:GeoAnswer|null;
 answerPath:string|null;guessPaths:Record<string,string>;
 /**
  * The part of the closest guess its distance was measured from, as a box on the map: what the board frames its
  * search around. It says which landmass of a scattered country counted, and nothing the row does not imply.
  */
 near:MapBox|null;
}
/** The first sentence of a story. A day ("12. September") or a short form ("St.") ends no sentence; a year does. */
export function firstSentence(text:string):string {
 // A full stop ends a sentence after a word, a year, "3100 BC", "Haas III", "4:2" or "H0H 0H0", not after "St", "3" or "J".
 // Before a number only a word of three letters counts, so that "ca. 1900" stays in one piece.
 return text.split(/(?<=(?:[\p{Ll})”"’]{2}|\d{4}|\d:\d| BC| I{2,3}|\dH\d)[.!?])\s+(?=[\p{Lu}„“"(])|(?<=\p{Ll}{3}[.!?])\s+(?=\d)/u)[0];
}
/** A country's shape on the board map: the light outline every map of the site draws, the full one for a place the light atlas lacks. */
function boardPath(iso3:string):string {return mapCountryPaths[iso3]??geography.countries[iso3]?.path??"";}
/**
 * What a player may see of a board, in their language. The state, the stored run and the snapshot keep their
 * English names; German is looked up here by ISO code. The answer, its shape and its story leave only with a
 * finished board, and a guess brings nothing but its own outline.
 */
export function geoWordleView(state:GeoWordleState,locale:Locale="en"):GeoWordleView {
 const answer=answerCountry(state),shape=geography.countries[state.answerIso3];
 let clue:GeoWordleView["clue"]=null;
 if(state.clueAt!==null&&answer){
  const atoll=new Set(["KIR","MHL","FSM","TUV","MDV","NRU","PLW"]);
  if(!shape||atoll.has(answer.iso3)){
   const area=getStatValue(answer.iso3,"area-km2");
   const size=area===null?"":locale==="de"?`, ${area<1000?"unter 1.000":area<10000?"unter 10.000":"über 10.000"} km²`:`, ${area<1000 ? "under 1,000" : area<10000 ? "under 10,000" : "over 10,000"} km²`;
   clue={path:"",viewBox:"0 0 120 120",label:`${regionName(answer.subregion || answer.region,locale)}${size}`};
  }else{
   const coordinates=[...shape.path.matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)].map(m=>({x:Number(m[1]),y:Number(m[2])}));
   const xs=coordinates.map(p=>p.x),ys=coordinates.map(p=>p.y);
   const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y,k=104/Math.max(1,w,h);
   const dx=8+(104-w*k)/2,dy=8+(104-h*k)/2;
   // A clue shows shape, never the original projected coordinates of its location.
   const path=shape.path.replace(/([ML])(-?[\d.]+),(-?[\d.]+)/g,(_token,command:string,a:string,b:string)=>`${command}${((Number(a)-x)*k+dx).toFixed(2)},${((Number(b)-y)*k+dy).toFixed(2)}`);
   clue={path,viewBox:"0 0 120 120",label:null};
  }
 }
 const revealed=state.phase !== "playing";
 let nearestCountry:string|null=null;
 if(revealed&&answer&&!answer.borders.length){
 const sovereign=new Set(sovereignIso3);const a=centroids[answer.iso3];
 if(a){let best=Infinity;for(const c of countries){const p=centroids[c.iso3];if(c.iso3===answer.iso3||!sovereign.has(c.iso3)||!p)continue;const distance=haversineKm(a[0],a[1],p[0],p[1]);if(distance<best){best=distance;nearestCountry=c.iso3;}}}
 }
 const guesses=locale==="en"?state.guesses:state.guesses.map(g=>({...g,name:countryName(locale,g.iso3,g.name)}));
 const misses=state.guesses.filter(g=>!g.correct);
 const closest=misses.length?misses.reduce((best,g)=>g.distanceKm<best.distanceKm?g:best):null;
 return {phase:state.phase,guesses,near:closest&&!revealed?nearestPartBox(closest.iso3,state.answerIso3):null,clueAt:state.clueAt,clue,answer:revealed&&answer?answerView(answer,nearestCountry,locale):null,
  answerPath:revealed?boardPath(state.answerIso3)||null:null,guessPaths:Object.fromEntries(state.guesses.map(g=>[g.iso3,boardPath(g.iso3)]))};
}
function answerView(answer:Country,nearestCountry:string|null,locale:Locale):GeoAnswer {
 const name=countryName(locale,answer.iso3,answer.displayName),override=CAPITAL_OVERRIDES[answer.iso3],story=countryStories[answer.iso3];
 const german=locale==="de";
 const capital=capitalName(locale,answer.capital),end=capital.endsWith(".")?"":".";
 const place=answer.subregion||answer.region;
 return {iso3:answer.iso3,name,iso2:answer.iso2,slug:answer.slug,capital,
  capitalsAccepted:(capitalsAccepted[answer.iso3]??[]).map(city=>capitalName(locale,city)),
  capitalQuestion:override?.words[locale].question??(german?"Welche Stadt ist die Hauptstadt?":"Pick its capital."),
  capitalExplanation:override?.words[locale].explanation??(german?`Die Hauptstadt ${germanCountry(answer.iso3,name,"of")} ist ${capital}${end}`:`The capital of ${englishCountry(answer.iso3,name)} is ${capital}${end}`),
  capitalSourceUrl:override?.sourceUrl??'/sources#countries',capitalSourceLabel:override?.sourceLabel??(german?'Länderdaten':'Country dataset'),
  borders:answer.borders,region:answer.region,nearestCountry,
  where:german?`${sentenceStart(germanCountry(answer.iso3,name,"nom"))} ${isPluralCountry(answer.iso3)?"liegen":"liegt"} ${inRegion(place,locale)}.`:`${sentenceStart(englishCountry(answer.iso3,name))} is ${inRegion(place,locale)}.`,
  story:story?{text:story.story[locale],label:story.source.label,url:story.source.url}:null};
}
