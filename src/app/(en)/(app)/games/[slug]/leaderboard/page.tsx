import type { Metadata } from "next";
import { leaderboardMetadata } from "@/features/social/leaderboard-meta";
import { LeaderboardPage } from "@/features/social/leaderboard-page";
import { SiteFoot } from "@/ui/site-foot";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ date?: string | string[] }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return leaderboardMetadata((await params).slug, "en");
}

export default async function Page({ params, searchParams }: Props) {
  const [{ slug }, { date }] = await Promise.all([params, searchParams]);
  return <><LeaderboardPage slug={slug} date={typeof date === "string" ? date : undefined} locale="en" /><SiteFoot /></>;
}
