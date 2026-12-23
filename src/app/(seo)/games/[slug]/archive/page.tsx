import type { Metadata, ResolvingMetadata } from 'next';
import { notFound } from 'next/navigation';
import { getGameBySlug } from '@/lib/data/games';
import { ArchivePage } from '@/features/seo/archive-page';
import { buildPageMetadata } from '@/lib/seo/page-metadata';
export const dynamic='force-dynamic';
export async function generateMetadata({params}: {params:Promise<{slug:string}>}, parent: ResolvingMetadata): Promise<Metadata> {
  const {slug}=await params;
  const game=getGameBySlug(slug);
  if(!game?.availableModes.includes('daily'))return {};
  // The game's card belongs to the parent segment; an openGraph block of our own would drop it.
  const inherited=(await parent).openGraph?.images ?? [];
  return buildPageMetadata({
    path:`/games/${slug}/archive`,
    title:`Past ${game.title} boards`,
    description:`The ${game.title} archive: replay past daily ${game.title} boards, day by day. Every board stays as it was played. Free, never ranked, no account.`,
    image:inherited.length ? {inherited} : 'site',
  });
}
export default async function Archive({params}: {params:Promise<{slug:string}>}) {const {slug}=await params;if(!getGameBySlug(slug)?.availableModes.includes('daily'))notFound();return <ArchivePage slug={slug} />;}
