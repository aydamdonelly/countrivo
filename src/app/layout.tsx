import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";
import { erode } from "./fonts";
import { getDailyGames, getDrillGames } from "@/lib/data/games";
import { numberWord } from "@/ui/result-format";
import { NativeBootstrap } from "@/features/auth/native-bootstrap";
import { ToastProvider } from "@/ui/toast";
import { UsageObserver } from "@/ui/usage-observer";
import { APP_STORE_ID, ORGANIZATION } from "@/lib/seo/site";

/*
 * The root layout (blueprint 9.1 step 9): html, body, fonts, providers, metadata and the
 * site JSON-LD. Free of dynamic APIs, so the static route groups stay static; the chrome
 * (header, tab bar) and the viewer come from the route-group layouts.
 */

/** `Nine daily geography games plus two practice games`, counted from the registry so the copy cannot drift. */
const DAILY_COUNT = getDailyGames().length;
const DRILL_COUNT = getDrillGames().length;
const DAILY_WORD = numberWord(DAILY_COUNT) ?? String(DAILY_COUNT);
const DRILL_WORD = numberWord(DRILL_COUNT) ?? String(DRILL_COUNT);
const OFFER = `${DAILY_WORD[0].toUpperCase()}${DAILY_WORD.slice(1)} daily geography games plus ${DRILL_WORD} practice games`;
/** The title of the home page and of every share without its own: the count is the registry's. */
const SITE_TITLE = `Countrivo | Free Geography Games, ${DAILY_WORD[0].toUpperCase()}${DAILY_WORD.slice(1)} Short Games a Day`;
const SITE = "https://countrivo.com";
/** --color-paper, written as rgb() so no hex literal lives outside tokens.css. */
const PAPER = "rgb(251, 250, 246)";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  // Smart App Banner: Safari on iPhone offers the Countrivo app on every page.
  itunes: { appId: APP_STORE_ID },
  title: {
    default: SITE_TITLE,
    template: "%s | Countrivo",
  },
  description: `${OFFER}, all free: GeoWordle, Country Draft, flag quizzes and country stats puzzles. New boards every day and unlimited practice. No signup.`,
  openGraph: {
    type: "website",
    siteName: "Countrivo",
    title: SITE_TITLE,
    description: `${OFFER}. A new board every day, flag quizzes, country stats and strategy puzzles. Free, no signup.`,
  },
  twitter: {
    card: "summary_large_image",
  },
  appleWebApp: {
    capable: true,
    title: "Countrivo",
    statusBarStyle: "default",
  },
  robots: {
    index: true,
    follow: true,
    "max-image-preview": "large",
    "max-snippet": -1,
  },
  icons: {
    icon: [{ url: "/branding/icon-32.png", type: "image/png", sizes: "32x32" }],
  },
  verification: {
    google: "PpK1QzA2nH6mTqcSPf_TcNsD7DCPXL6dcW1SEAoG9po",
  },
};

export const viewport: Viewport = {
  // One theme: one colour for the browser chrome, the same in every scheme.
  themeColor: PAPER,
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
  // Draw under the notch and the home indicator so the safe-area insets can do their job.
  viewportFit: "cover",
};

const SITE_JSON_LD = JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      name: "Countrivo",
      url: SITE,
      description: "Free geography games online. A new board every day, flag quizzes, country rankings, and strategy puzzles.",
    },
    {
      ...ORGANIZATION,
      logo: `${SITE}/branding/icon-512.png`,
      description: "Free online geography games and quizzes to learn flags, countries and statistics.",
    },
  ],
});

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={erode.variable}>
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: SITE_JSON_LD }} />
          <NativeBootstrap />
          <ToastProvider>
            <UsageObserver />
            <main>{children}</main>
            <Analytics />
            <SpeedInsights />
          </ToastProvider>
      </body>
    </html>
  );
}
