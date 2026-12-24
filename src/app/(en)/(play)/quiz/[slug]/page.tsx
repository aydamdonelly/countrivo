import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getQuizTopic } from "@/content/quiz-topics";
import { QuizTopicPage } from "@/features/seo/quiz-topic";
import { quizMetadata } from "@/features/seo/quiz-route";

/** The board of this device stands on the page, so it is made per request. A topic turns indexable on its publishAfter day without a deploy. */
export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const topic = getQuizTopic((await params).slug);
  return topic ? quizMetadata(topic, "en") : {};
}

export default async function QuizPage({ params }: Props) {
  const topic = getQuizTopic((await params).slug);
  if (!topic) notFound();
  return <QuizTopicPage topic={topic} locale="en" />;
}
