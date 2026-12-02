import type { Metadata } from "next";
import { GAMES_HUB } from "@/content/hubs";
import { GamesHub } from "@/features/seo/games-hub";

export const metadata: Metadata = {
  title: GAMES_HUB.title,
  description: GAMES_HUB.description,
  alternates: { canonical: "https://countrivo.com/games" },
  // Without its own openGraph the hub inherited the root share text; the object replaces the root one wholesale.
  openGraph: { type: "website", siteName: "Countrivo", title: GAMES_HUB.title, description: GAMES_HUB.description, url: "https://countrivo.com/games" },
};

export default function GamesPage() {
  return <GamesHub />;
}
