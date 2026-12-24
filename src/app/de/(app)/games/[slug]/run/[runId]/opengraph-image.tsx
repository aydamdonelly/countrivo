import { ogContentType, ogSize, renderGameOgImageForSlug } from "@/lib/seo/og-image";

// The German card of a shared result: the twin of (en)/(app)/games/[slug]/run/[runId]/opengraph-image.tsx
// in German words, so a result shared from /de unfurls with a picture and in the language of its page.
// Built from the slug alone, like its twin: it never reads the run and never shows a score.
export const alt = "Ein Ergebnis bei Countrivo. Sieh es dir an und spiel dann dasselbe Spiel.";
export const size = ogSize;
export const contentType = ogContentType;

interface Props {
  params: Promise<{ slug: string; runId: string }>;
}

export default async function Image({ params }: Props) {
  const { slug } = await params;
  return renderGameOgImageForSlug(slug, {
    locale: "de",
    badge: "Geteiltes Ergebnis",
    counter: "Ein Versuch am Tag",
    shortDescription: "Sieh dir dieses Ergebnis an und spiel dann dasselbe Spiel.",
  });
}
