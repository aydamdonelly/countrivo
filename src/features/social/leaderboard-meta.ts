import type { Metadata } from "next";
import { gamePresentation } from "@/content/table";
import type { Locale } from "@/i18n/locale";
import { isDailyGame } from "@/lib/game-href";
import { languageAlternates } from "@/lib/seo/page-metadata";

/** Title and description of a leaderboard page. Never indexed: it is a different page every minute. */
export function leaderboardMetadata(slug: string | null, locale: Locale): Metadata {
  const robots = { index: false, follow: true };
  if (!slug) {
    return locale === "de"
      ? { title: "Bestenliste", description: "Wer heute in den neun Geografie-Spielen vorn liegt, und wer diese Woche. Ohne Konto, ein Name ist freiwillig.", robots, alternates: languageAlternates("/leaderboard", locale) }
      : { title: "Leaderboard", description: "Who leads today across the nine daily geography games, and who leads the week. No account, a name is optional.", robots, alternates: languageAlternates("/leaderboard", locale) };
  }
  const game = isDailyGame(slug) ? gamePresentation(slug, locale) : undefined;
  if (!game) return locale === "de" ? { title: "Liste nicht gefunden", robots } : { title: "Board not found", robots };
  const alternates = languageAlternates(`/games/${slug}/leaderboard`, locale);
  return locale === "de"
    ? { title: `${game.title}: Bestenliste von heute`, description: `Die Ergebnisse von heute in ${game.title}, der Reihe nach. Alle spielen dasselbe Spiel, um Mitternacht (Berlin) gibt es ein neues.`, robots, alternates }
    : { title: `${game.title}: today's leaderboard`, description: `Today's ${game.title} results in order. Everyone plays the same game, and a new one comes at midnight Berlin time.`, robots, alternates };
}
