import type { MetadataRoute } from "next";
import { getDailyGames, getDrillGames } from "@/lib/data/registry";
import { PAPER } from "@/lib/seo/og-image";

/**
 * Web App Manifest: the installed PWA and the iOS home-screen shortcut read it.
 * `start_url` and `scope` are a contract (an installed shortcut keeps the URL it
 * was installed with), so they stay. Colours are paper, the single theme's
 * ground, taken from the Satori palette mirror so no hex literal lives here.
 * Counts come from the data, never from a number typed into the copy.
 */
export default function manifest(): MetadataRoute.Manifest {
  const dailies = getDailyGames().length;
  const drills = getDrillGames().length;

  return {
    name: "Countrivo: Geography Games",
    short_name: "Countrivo",
    description:
      `${dailies} daily geography games plus ${drills} practice games. Flag quizzes, ` +
      `country rankings and strategy puzzles, free and without an account.`,
    id: "/",
    start_url: "/games",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: PAPER,
    theme_color: PAPER,
    categories: ["games", "education", "trivia"],
    icons: [
      {
        src: "/branding/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/branding/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
