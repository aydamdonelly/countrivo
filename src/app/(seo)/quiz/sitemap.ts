import type { MetadataRoute } from "next";
import { publishedQuizTopics } from "@/content/quiz-topics";
import { getTodayDateKey } from "@/lib/daily-seed";
import { BASE_URL, lastModifiedFor } from "@/app/sitemap";

// Shard: https://countrivo.com/quiz/sitemap.xml (the /quiz hub and every published topic).
// Topics before their publishAfter day stay out; the shard regenerates daily to pick them up.
export const revalidate = 86400;

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${BASE_URL}/quiz`, lastModified: lastModifiedFor("quiz:hub") },
    ...publishedQuizTopics(getTodayDateKey()).map((topic) => ({
      url: `${BASE_URL}/quiz/${topic.slug}`,
      lastModified: lastModifiedFor(`quiz:${topic.slug}`),
    })),
  ];
}
