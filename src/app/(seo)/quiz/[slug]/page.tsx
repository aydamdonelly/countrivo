import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getQuizTopic, isQuizPublished, QUIZ_TOPICS } from '@/content/quiz-topics';
import { QuizTopicPage } from '@/features/seo/quiz-topic';
import { getTodayDateKey } from '@/lib/daily-seed';
import { quizSeoText } from '@/lib/data/quiz';
import { buildTopicMetadata } from '@/lib/seo/page-metadata';

export const dynamicParams = false;
// Re-rendered daily so a topic turns indexable on its publishAfter day without a deploy.
export const revalidate = 86400;

export function generateStaticParams() {
  return QUIZ_TOPICS.map(topic => ({ slug: topic.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const topic = getQuizTopic(slug);
  if (!topic) return {};
  const { title, description } = quizSeoText(topic);
  const metadata = buildTopicMetadata({ path: `/quiz/${slug}`, title, description, ogTitle: topic.name, image: 'own' });
  return isQuizPublished(topic, getTodayDateKey()) ? metadata : { ...metadata, robots: { index: false, follow: true } };
}

export default async function QuizPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const topic = getQuizTopic(slug);
  if (!topic) notFound();
  const today = getTodayDateKey();
  return <QuizTopicPage topic={topic} published={other => { const found = getQuizTopic(other); return found !== null && isQuizPublished(found, today); }} />;
}
