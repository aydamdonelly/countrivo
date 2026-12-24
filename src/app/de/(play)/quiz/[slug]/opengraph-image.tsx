import { notFound } from "next/navigation";
import { getQuizTopic, QUIZ_TOPICS } from "@/content/quiz-topics";
import { quizCard } from "@/features/seo/og-cards";
import { ogContentType, ogSize, renderFactOgImage } from "@/lib/seo/og-image";

// Prerendered for every slug, like the game cards, so a shared link unfurls without waking
// a function. `alt` is one string for the family: a per-item alt would mean
// generateImageMetadata, which owns generateStaticParams and renders on demand.
export const alt = "Eine Quizkarte von Countrivo: das Quiz, wie eine Runde läuft und wie viele Antworten es umfasst";
export const size = ogSize;
export const contentType = ogContentType;

export function generateStaticParams() {
  return QUIZ_TOPICS.map((item) => ({ slug: item.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const item = getQuizTopic(slug);
  // A card exists where its page does. An unknown slug is a 404 like the page, not one more
  // rendered and stored copy of the site card per invented address.
  if (!item) notFound();
  return renderFactOgImage(quizCard(item, "de"));
}
