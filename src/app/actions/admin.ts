'use server';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath, updateTag } from 'next/cache';
import { gameDatabase, signValue } from '@/server/anonymous-identity';
import { requireAdminSession } from '@/server/admin-session';
import { getTodayDateKey } from '@/lib/daily-seed';
import { EDITION_TAG, revalidateEdition } from '@/server/edition';
import { BOARDS_TAG } from '@/server/boards';
import { invalidateAnonymousLeaderboards } from '@/server/anonymous-runs';
export async function openAdmin(form:FormData):Promise<void>{
  const given=form.get('secret'),expected=process.env.COUNTRIVO_ADMIN_SECRET;
  if(typeof given!=='string'||!expected||expected.length<32)redirect('/admin?denied=1');
  const hash=(value:string)=>createHash('sha256').update(value).digest();
  if(!timingSafeEqual(hash(given),hash(expected)))redirect('/admin?denied=1');
  (await cookies()).set('cv_admin',signValue(`admin|${Date.now()+43200000}`),{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/admin',maxAge:43200});
  redirect('/admin');
}
export async function closeAdmin():Promise<void>{(await cookies()).delete('cv_admin');redirect('/admin');}
export async function setFeedbackVisibility(form:FormData):Promise<void>{
  await requireAdminSession();
  const id=Number(form.get('id')),visibility=form.get('hidden');
  if(!Number.isSafeInteger(id)||id<1||(visibility!=='0'&&visibility!=='1'))return;
  const hidden=visibility==='1';
  const {error}=await gameDatabase().from('countrivo_site_feedback').update({moderation_hidden:hidden}).eq('id',id).not('public_message','is',null);
  if(error)throw new Error(error.message.includes('publisher_banned')?'Unblock this author before restoring a post.':error.message.includes('feedback_content_rejected')?'This post contains language that cannot be published.':'Could not update this feedback');
  revalidatePath('/admin');revalidatePath('/feedback');
}
export async function resolveFeedbackReports(form:FormData):Promise<void>{
  await requireAdminSession();
  const id=Number(form.get('id'));
  if(!Number.isSafeInteger(id)||id<1)return;
  const {error}=await gameDatabase().from('countrivo_feedback_reports').update({resolved_at:new Date().toISOString()}).eq('feedback_id',id).is('resolved_at',null);
  if(error)throw new Error('Could not resolve these reports');
  revalidatePath('/admin');
}
export async function setFeedbackAuthorBan(form:FormData):Promise<void>{
  await requireAdminSession();
  const id=Number(form.get('id')),banned=form.get('banned');
  if(!Number.isSafeInteger(id)||id<1||(banned!=='0'&&banned!=='1'))return;
  const {error}=await gameDatabase().rpc('countrivo_set_feedback_author_ban',{p_feedback:id,p_banned:banned==='1'});
  if(error)throw new Error('Could not update this author');
  invalidateAnonymousLeaderboards();
  revalidatePath('/admin');revalidatePath('/feedback');revalidatePath('/leaderboard');
}
export async function setNameVisibility(form:FormData):Promise<void>{
  await requireAdminSession();
  const id=Number(form.get('id')),hidden=form.get('hidden')==='1';
  if(!Number.isInteger(id)||id<1)return;
  const db=gameDatabase();
  if(!hidden){
    const {data:run}=await db.from('countrivo_runs').select('device_id').eq('id',id).maybeSingle<{device_id:string}>();
    if(!run)return;
    const {data:ban}=await db.from('countrivo_publisher_bans').select('device_id').eq('device_id',run.device_id).maybeSingle();
    if(ban)throw new Error('This publisher is blocked. Its names remain hidden.');
  }
  const {error}=await db.from('countrivo_runs').update({moderation_hidden:hidden}).eq('id',id);
  if(error)throw new Error('Could not update this name');
  invalidateAnonymousLeaderboards();
  revalidatePath('/admin');revalidatePath('/leaderboard');
}
export async function banNamePublisher(form:FormData):Promise<void>{
  await requireAdminSession();
  const id=Number(form.get('id'));
  if(!Number.isSafeInteger(id)||id<1)return;
  const {error}=await gameDatabase().rpc('countrivo_ban_publisher',{p_run_id:id});
  if(error)throw new Error('Could not block this publisher');
  invalidateAnonymousLeaderboards();
  revalidatePath('/admin');revalidatePath('/leaderboard');
}
export async function unbanNamePublisher(form:FormData):Promise<void>{
  await requireAdminSession();
  const id=Number(form.get('id'));
  if(!Number.isSafeInteger(id)||id<1)return;
  const db=gameDatabase();
  const {data:run,error:readError}=await db.from('countrivo_runs').select('device_id').eq('id',id).maybeSingle<{device_id:string}>();
  if(readError||!run)throw new Error('Could not find this publisher');
  const {error}=await db.from('countrivo_publisher_bans').delete().eq('device_id',run.device_id);
  if(error)throw new Error('Could not unblock this publisher');
  revalidatePath('/admin');
}
export async function prepareTomorrowBoards():Promise<void>{
  await requireAdminSession();
  const next=new Date(`${getTodayDateKey()}T12:00:00Z`);next.setUTCDate(next.getUTCDate()+1);
  const day=next.toISOString().slice(0,10);
  const {error}=await gameDatabase().from('countrivo_config').upsert({key:`edition:${day}`,value:randomBytes(12).toString('hex')},{onConflict:'key'});
  if(error)throw new Error('Could not prepare tomorrow’s boards');
  revalidateEdition();revalidatePath('/admin');
}
/**
 * Rerolls all seven daily boards for the current Berlin day. Today's runs stay saved under the
 * previous edition; the live leaderboards and lockouts start again on the new edition.
 */
export async function rerollTodayBoards(form:FormData):Promise<void>{
  await requireAdminSession();
  if(form.get('confirm')!=='today')redirect('/admin?reroll=unconfirmed');
  const day=getTodayDateKey();
  const {error}=await gameDatabase().from('countrivo_config').upsert({key:`edition:${day}`,value:randomBytes(12).toString('hex')},{onConflict:'key'});
  if(error)throw new Error('Could not reset today’s boards');
  updateTag(EDITION_TAG);updateTag(BOARDS_TAG);invalidateAnonymousLeaderboards();
  revalidatePath('/','layout');
  redirect('/admin?reroll=done');
}
/** Historical callers now receive a safe error instead of wiping live scores. */
export async function rerollDailyAction():Promise<{success:boolean;error:string}>{await requireAdminSession();return{success:false,error:'Use the admin page to prepare tomorrow’s boards.'};}
