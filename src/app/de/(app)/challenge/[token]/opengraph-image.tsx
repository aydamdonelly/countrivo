import { readChallengeToken } from "@/server/challenges";
import { getTodayDateKey } from "@/lib/daily-seed";
import { scoreText } from "@/i18n/format";
import { ogContentType, ogSize, renderGameOgImageForSlug } from "@/lib/seo/og-image";
import { boardDate } from "@/ui/result-format";

// The German card of a challenge: the twin of (en)/(app)/challenge/[token]/opengraph-image.tsx in German
// words. The signed token carries the public score, so no database is read and no answer enters the picture.
export const alt = "Eine Herausforderung bei Countrivo. Spiel dasselbe Geografie-Spiel.";
export const size = ogSize;
export const contentType = ogContentType;

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const challenge = readChallengeToken(token);
  if (!challenge || challenge.dateKey > getTodayDateKey()) return renderGameOgImageForSlug("", { locale: "de" });
  return renderGameOgImageForSlug(challenge.slug, { locale: "de", badge: `Herausforderung · ${boardDate(challenge.dateKey, "de")}`,
    shortDescription: `Zu schlagen: ${scoreText(challenge.scoreDisplay, "de")}. Schaffst du mehr?`, counter: "Dasselbe Spiel · ohne Konto" });
}
