import { notFound } from "next/navigation";
import { getList, LISTS } from "@/content/lists";
import { listCard } from "@/features/seo/og-cards";
import { ogContentType, ogSize, renderFactOgImage } from "@/lib/seo/og-image";

// Prerendered for every slug, like the game cards, so a shared link unfurls without waking
// a function. `alt` is one string for the family: a per-item alt would mean
// generateImageMetadata, which owns generateStaticParams and renders on demand.
export const alt = "A Countrivo list card: the list’s title and what it covers";
export const size = ogSize;
export const contentType = ogContentType;

export function generateStaticParams() {
  return LISTS.map((item) => ({ slug: item.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const item = getList(slug);
  // A card exists where its page does. An unknown slug is a 404 like the page, not one more
  // rendered and stored copy of the site card per invented address.
  if (!item) notFound();
  return renderFactOgImage(listCard(item));
}
