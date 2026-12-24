import {countryBriefs} from '@/lib/data/briefs';
import {capitalsAccepted} from '@/lib/data/capitals-accepted';
import {sovereignIso3} from '@/lib/data/sovereign';
import {seededShuffle} from '@/lib/seeded-random';

export function capitalIsAccepted(accepted:readonly string[],choice:string):boolean {
  const normalize=(city:string)=>city.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLowerCase();
  return accepted.some(city=>normalize(city)===normalize(choice));
}

/** Every accepted city shown in a multi-capital question stays correct. */
export function capitalBonusChoices(accepted:readonly string[],rng:()=>number,spell:(city:string)=>string=city=>city):string[] {
  if(!accepted.length)return [];
  const correct=[...new Set(accepted)].slice(0,3);
  // The accepted cities arrive in the reader's language; the other cities are spelled the same way before they are compared.
  const distractors=[...new Set(countryBriefs.filter(country=>sovereignIso3.includes(country.iso3)&&(capitalsAccepted[country.iso3]?.length??0)>0)
    .map(country=>spell(country.capital)).filter(city=>city&&!accepted.includes(city)))];
  return seededShuffle([...correct,...seededShuffle(distractors,rng).slice(0,4-correct.length)],rng);
}
