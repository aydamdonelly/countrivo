import { notFound } from "next/navigation";
import { quizCard } from "@/features/seo/og-cards";
import { quizTopicBySlug } from "@/features/seo/quiz-route";
import { ogContentType, ogSize, renderFactOgImage } from "@/lib/seo/og-image";

export const alt = "Weltkarten-Quiz auf Countrivo: Finde zehn Länder auf der Weltkarte";
export const size = ogSize;
export const contentType = ogContentType;
// Prerendered, said out loud. Next builds a card without `generateStaticParams` ahead of time
// only when its route name ends in a six-character group hash; the hash is cut from a number
// and can come out shorter, and such a card would be drawn again on every request with nothing kept.
export const dynamic = "force-static";

export default function Image() {
  const topic = quizTopicBySlug("world-map-quiz");
  if (!topic) notFound();
  return renderFactOgImage(quizCard(topic, "de"));
}
