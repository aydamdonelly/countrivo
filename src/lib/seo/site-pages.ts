/**
 * The pages at the root of the site that are no game, topic or data page and may stand in a search result.
 * Shared by the sitemap, IndexNow and the date fingerprints, so none of the three can forget one. The files
 * are what a reader's view of the page is made of: a date moves when one of them does.
 */
export const SITE_PAGES = {
  about: ["src/features/seo/static-pages.tsx"],
  party: ["src/app/(en)/(app)/party/page.tsx", "src/features/party/party-page.tsx", "src/features/party/text.ts"],
  weekly: ["src/app/(en)/(app)/weekly/page.tsx", "src/features/weekly/weekly-page.tsx", "src/features/weekly/words.ts"],
  archive: ["src/app/(en)/(app)/archive/page.tsx", "src/features/seo/archive-page.tsx"],
  sources: ["src/app/(en)/(seo)/sources/page.tsx"],
} as const;

export const SITE_PAGE_SLUGS = Object.keys(SITE_PAGES) as readonly (keyof typeof SITE_PAGES)[];
