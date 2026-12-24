import type { Metadata } from 'next';
import { readFeedbackBoard } from '@/server/feedback-board';
import { FeedbackBoard } from '@/features/feedback/feedback-board';
import { PageMain } from '@/ui/page-main';
import { SiteFoot } from '@/ui/site-foot';
import { buildPageMetadata } from '@/lib/seo/page-metadata';

// A list of anonymous visitor ideas is no page for a search result: noindex, follow (24 December 2026).
export const metadata: Metadata = buildPageMetadata({ path: '/feedback', locale: 'de', title: 'Feedback der Community', description: 'Teil anonym eine Idee und stimm darüber ab, was Countrivo als Nächstes besser machen soll.', image: 'site', noindex: true });

export default async function FeedbackPage() {
  return <><PageMain><FeedbackBoard initial={await readFeedbackBoard()}/></PageMain><SiteFoot feedback={false}/></>;
}
