import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getGameBySlug } from '@/lib/data/games';
import { gamePresentation } from '@/content/table';
import { ArchivePage } from '@/features/seo/archive-page';
import { buildPageMetadata } from '@/lib/seo/page-metadata';
export const dynamic='force-dynamic';
interface Props { params:Promise<{slug:string}>; searchParams:Promise<{day?:string|string[];month?:string|string[]}> }
export async function generateMetadata({params}: Props): Promise<Metadata> {
  const {slug}=await params;
  const game=getGameBySlug(slug)?.availableModes.includes('daily') ? gamePresentation(slug,'en') : undefined;
  if(!game)return {};
  return buildPageMetadata({
    path:`/games/${slug}/archive`,
    locale:'en',
    title:`Past ${game.title} boards`,
    description:`The ${game.title} archive: replay past daily ${game.title} boards, day by day. Every board stays as it was played. Free, never ranked, no account.`,
    // The game's card: the opengraph-image file beside this page hands it on.
    image:'own',
  });
}
export default async function Archive({params,searchParams}: Props) {
  const [{slug},{day,month}]=await Promise.all([params,searchParams]);
  if(!getGameBySlug(slug)?.availableModes.includes('daily'))notFound();
  return <ArchivePage slug={slug} locale="en" day={typeof day==='string'?day:undefined} month={typeof month==='string'?month:undefined} />;
}
