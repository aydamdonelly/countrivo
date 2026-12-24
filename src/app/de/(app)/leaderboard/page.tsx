import type { Metadata } from "next";
import { leaderboardMetadata } from "@/features/social/leaderboard-meta";
import { LeaderboardPage } from "@/features/social/leaderboard-page";
import { SiteFoot } from "@/ui/site-foot";

/** Your own row stands on the page, so it is made per request. */
export const dynamic = "force-dynamic";
export const metadata: Metadata = leaderboardMetadata(null, "de");

interface Props { searchParams: Promise<{ game?: string | string[]; date?: string | string[] }> }

export default async function Page({ searchParams }: Props) {
  const { game, date } = await searchParams;
  // `?game=` is the address older links carry.
  return <><LeaderboardPage slug={typeof game === "string" ? game : null} date={typeof date === "string" ? date : undefined} locale="de" /><SiteFoot /></>;
}
