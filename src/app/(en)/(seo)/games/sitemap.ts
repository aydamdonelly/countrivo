import type { MetadataRoute } from "next";
import { getAllGames } from "@/lib/data/games";
import { lastModifiedFor } from "@/app/sitemap";
import { sitemapEntries } from "@/lib/seo/sitemap-entries";

// Shard: https://countrivo.com/games/sitemap.xml (one page per game, in English and German).
// Route groups do not change URLs, so living in (seo) next to the landings it
// describes keeps the same URL shape it served from src/app/games/sitemap.ts.
export default function sitemap(): MetadataRoute.Sitemap {
  return getAllGames().flatMap((game) => sitemapEntries(game.route, lastModifiedFor(`game:${game.slug}`)));
}
