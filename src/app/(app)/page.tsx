import type { Metadata, ResolvingMetadata } from 'next';
import { cookies } from 'next/headers';
import { getAllGames, getDailyGames } from '@/lib/data/games';
import { getClock } from '@/server/clock';
import { getEdition } from '@/server/edition';
import { readDone, readProgress } from '@/server/progress';
import { deviceOpenRows, getDeviceDailyRuns } from '@/server/anonymous-runs';
import { DayAtlas, discoveredCountries } from "@/features/home/day-atlas";
import { TableHome } from '@/features/home/table-home';
import { TABLE_GAMES, type GamePresentation } from '@/content/table';
import { SiteFoot } from '@/ui/site-foot';
import { YesterdayAnswers } from '@/features/home/yesterday-answers';
import { readActivity } from '@/lib/daily-activity';
import { FLAG_SPRINT_FIRST_DAY } from '@/lib/game-logic/flag-quiz/sprint';
import { PRODUCT_HUNT_URL, productHuntLive } from '@/content/launch';
import { buildPageMetadata, DAILY_COUNT_WORD } from '@/lib/seo/page-metadata';

export const dynamic = 'force-dynamic';
interface Props { searchParams: Promise<{game?: string; mode?: string}>; }
// A shared link to the home page is a link to the site: it keeps the site's own social title,
// text and card from the root layout, and adds the one thing the root cannot say for every
// page, its own og:url.
export async function generateMetadata(_props: Props, parent: ResolvingMetadata): Promise<Metadata> {
  const site = (await parent).openGraph;
  return buildPageMetadata({
    path: '/',
    title: {absolute: 'Countrivo: Free Geography Games & Daily Country Puzzles'},
    description: `${DAILY_COUNT_WORD} short geography games. New boards every day. Country Draft, GeoWordle, Size Up, Flag Mixer and more. Play without an account.`,
    ogTitle: site?.title.absolute,
    ogDescription: site?.description,
    image: site?.images?.length ? {inherited: site.images} : 'site',
  });
}
export default async function Home({searchParams}: Props) {
  const [clock, edition, store, params] = await Promise.all([getClock(), getEdition(), cookies(), searchParams]);
  const [runs, openRuns] = await Promise.all([getDeviceDailyRuns(clock.dateKey, edition, {includeLeaderboard:false,includeChallenge:false}), deviceOpenRows(clock.dateKey, edition)]);
  const done = readDone(store, clock.dateKey, edition);
  for (const run of runs) done[run.gameSlug] = run.scoreDisplay;
  const dailySlugs = new Set(getDailyGames().map((game) => game.slug));
  // Until the first sprint day the Flag Quiz board is still the frozen ten-flag quiz, so the card says so.
  const games = TABLE_GAMES.filter((game) => dailySlugs.has(game.slug)).map((game): GamePresentation => game.slug === 'flag-quiz' && clock.dateKey < FLAG_SPRINT_FIRST_DAY
    ? { ...game, promise: 'Ten flags. Four names each. The twenty-second sprint starts tomorrow.', steps: ['A flag appears with four country names.', 'Ten flags today, everyone gets the same ones.', 'From tomorrow: as many flags as you can in twenty seconds.'], minutes: 'About a minute', length: '10 flags', par: '9' } : game);
  const progress: Record<string,string> = {};
  for (const run of openRuns) if (!done[run.game_slug]) progress[run.game_slug] = 'Board in progress';
  for(const game of games) if (!done[game.slug] && readProgress(store, game.slug, clock.dateKey, edition)?.log) progress[game.slug] = 'Board in progress';
  const chosen = games.find((game) => game.slug === params.game);
  const resume = games.find((game) => progress[game.slug]);
  const first = chosen ?? resume ?? games.find((game) => !done[game.slug]) ?? games[0];
  const jsonLd = {'@context':'https://schema.org','@type':'ItemList',name:'Countrivo Geography Games',itemListElement:getAllGames().map((game,i)=>({'@type':'ListItem',position:i+1,name:game.title,url:`https://countrivo.com${game.route}`}))};
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(jsonLd)}} />
    <TableHome games={games} done={done} progress={progress} opening={first?.slug ?? 'country-draft'} dateKey={clock.dateKey} resetAt={clock.resetAt} serverNow={clock.now} activity={readActivity(store.get('cv_activity')?.value, clock.dateKey)} atlas={discoveredCountries(runs).size ? <DayAtlas key="day-atlas" runs={runs} /> : null} yesterday={<YesterdayAnswers key="yesterday" />} launchUrl={productHuntLive(clock.now) ? PRODUCT_HUNT_URL : undefined} />
    <SiteFoot feedback={false} />
  </>;
}
