import type { Metadata } from 'next';
import { ArchivePage } from '@/features/seo/archive-page';
import { getDailyGames } from '@/lib/data/registry';
import { buildPageMetadata } from '@/lib/seo/page-metadata';
export const dynamic='force-dynamic';
export const metadata: Metadata=buildPageMetadata({
  path:'/archive',
  locale:'de',
  title:'Archiv: vergangene Geografie-Spiele',
  description:`Das Countrivo-Archiv: Spiel die vergangenen Tage aller ${getDailyGames().length} täglichen Geografie-Spiele nach. Jedes Spiel bleibt, wie es war. Kostenlos, ohne Wertung, ohne Konto.`,
  image:'site',
});
interface Props { searchParams:Promise<{day?:string|string[];month?:string|string[]}> }
export default async function Archive({searchParams}: Props){
  const {day,month}=await searchParams;
  return <ArchivePage locale="de" day={typeof day==='string'?day:undefined} month={typeof month==='string'?month:undefined} />;
}
