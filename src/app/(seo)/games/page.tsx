import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo/page-metadata";
import { GAMES_HUB } from "@/content/hubs";
import { GamesHub } from "@/features/seo/games-hub";

export const metadata: Metadata = buildPageMetadata({ path: "/games", title: GAMES_HUB.title, description: GAMES_HUB.description, image: "site" });

export default function GamesPage() {
  return <GamesHub />;
}
