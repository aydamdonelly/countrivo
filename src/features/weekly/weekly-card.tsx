import type { ReactNode } from "react";
import type { Locale } from "@/i18n/locale";
import { currentWeek, lastWeek } from "@/server/weekly";
import { Clay } from "@/ui/clay";
import { NavigationLink } from "@/ui/navigation-link";
import { km } from "./note-words";
import { WEEK_TEXT, wholeDate } from "./words";
import "@/features/home/home.css";

interface WeeklyCardProps {
  locale: Locale;
}

/**
 * The weekly round on the home page: one heading, one line, one link. Monday to Thursday it counts the clues this
 * device holds, from Friday it stands in ink until the device has guessed. It never names the place.
 */
export async function WeeklyCard({ locale }: WeeklyCardProps): Promise<ReactNode> {
  const t = WEEK_TEXT[locale];
  const view = await currentWeek(locale);
  let state: "before" | "pause" | "clues" | "guess" | "done" = view.status === "running" ? view.phase : view.status;
  let heading = t.title, line: string, link = t.cardLink;
  if (view.status === "before") {
    line = t.cardBefore(wholeDate(view.startsOn ?? view.weekKey, locale));
    link = t.cardHow;
  } else if (view.status === "pause") {
    // A week without a place has a card only while last week's story is there to read.
    if (!await lastWeek(locale)) return null;
    line = t.cardPause;
    link = t.cardStory;
  } else if (view.phase === "clues") {
    line = view.clues[view.dayIndex]?.state === "waiting" ? t.cardWaiting : t.cardClues(view.held);
  } else if (view.board?.you) {
    state = "done";
    line = t.cardDone(km(view.board.you.km, locale));
    link = t.cardStory;
  } else {
    heading = t.cardGuess;
    line = t.cardGuessLine;
    link = t.cardGuessLink;
  }
  return <NavigationLink href="/weekly" className="week-card" data-state={state}>
    <Clay object="cl-24" state="cloth" sizes="72px" />
    <span className="week-card-copy">
      {state === "guess" ? <small>{t.title}</small> : null}
      <b>{heading}</b>
      <span>{line}</span>
      {state === "clues" ? <span className="week-card-marks" aria-hidden="true">{view.clues.map(clue => <i key={clue.dateKey} data-state={clue.state} />)}</span> : null}
    </span>
    <span className="week-card-go">{link}</span>
  </NavigationLink>;
}
