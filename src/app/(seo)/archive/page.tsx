import type { Metadata } from 'next';
import { ArchivePage } from '@/features/seo/archive-page';
import { getDailyGames } from '@/lib/data/registry';
import { buildPageMetadata } from '@/lib/seo/page-metadata';
export const dynamic='force-dynamic';
export const metadata: Metadata=buildPageMetadata({
  path:'/archive',
  title:'Past geography boards',
  description:`The Countrivo archive: replay the past boards of all ${getDailyGames().length} daily geography games, day by day. Every board stays as it was played. Free, never ranked, no account.`,
  image:'site',
});
export default function Archive(){return <ArchivePage />;}
