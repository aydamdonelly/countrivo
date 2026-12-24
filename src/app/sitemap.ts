import type { MetadataRoute } from "next";
import { getAllCategories } from "@/lib/data/categories";
import { PRACTICE_PAGES } from '@/lib/seo/practice-pages';
import { lastModifiedFor, newestLastModified } from "@/lib/seo/last-modified";
import { SITE_PAGE_SLUGS } from "@/lib/seo/site-pages";
import { TOPIC_PAGES } from '@/lib/seo/topic-pages';

import { BASE_URL, sitemapEntries } from "@/lib/seo/sitemap-entries";

export { BASE_URL };

// The date helpers live in src/lib/seo/last-modified.ts so the pages' JSON-LD
// `dateModified` reads the same source; re-exported for the sitemap shards.
export { lastModifiedFor, newestLastModified };

// changeFrequency and priority are deliberately absent everywhere: Google
// ignores both, and they dilute the one hint it does read.
export default function sitemap(): MetadataRoute.Sitemap {
  const gamesUpdated = newestLastModified("game:");
  const countriesUpdated = newestLastModified("country:");
  const categoriesUpdated = newestLastModified("category:");
  const listsUpdated = newestLastModified("list:");

  // Pages that exist in German too are listed in both languages, each with its alternates.
  const staticPages: MetadataRoute.Sitemap = [
    ...sitemapEntries("/", gamesUpdated > countriesUpdated ? gamesUpdated : countriesUpdated),
    ...sitemapEntries("/games", gamesUpdated),
    ...sitemapEntries("/countries", countriesUpdated),
    ...sitemapEntries("/categories", categoriesUpdated),
    ...sitemapEntries("/lists", listsUpdated),
    ...sitemapEntries("/practice", lastModifiedFor('practice:hub')),
    ...PRACTICE_PAGES.flatMap(slug => sitemapEntries(`/practice/${slug}`, lastModifiedFor(`practice:${slug}`))),
    ...TOPIC_PAGES.flatMap(slug => sitemapEntries(`/${slug}`, lastModifiedFor(`topic:${slug}`))),
    ...SITE_PAGE_SLUGS.flatMap(slug => sitemapEntries(`/${slug}`, lastModifiedFor(`page:${slug}`))),
  ];

  // Category detail pages live here rather than in a shard: there are only 19
  // published ones and /categories has no sitemap.ts of its own.
  const categoryPages: MetadataRoute.Sitemap = getAllCategories().map((cat) => ({
    url: `${BASE_URL}/categories/${cat.slug}`,
    lastModified: lastModifiedFor(`category:${cat.slug}`),
  }));

  return [...staticPages, ...categoryPages];
}
