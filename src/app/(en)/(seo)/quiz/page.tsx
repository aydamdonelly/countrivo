import type { Metadata } from 'next';
import { QuizHub } from '@/features/seo/quiz-hub';
import { buildTopicMetadata } from '@/lib/seo/page-metadata';

// A batch whose publishAfter day arrives joins the hub on the next daily regeneration.
export const revalidate = 86400;

export const metadata: Metadata = buildTopicMetadata({
  path: '/quiz',
  title: 'Geography Quizzes: Flags, Capitals and Maps, Free | Countrivo',
  description: 'Free geography quizzes by continent: flags, capital cities and map quizzes for Europe, Africa, Asia, the Americas, Oceania and the world. No account.',
  ogTitle: 'Geography quizzes: flags, capitals and maps by continent',
});

export default function QuizHubPage() {
  return <QuizHub locale="en" />;
}
