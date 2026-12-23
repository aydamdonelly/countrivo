import type { Metadata } from 'next';
import { readFeedbackBoard } from '@/server/feedback-board';
import { FeedbackBoard } from '@/features/feedback/feedback-board';
import { SiteFoot } from '@/ui/site-foot';
import { buildPageMetadata } from '@/lib/seo/page-metadata';

export const metadata: Metadata = buildPageMetadata({ path: '/feedback', title: 'Community feedback', description: 'Share an anonymous idea and vote on what Countrivo should improve next.', image: 'site' });

export default async function FeedbackPage() {
  return <><FeedbackBoard initial={await readFeedbackBoard()}/><SiteFoot feedback={false}/></>;
}
