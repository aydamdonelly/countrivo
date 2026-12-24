import type { Locale, Localized } from "@/i18n/locale";
import type { GameJsonLdData } from "@/lib/seo/game-metadata";
import { APP_STORE_URL, ORGANIZATION } from "@/lib/seo/site";
import { breadcrumbList, faqPage, graph, jsonLdProps, pageUrl } from "./breadcrumbs";

const TRAIL: Localized<{ home: string; games: string }> = {
  en: { home: "Home", games: "Games" },
  de: { home: "Startseite", games: "Spiele" },
};

/**
 * The structured data of a game page, one graph in the page's language: the trail, the game and the
 * questions that stand on the page. Every address is the one of this language, the same as the
 * canonical. The game also plays inside the Countrivo iPhone app (it loads this site), so the
 * VideoGame names iOS as a platform and the App Store page as its install URL.
 */
export function GameJsonLd({ game, faq, locale }: { game: GameJsonLdData; faq: readonly { q: string; a: string }[]; locale: Locale }) {
  const address = pageUrl(game.path, locale);
  const data = graph([
    breadcrumbList([{ name: TRAIL[locale].home, path: "" }, { name: TRAIL[locale].games, path: "/games" }, { name: game.name, path: game.path }], locale),
    {
      "@type": "VideoGame",
      "@id": `${address}#game`,
      name: game.name,
      description: game.description,
      url: address,
      genre: game.genre,
      playMode: `https://schema.org/${game.playMode}`,
      applicationCategory: "Game",
      operatingSystem: "Web Browser, iOS",
      gamePlatform: ["Web browser", "iOS"],
      installUrl: APP_STORE_URL,
      isAccessibleForFree: true,
      inLanguage: locale,
      offers: { "@type": "Offer", price: "0", priceCurrency: locale === "de" ? "EUR" : "USD" },
      author: ORGANIZATION,
      publisher: ORGANIZATION,
      dateModified: game.dateModified,
      potentialAction: { "@type": "PlayAction", target: address },
    },
    { ...faqPage(faq), "@id": `${address}#faq`, inLanguage: locale },
  ]);
  return <script {...jsonLdProps(data)} />;
}
