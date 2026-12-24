import type { Metadata } from "next";
import { ALL_QUIZ_TOPICS, isQuizPublished, quizPath, quizWords, type QuizTopic } from "@/content/quiz-topics";
import type { Locale } from "@/i18n/locale";
import { getTodayDateKey } from "@/lib/daily-seed";
import { quizSeoText } from "@/lib/data/quiz";
import { buildTopicMetadata } from "@/lib/seo/page-metadata";

/** A quiz topic by the slug in its address, wherever it lives. */
export function quizTopicBySlug(slug: string): QuizTopic | null {
  return ALL_QUIZ_TOPICS.find(topic => topic.slug === slug) ?? null;
}

/** Title, description, canonical and the language pair of a quiz page; noindex until its batch is live. */
export function quizMetadata(topic: QuizTopic, locale: Locale): Metadata {
  const { title, description } = quizSeoText(topic, locale);
  const metadata = buildTopicMetadata({ path: quizPath(topic), locale, title, description, ogTitle: quizWords(topic, locale).name, image: "own" });
  return isQuizPublished(topic, getTodayDateKey()) ? metadata : { ...metadata, robots: { index: false, follow: true } };
}
