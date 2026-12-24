import { notFound } from "next/navigation";
import { getAllCountries, getCountryBySlug } from "@/lib/data/countries";
import { countryCard } from "@/features/seo/og-country-card";
import { ogContentType, ogSize, renderFactOgImage } from "@/lib/seo/og-image";

// Prerendered for every slug, like the game cards, so a shared link unfurls without waking
// a function. `alt` is one string for the family: a per-item alt would mean
// generateImageMetadata, which owns generateStaticParams and renders on demand.
export const alt = "A Countrivo country card: flag, name, population, area and the capital where there is one";
export const size = ogSize;
export const contentType = ogContentType;

export function generateStaticParams() {
  return getAllCountries().map((item) => ({ slug: item.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const item = getCountryBySlug(slug);
  // A card exists where its page does. An unknown slug is a 404 like the page, not one more
  // rendered and stored copy of the site card per invented address.
  if (!item) notFound();
  return renderFactOgImage(countryCard(item));
}
