import type { Metadata, Viewport } from "next";
import { getDailyGames, getDrillGames } from "@/lib/data/games";
import type { Locale, Localized } from "@/i18n/locale";
import { numberWord } from "@/ui/result-format";
import { siteCard } from "@/lib/seo/page-metadata";
import { APP_STORE_ID, ORGANIZATION, SITE_URL } from "@/lib/seo/site";

/** --color-paper, written as rgb() so no hex literal lives outside tokens.css. */
const PAPER = "rgb(251, 250, 246)";

const capital = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

/** The site's offer in one line per language, counted from the registry so the copy cannot drift. */
const dailies = getDailyGames().length;
const drills = getDrillGames().length;
const dailyWord: Localized<string> = { en: numberWord(dailies) ?? String(dailies), de: numberWord(dailies, "de") ?? String(dailies) };
const drillWord: Localized<string> = { en: numberWord(drills) ?? String(drills), de: numberWord(drills, "de") ?? String(drills) };

interface SiteCopy { title: string; description: string; social: string; website: string; organization: string }

const COPY: Localized<SiteCopy> = {
  en: {
    title: `Countrivo | Free Geography Games, ${capital(dailyWord.en)} Short Games a Day`,
    description: `${capital(dailyWord.en)} daily geography games plus ${drillWord.en} practice games, all free: GeoWordle, Country Draft, flag quizzes and country stats puzzles. New boards every day and unlimited practice. No signup.`,
    social: `${capital(dailyWord.en)} daily geography games plus ${drillWord.en} practice games. A new board every day, flag quizzes, country stats and strategy puzzles. Free, no signup.`,
    website: "Free geography games online. A new board every day, flag quizzes, country rankings, and strategy puzzles.",
    organization: "Free online geography games and quizzes to learn flags, countries and statistics.",
  },
  de: {
    title: `Countrivo | Geografie-Spiele, jeden Tag ${dailyWord.de} kurze Runden`,
    description: `${capital(dailyWord.de)} tägliche Geografie-Spiele und ${drillWord.de} Übungsspiele, alles kostenlos: GeoWordle, Country Draft, Flaggenquiz und Länderrätsel. Jeden Tag neue Runden, ohne Anmeldung.`,
    social: `${capital(dailyWord.de)} tägliche Geografie-Spiele und ${drillWord.de} Übungsspiele. Jeden Tag neue Runden, Flaggen, Länder und Zahlen. Kostenlos, ohne Anmeldung.`,
    website: "Kostenlose Geografie-Spiele. Jeden Tag neue Runden, Flaggenquiz und Länderrätsel.",
    organization: "Kostenlose Geografie-Spiele und Quiz zu Flaggen, Ländern und Zahlen.",
  },
};

export function siteMetadata(locale: Locale): Metadata {
  const copy = COPY[locale];
  return {
    metadataBase: new URL(SITE_URL),
    // Smart App Banner: Safari on iPhone offers the Countrivo app on every page.
    itunes: { appId: APP_STORE_ID },
    title: { default: copy.title, template: "%s | Countrivo" },
    description: copy.description,
    openGraph: { type: "website", siteName: "Countrivo", title: copy.title, description: copy.social, locale: locale === "de" ? "de_DE" : "en_US", images: [siteCard(locale)] },
    twitter: { card: "summary_large_image" },
    appleWebApp: { capable: true, title: "Countrivo", statusBarStyle: "default" },
    robots: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
    icons: { icon: [{ url: "/branding/icon-32.png", type: "image/png", sizes: "32x32" }] },
    verification: { google: "PpK1QzA2nH6mTqcSPf_TcNsD7DCPXL6dcW1SEAoG9po" },
  };
}

export const siteViewport: Viewport = {
  // One theme: one colour for the browser chrome, the same in every scheme.
  themeColor: PAPER,
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
  // Draw under the notch and the home indicator so the safe-area insets can do their job.
  viewportFit: "cover",
};

export function siteJsonLd(locale: Locale): string {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebSite", name: "Countrivo", url: SITE_URL, inLanguage: ["en", "de"], description: COPY[locale].website },
      { ...ORGANIZATION, logo: `${SITE_URL}/branding/icon-512.png`, description: COPY[locale].organization },
    ],
  });
}
