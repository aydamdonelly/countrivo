import type { CrowdStanding, ServerGameRun } from "@/types/server";

const count = (value: number): string => value.toLocaleString("en-US");
const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

/**
 * From this share of worse runs on, the card compares. Below it a comparison would only tell a
 * player that most runs were better, so the caption turns neutral and the chart speaks alone.
 */
export const CROWD_SENTENCE_FROM = 25;

/** The best score always gets its sentence; every other run from `CROWD_SENTENCE_FROM` percent on. */
const compares = (crowd: CrowdStanding): boolean => crowd.top || crowd.percent >= CROWD_SENTENCE_FROM;

/**
 * The comparing sentence as plain text, or null when the card makes no comparison.
 * "all" names the population: every run of the game on every day, where the cell beside it
 * ("3rd of 7 today") counts today's board only. Runs, not players: a regular is in it once a day.
 */
export function crowdSentence(crowd: CrowdStanding): string | null {
  if (crowd.top) return `Best score of all ${count(crowd.total)} runs`;
  if (compares(crowd)) return `Better than ${crowd.percent}% of all ${count(crowd.total)} runs`;
  return null;
}

/** What the chart says to a screen reader, after the sentence above it. */
export function crowdChartLabel(crowd: CrowdStanding): string {
  return `Bar chart of all runs, from ${lowerFirst(crowd.low)} to ${lowerFirst(crowd.high)}. Your run is in bar ${crowd.you + 1} of ${crowd.bars.length}.`;
}

/**
 * A run that comes back from a name change carries no standing: the server does not read the
 * population again for it. The card keeps the standing it already shows, which a name cannot change.
 */
export function keepCrowdStanding(previous: ServerGameRun | null | undefined, next: ServerGameRun): ServerGameRun {
  return !next.crowd && previous?.crowd && previous.id === next.id ? { ...next, crowd: previous.crowd } : next;
}

/**
 * Where a daily result stands among every real run of the game: one sentence and a small
 * histogram with the player's bucket in ember. Server-safe, no state, no CSS import of its
 * own (the rules live in result-panel.css), so scripts can render it.
 */
export function CrowdStandingBlock({ crowd }: { crowd: CrowdStanding }) {
  const total = <span className="num">{count(crowd.total)}</span>;
  return <div className="rc-crowd">
    <p className="rc-crowd-line">{crowd.top ? <><b>Best score</b> of all {total} runs</>
      : compares(crowd) ? <>Better than <b className="num">{crowd.percent}%</b> of all {total} runs</>
      : <>How all {total} runs scored</>}</p>
    <div className="rc-crowd-chart" role="img" aria-label={crowdChartLabel(crowd)}>
      <div className="rc-crowd-you" aria-hidden="true">{crowd.bars.map((_, index) => <span key={index}>{index === crowd.you ? "You" : null}</span>)}</div>
      <div className="rc-crowd-bars" aria-hidden="true">{crowd.bars.map((height, index) => <i key={index} className={index === crowd.you ? "you" : undefined} style={{ height: `${height}%` }} />)}</div>
      <div className="rc-crowd-axis" aria-hidden="true"><span>{crowd.low}</span><span>{crowd.high}</span></div>
    </div>
  </div>;
}
