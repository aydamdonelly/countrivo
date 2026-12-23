import { ogContentType, ogSize, renderSiteOgImage } from '@/lib/seo/og-image';
import { SITE_CARD_ALT } from '@/lib/seo/page-metadata';
export const alt = SITE_CARD_ALT;
export const size = ogSize;
export const contentType = ogContentType;
export default function OGImage() {
  return renderSiteOgImage();
}
