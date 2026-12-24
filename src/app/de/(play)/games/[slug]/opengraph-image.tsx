import { getAllGames } from "@/lib/data/registry";
import { ogContentType, ogSize, renderGameOgImageForSlug } from "@/lib/seo/og-image";

// The German card of every game: the same card as the English one, in German words, so a link to
// /de/games/{slug} unfurls in the language of the page. Prerendered for every slug, like its twin.
export const alt = "Eine Countrivo-Spielkarte: der Name des Spiels, seine Regel in einem Satz und seine Eckdaten";
export const size = ogSize;
export const contentType = ogContentType;

export function generateStaticParams() {
  return getAllGames().map((game) => ({ slug: game.slug }));
}

interface Props {
  params: Promise<{ slug: string }>;
}

export default async function Image({ params }: Props) {
  const { slug } = await params;
  return renderGameOgImageForSlug(slug, { locale: "de" });
}
