import type { Metadata, ResolvingMetadata } from 'next';
import { notFound } from 'next/navigation';
import { getGameBySlug } from '@/lib/data/games';
import { gamePresentation } from '@/content/table';
import { ArchivePage } from '@/features/seo/archive-page';
import { buildPageMetadata } from '@/lib/seo/page-metadata';
export const dynamic='force-dynamic';
interface Props { params:Promise<{slug:string}>; searchParams:Promise<{day?:string|string[];month?:string|string[]}> }
export async function generateMetadata({params}: Props, parent: ResolvingMetadata): Promise<Metadata> {
  const {slug}=await params;
  const game=getGameBySlug(slug)?.availableModes.includes('daily') ? gamePresentation(slug,'de') : undefined;
  if(!game)return {};
  // The game's card belongs to the parent segment; an openGraph block of our own would drop it.
  const inherited=(await parent).openGraph?.images ?? [];
  return buildPageMetadata({
    path:`/games/${slug}/archive`,
    locale:'de',
    title:`${game.title}: Archiv`,
    description:`Das Archiv von ${game.title}: Spiel vergangene Tage nach, einen nach dem anderen. Jedes Spiel bleibt, wie es war. Kostenlos, ohne Wertung, ohne Konto.`,
    image:inherited.length ? {inherited} : 'site',
  });
}
export default async function Archive({params,searchParams}: Props) {
  const [{slug},{day,month}]=await Promise.all([params,searchParams]);
  if(!getGameBySlug(slug)?.availableModes.includes('daily'))notFound();
  return <ArchivePage slug={slug} locale="de" day={typeof day==='string'?day:undefined} month={typeof month==='string'?month:undefined} />;
}
