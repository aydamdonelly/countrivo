import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo/page-metadata';
import { UrbanGeography } from '@/features/seo/urban-geography';

export const metadata: Metadata = buildPageMetadata({
  path: '/practice/urban-geography',
  title: 'Urban Population Quiz: How Urban Is the World?',
  description: 'Compare urban population shares, reveal two country examples and play five questions on a ruler. Free geography practice with dated World Bank data.',
  ogTitle: 'How urban is the world?',
  ogDescription: 'Japan or Brazil? Nigeria or India? Compare urban shares, then test your sense of scale.',
  image: 'own',
});

export default function UrbanPracticePage() {
  return <UrbanGeography />;
}
