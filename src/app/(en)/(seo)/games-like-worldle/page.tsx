import type { Metadata } from 'next';
import { COMPARED_COUNT_WORD, GamesLikeWorldle } from '@/features/seo/games-like-worldle';
import { buildTopicMetadata } from '@/lib/seo/page-metadata';

export const metadata: Metadata = buildTopicMetadata({
  path: '/games-like-worldle',
  title: 'Games Like Worldle: Globle, Travle, Seterra Compared | Countrivo',
  description: 'Games like Worldle compared: Globle, Travle, Seterra and Countrivo’s GeoWordle, Pinpoint and Size Up. Daily or unlimited, account, platform.',
  ogTitle: `Games like Worldle: ${COMPARED_COUNT_WORD} geography games compared`,
  image: 'own',
});

export default function GamesLikeWorldlePage() {
  return <GamesLikeWorldle />;
}
