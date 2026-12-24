import type { Metadata } from "next";
import { GamesHub, gamesHubMetadata } from "@/features/seo/games-hub";

/** Today's players and this device's results stand on the page, so it is made per request. */
export const dynamic = "force-dynamic";

export const metadata: Metadata = gamesHubMetadata("en");

export default function Page() {
  return <GamesHub locale="en" />;
}
