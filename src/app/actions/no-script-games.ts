'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { readRunTicket } from '@/server/anonymous-identity';
import { commitDraftSession } from './draft-session';
import { commitGeoWordleSession } from './geography-session';
import { commitBlindSession } from './blind-session';
import { commitQuickSession } from './quick-session';
import { commitFlagMixerSession, commitSizeUpSession } from './estimate-session';
import { publishAnonymousRun } from './anonymous-games';
import { resolveGuess } from '@/lib/game-logic/geo-wordle/input';
import { mixFromHex } from '@/lib/game-logic/flag-mixer/colour';
import { SLIDER_STEPS } from '@/lib/game-logic/size-up/rules';
import type { PoolIdx, SeatIdx } from '@/lib/game-logic/country-draft/types';
import { isLocale, localePath, type Locale, type Localized } from '@/i18n/locale';
import { gameHref } from '@/lib/game-href';

/** One sentence for the next page: why nothing moved, or that the name was taken. */
interface Notes { empty: string; unknown: string; again: string; named: string }
const NOTES: Localized<Notes> = {
  en: { empty: 'Type a country first.', unknown: 'That is not a country in this game. Pick a name from the list.', again: 'You have guessed that country already.', named: 'Your name is on the leaderboard.' },
  de: { empty: 'Gib zuerst ein Land ein.', unknown: 'Das ist kein Land in diesem Spiel. Wähl einen Namen aus der Liste.', again: 'Dieses Land hast du schon geraten.', named: 'Dein Name steht auf der Bestenliste.' },
};

/** What a commit answers, as far as a page without scripts needs it. */
interface Answer { success: boolean; error?: string }

/** The form answers with a new page, so its sentence travels in a cookie: for this game only, and gone with the next move. */
async function leaveNote(slug: string, note: string | undefined): Promise<void> {
  const jar = await cookies();
  if (note) jar.set('cv_nojs_note', `${slug}|${note.slice(0, 200)}`, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 });
  else if (jar.get('cv_nojs_note')) jar.delete('cv_nojs_note');
}

function poolIndex(value: FormDataEntryValue|null):PoolIdx|null { return value==='0'?0:value==='1'?1:value==='2'?2:null; }
function seatIndex(value:FormDataEntryValue|null):SeatIdx|null { return value==='0'?0:value==='1'?1:value==='2'?2:value==='3'?3:value==='4'?4:null; }

/** One move of a game played with plain forms. The page that follows shows the board as the server holds it, and a sentence when the move did not count. */
export async function noScriptMove(token:string,revision:number,language:Locale,form:FormData):Promise<void> {
  const ticket=readRunTicket(token),locale=isLocale(language)?language:'en';
  if(!ticket)redirect(localePath(locale,'/'));
  const kind=form.get('move'),words=NOTES[locale],session={sessionToken:token,revision,locale};
  let answer:Answer|undefined,note:string|undefined;
  if(ticket.slug==='country-draft') {
    const c=poolIndex(form.get('country')),i=poolIndex(form.get('person')),s=seatIndex(form.get('seat'));
    if(kind==='open'&&c!==null)answer=await commitDraftSession({...session,action:{t:'open',c}});
    else if(kind==='appoint'&&i!==null&&s!==null)answer=await commitDraftSession({...session,action:{t:'appoint',i,s}});
    else if(kind==='next')answer=await commitDraftSession({...session,action:{t:'next'}});
  } else if(ticket.slug==='geo-wordle') {
    const name=form.get('country');
    const country=typeof name==='string'&&kind!=='clue'?resolveGuess(name):null;
    if(country) {
      const played=await commitGeoWordleSession({...session,action:{t:'guess',iso3:country.iso3}});
      answer=played;
      if(!played.success&&played.revision===revision&&played.view.guesses.some(guess=>guess.iso3===country.iso3))note=words.again;
    }
    else if(kind==='clue')answer=await commitGeoWordleSession({...session,action:{t:'clue'}});
    else note=typeof name==='string'&&name.trim()?words.unknown:words.empty;
  } else if(ticket.slug==='blind-pick') {
    const slot=form.get('slot');
    if(kind==='seen')answer=await commitBlindSession({...session,action:{t:'seen'}});
    else if(kind==='undo')answer=await commitBlindSession({...session,action:{t:'undo'}});
    else if(typeof slot==='string'&&/^[0-7]$/.test(slot))answer=await commitBlindSession({...session,action:{t:'place',s:Number(slot)}});
  } else if(ticket.slug==='higher-or-lower'||ticket.slug==='flag-quiz'||ticket.slug==='stat-guesser') {
    const choice=form.get('choice');
    if(kind==='next')answer=await commitQuickSession({...session,action:{t:'next'}});
    else if(ticket.slug==='higher-or-lower'&&(choice==='higher'||choice==='lower'))answer=await commitQuickSession({...session,action:{t:'guess',c:choice}});
    else if(ticket.slug==='flag-quiz'&&typeof choice==='string'&&/^[0-3]$/.test(choice))answer=await commitQuickSession({...session,action:{t:'answer',i:Number(choice)}});
    else if(ticket.slug==='stat-guesser') {
      const value=Number(form.get('index'));
      if(Number.isInteger(value)&&value>=0&&value<=10000)answer=await commitQuickSession({...session,action:{t:'lock',i:value}});
    }
  } else if(ticket.slug==='flag-mixer') {
    // The browser's colour picker answers #rrggbb; it is rounded to the slider grid, and the reveal shows what was locked.
    const mix=mixFromHex(form.get('mix'));
    if(kind==='next')answer=await commitFlagMixerSession({...session,action:{t:'next'}});
    else if(mix)answer=await commitFlagMixerSession({...session,action:{t:'lock',h:mix.h,s:mix.s,l:mix.l}});
  } else if(ticket.slug==='size-up') {
    // The field is tested as text first: Number(null) and Number('') are both 0, and a post without the field would lock the opening size.
    const raw=form.get('step');
    const step=typeof raw==='string'&&/^-?\d{1,3}$/.test(raw)?Number(raw):NaN;
    if(kind==='next')answer=await commitSizeUpSession({...session,action:{t:'next'}});
    else if(Number.isInteger(step)&&step>=-SLIDER_STEPS&&step<=SLIDER_STEPS)answer=await commitSizeUpSession({...session,action:{t:'lock',s:step}});
  }
  await leaveNote(ticket.slug,note??(answer&&!answer.success?answer.error:undefined));
  if(ticket.mode==='practice') {
    (await cookies()).set(`cv_nojs_${ticket.slug}`,token,{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',path:'/',maxAge:3600});
  }
  redirect(localePath(locale,ticket.mode==='practice'?`/games/${ticket.slug}/play?mode=practice&resume=1`:gameHref(ticket.slug)));
}

export async function noScriptPublish(runId:number,slug:string,language:Locale,form:FormData):Promise<void> {
  const name=form.get('name'),locale=isLocale(language)?language:'en';
  if(typeof name==='string') {
    const published=await publishAnonymousRun(runId,name,undefined,locale);
    await leaveNote(slug,published.success?NOTES[locale].named:published.error);
  }
  redirect(localePath(locale,gameHref(slug)));
}
