import type { MetadataRoute } from "next";
import { hasGerman, localePath } from "../../i18n/locale";

export const BASE_URL = "https://countrivo.com";

/** The address of a page in a sitemap: the home is the bare origin, as it always was. */
function sitemapUrl(path: string): string {
  return `${BASE_URL}${path === "/" ? "" : path}`;
}

/** The German twin of an English address, or null where the page exists in English only. */
function germanUrl(path: string): string | null {
  return hasGerman(path) ? sitemapUrl(localePath("de", path)) : null;
}

/**
 * The sitemap entries of one page. A page that exists in both languages gets two entries, each
 * naming both addresses and the default; a page in one language gets one entry and no alternates,
 * exactly as its `<head>` says it. Both languages share one date: they are one page, told twice.
 */
export function sitemapEntries(path: string, lastModified: Date): MetadataRoute.Sitemap {
  const en = sitemapUrl(path);
  const de = germanUrl(path);
  if (!de) return [{ url: en, lastModified }];
  const alternates = { languages: { en, de, "x-default": en } };
  return [{ url: en, lastModified, alternates }, { url: de, lastModified, alternates }];
}
