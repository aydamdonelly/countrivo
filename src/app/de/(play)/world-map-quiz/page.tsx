import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { QuizTopicPage } from "@/features/seo/quiz-topic";
import { quizMetadata, quizTopicBySlug } from "@/features/seo/quiz-route";

/** The board of this device stands on the page, so it is made per request. */
export const dynamic = "force-dynamic";

const topic = quizTopicBySlug("world-map-quiz");

export function generateMetadata(): Metadata {
  return topic ? quizMetadata(topic, "de") : {};
}

export default function Page() {
  if (!topic) notFound();
  return <QuizTopicPage topic={topic} locale="de" />;
}
