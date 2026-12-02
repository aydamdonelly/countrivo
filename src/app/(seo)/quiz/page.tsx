import type { Metadata } from 'next';
import { publishedQuizTopics } from '@/content/quiz-topics';
import { QuizHub } from '@/features/seo/quiz-hub';
import { getTodayDateKey } from '@/lib/daily-seed';
import { buildTopicMetadata } from '@/lib/seo/page-metadata';

// A batch whose publishAfter day arrives joins the hub on the next daily regeneration.
export const revalidate = 86400;

export const metadata: Metadata = buildTopicMetadata({
  path: '/quiz',
  title: 'Geography Quizzes: Flags and Capitals by Continent, Free | Countrivo',
  description: 'Free geography quizzes: flags of the world, Africa, Asia and the Americas, and capital cities of every continent. Unlimited rounds, answer keys, no account.',
  ogTitle: 'Geography quizzes: flags and capitals by continent',
});

export default function QuizHubPage() {
  return <QuizHub topics={publishedQuizTopics(getTodayDateKey())} />;
}
