import { NavigationLink as Link } from "@/ui/navigation-link";
import { getDailyGames } from "@/lib/data/games";
import { overallBoard, OVERALL_POINTS_PER_GAME, type OverallPeriod } from "@/server/overall-board";
import { PlayerFlag } from "@/ui/player-flag";
import { RankMarker } from "@/ui/rank-marker";
import { Button } from "@/ui/button";
import { boardDate } from "@/ui/result-format";
import { gameStill } from "@/ui/game-still";
import { ChevronDownIcon } from "@/ui/icons";
import { LeaderboardRetry } from "./report-name";
import "./leaderboard.css";

const SHOWN = 50;

/** The game picker shared by the overall board and every game board. */
export function LeaderboardGamePicker({ current, day }: { current: string; day?: string }) {
  const query = day ? `?date=${day}` : "";
  return <details className="lb-game-picker"><summary className="t-meta">Change board<ChevronDownIcon size={16} className="lb-game-chevron" /></summary><nav className="lb-games" aria-label="Pick a leaderboard">
    <Link href="/leaderboard" aria-current={current === "overall" ? "page" : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size public SVG */}
      <img className="lb-glyph" src="/design/leaderboard.svg" width={40} height={40} alt="" /><span>All games</span></Link>
    {getDailyGames().map(item => <Link key={item.slug} href={`/games/${item.slug}/leaderboard${query}`} aria-current={item.slug === current ? "page" : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element -- local clay game object */}
      <img src={gameStill(item.slug)} width={40} height={40} alt="" /><span>{item.title}</span></Link>)}
  </nav></details>;
}

export async function OverallLeaderboardPage({ period }: { period: OverallPeriod }) {
  const board = await overallBoard(period);
  const dailyCount = getDailyGames().length;
  // The most a player can have: 100 for every daily board that existed in the period (a week that began with fewer dailies has fewer boards).
  const max = OVERALL_POINTS_PER_GAME * board.boardCount;
  const mine = board.entries.find(entry => entry.key === board.mineKey);
  const top = board.entries.slice(0, SHOWN);
  const mineOutside = mine && !top.includes(mine);
  const range = period === "week" ? `${boardDate(board.from)} to ${boardDate(board.to)}` : boardDate(board.to);
  const row = (entry: typeof board.entries[number]) => {
    const you = entry.key === board.mineKey;
    return <li className={`lb-row lb-country-row${you ? " mine" : ""}`} key={entry.key} id={you ? "leaderboard-your-score" : undefined}
      aria-label={`${entry.name}, place ${entry.rank}, ${entry.points} points from ${entry.games} ${entry.games === 1 ? "game" : "games"}${you ? ", you" : ""}`}>
      <RankMarker className="rank" rank={entry.rank} />
      <div className="lb-person"><div className="lb-player-name lb-player-grid"><PlayerFlag iso2={entry.countryIso2} /><span className="lb-name-text"><b>{entry.name}</b>{you ? <span className="lb-you">You</span> : null}</span></div>
        <span className="t-meta text-mute">{entry.games} {entry.games === 1 ? "game" : "games"}</span></div>
      <span className="score">{entry.points.toLocaleString("en-US")}<small>points</small></span>
    </li>;
  };

  return <div className="new-leaderboard">
    <div className="lb-title">
      <span className="lb-plate" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size public SVG */}
        <img src="/design/leaderboard.svg" width={32} height={32} alt="" />
      </span><div><p className="t-meta text-mute">Leaderboard</p><h1 className="t-h1">All games</h1></div>
    </div>
    <LeaderboardGamePicker current="overall" />
    <div className="lb-board">
      <div className="lb-date lb-date-plain"><div><h2 className="t-h3">{range}</h2><p className="t-meta text-mute">{board.available ? `${board.entries.length.toLocaleString("en-US")} published ${board.entries.length === 1 ? "player" : "players"}` : "All daily games"}</p></div></div>
      <nav className="lb-period" aria-label="Period"><Link href="/leaderboard" aria-current={period === "today" ? "page" : undefined}>Today</Link><Link href="/leaderboard?period=week" aria-current={period === "week" ? "page" : undefined}>Last 7 days</Link></nav>
      {!mine ? <div className="lb-play-prompt"><p className="t-body">Play a daily and publish your own name to join.</p><Button href="/">Today’s games</Button></div> : null}
      {!board.available ? <div className="lb-empty"><p className="t-body">The board couldn’t be opened. Your saved results are safe.</p><LeaderboardRetry /></div> : <>
        <div className="lb-column-head lb-overall-head t-meta text-mute"><span>Place</span><span>Player</span><span>Points</span></div>
        {top.length ? <ol aria-label="Players across all daily games">{top.map(row)}</ol>
          : <div className="lb-empty"><p className="t-body">{period === "today" ? "Set the first score today." : "No published scores yet this week."}</p></div>}
        {mineOutside && mine ? <><p className="lb-gap t-meta">Your place</p><ol aria-label="Your place">{row(mine)}</ol></> : null}
        {board.entries.length > SHOWN ? <p className="t-meta text-mute lb-caption">Top {SHOWN} of {board.entries.length.toLocaleString("en-US")} published players. Equal points share a place.</p> : null}
      </>}
      <p className="t-meta text-mute lb-caption">Every daily board gives up to {OVERALL_POINTS_PER_GAME} points: first place gets {OVERALL_POINTS_PER_GAME}, everyone else a share by their place. Only players who chose a name appear here.{board.available ? <> Play all {dailyCount} dailies{period === "week" ? " every day" : ""} for the most points, up to {max.toLocaleString("en-US")}.</> : null}</p>
    </div>
  </div>;
}
