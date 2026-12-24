import { gamesLikeWorldleCard } from "@/features/seo/og-cards";
import { ogContentType, ogSize, renderFactOgImage } from "@/lib/seo/og-image";

export const alt = "Games like Worldle: daily geography games compared on Countrivo";
export const size = ogSize;
export const contentType = ogContentType;
// Prerendered, said out loud. Next builds a card without `generateStaticParams` ahead of time
// only when its route name ends in a six-character group hash; the hash is cut from a number
// and can come out shorter (`/world-map-quiz/opengraph-image-a4u1w`), and such a card would be
// drawn again on every request with nothing kept.
export const dynamic = "force-static";

export default function Image() {
  return renderFactOgImage(gamesLikeWorldleCard());
}
