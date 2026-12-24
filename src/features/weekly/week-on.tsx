/*
 * The way on from the place of the week. While a daily of today is open it names that game. Once all nine are played
 * it says when the next step of the round comes and counts down to the new games. Always: the week's standings on the
 * leaderboard. No hooks: it renders on the server for the page and inside the client round.
 */
import type { Locale } from "@/i18n/locale";
import { gameHref } from "@/lib/game-href";
import type { WeekView } from "@/lib/weekly/types";
import { Button } from "@/ui/button";
import { Countdown } from "@/ui/countdown";
import { ChevronRightIcon } from "@/ui/icons/chevron-right";
import { Link } from "@/ui/link";
import { WEEK_TEXT, wholeDate } from "./words";

/** The reset of the day as the page's server saw it (`getClock()`). */
export interface WeekClock {
  resetAt: number;
  now: number;
}

/** Where the standings of the week stand: the panel "This week" of the leaderboard. */
const STANDINGS = "/leaderboard#lbp-week-title";

/** What comes next in the round for somebody who has nothing left to play today; null while the guess itself is open. */
function comingLine(view: WeekView, locale: Locale): string | null {
  const t = WEEK_TEXT[locale];
  if (view.status === "before") return t.doneFirst(wholeDate(view.startsOn ?? view.weekKey, locale));
  if (view.status === "pause") return t.donePause;
  if (view.phase === "guess") return view.reveal ? t.doneNewPlace : null;
  return view.dayIndex < 3 ? t.doneNextClue : t.doneMap;
}

interface WeekOnProps {
  locale: Locale;
  view: WeekView;
  clock: WeekClock;
  /** False where the next game already has its button on the page (the clue that waits for it) or another button leads. */
  button?: boolean;
}

export function WeekOn({ locale, view, clock, button = true }: WeekOnProps) {
  const t = WEEK_TEXT[locale];
  const coming = view.next ? null : comingLine(view, locale);
  return <div className="week-on">
    {view.next ? button ? view.status === "running" ? <Button href={gameHref(view.next.slug)}>{t.play(view.next.title)}</Button> : <Button href="/">{t.today}</Button> : null
      : coming ? <p className="week-on-line"><span>{coming}</span><Countdown resetAt={clock.resetAt} serverNow={clock.now} label="New boards in" /></p> : null}
    <Link className="week-on-board" href={STANDINGS}>{t.standings}<ChevronRightIcon size={16} /></Link>
  </div>;
}
