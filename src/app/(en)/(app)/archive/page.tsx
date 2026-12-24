import type { Metadata } from 'next';
import { ArchivePage } from '@/features/seo/archive-page';
import { getDailyGames } from '@/lib/data/registry';
import { buildPageMetadata } from '@/lib/seo/page-metadata';
export const dynamic='force-dynamic';
export const metadata: Metadata=buildPageMetadata({
  path:'/archive',
  locale:'en',
  title:'Past geography boards',
  description:`The Countrivo archive: replay the past boards of all ${getDailyGames().length} daily geography games, day by day. Every board stays as it was played. Free, never ranked, no account.`,
  image:'site',
});
interface Props { searchParams:Promise<{day?:string|string[];month?:string|string[]}> }
export default async function Archive({searchParams}: Props){
  const {day,month}=await searchParams;
  return <ArchivePage locale="en" day={typeof day==='string'?day:undefined} month={typeof month==='string'?month:undefined} />;
}
