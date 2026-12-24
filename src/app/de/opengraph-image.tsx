import { ogContentType, ogSize, renderSiteOgImage } from '@/lib/seo/og-image';
import { SITE_CARD_ALT_DE } from '@/lib/seo/page-metadata';

// The German site card: the home under /de and every German page without a card of its own share it,
// so a link to the German side unfurls in German words. Its English twin is src/app/opengraph-image.tsx.
export const alt = SITE_CARD_ALT_DE;
export const size = ogSize;
export const contentType = ogContentType;
export default function OGImage() {
  return renderSiteOgImage('de');
}
