import type { MetadataRoute } from "next";
import { publishedQuizTopics } from "@/content/quiz-topics";
import { getTodayDateKey } from "@/lib/daily-seed";
import { lastModifiedFor } from "@/app/sitemap";
import { sitemapEntries } from "@/lib/seo/sitemap-entries";

// Shard: https://countrivo.com/quiz/sitemap.xml (the /quiz hub and every published topic).
// Topics before their publishAfter day stay out; the shard regenerates daily to pick them up.
// Every page has a German twin under /de; `sitemapEntries` lists both with their alternates.
export const revalidate = 86400;

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    ...sitemapEntries("/quiz", lastModifiedFor("quiz:hub")),
    ...publishedQuizTopics(getTodayDateKey()).flatMap((topic) => sitemapEntries(`/quiz/${topic.slug}`, lastModifiedFor(`quiz:${topic.slug}`))),
  ];
}
