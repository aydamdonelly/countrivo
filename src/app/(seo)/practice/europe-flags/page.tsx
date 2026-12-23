import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/seo/page-metadata';
import { EuropeFlags } from '@/features/seo/europe-flags';

export const metadata: Metadata = buildPageMetadata({
  path: '/practice/europe-flags',
  title: 'Europe Flag Quiz: Practise the Flags of Europe',
  description: 'Practise European flags in ten questions with four European country names per flag. Free unlimited rounds, answer feedback and no account.',
  ogTitle: 'Flags of Europe: ten flags, four names each',
  ogDescription: 'Free European flag practice. New rounds whenever you like, no account.',
  image: 'own',
});

export default function EuropeFlagPracticePage() {
  return <EuropeFlags />;
}
