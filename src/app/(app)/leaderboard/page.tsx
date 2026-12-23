import type { Metadata } from 'next';
import { LeaderboardPage } from '@/features/social/leaderboard-page';
import { OverallLeaderboardPage } from '@/features/social/overall-leaderboard';
import { SiteFoot } from '@/ui/site-foot';
export const metadata: Metadata = {title: "Leaderboards", robots:{index:false,follow:true}};
export default async function Leaderboard({searchParams}: {searchParams:Promise<{game?:string;date?:string;period?:string}>}) {
  const params=await searchParams;
  if (params.game && params.game !== 'overall') return <><LeaderboardPage slug={params.game} date={params.date} /><SiteFoot /></>;
  return <><OverallLeaderboardPage period={params.period === 'week' ? 'week' : 'today'} /><SiteFoot /></>;
}
