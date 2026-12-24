"use client";

/*
 * What a finished daily did for the week, said where the result is: the clue it opened, or that the guess is due.
 * It renders nothing when the day has nothing to say, so a result without it keeps its height.
 *
 * Its rules (week-note.css) come with the frame's sheet, which the result it stands on brings. They are not imported
 * here: the day's end reads `useWeekLine` from this file on every page, and the home would wait for the whole frame.
 */
import { useLocale, useText } from "@/i18n/context";
import type { DayWeek } from "@/types/day";
import { NavigationLink } from "@/ui/navigation-link";
import { km, WEEK_NOTE_TEXT } from "./note-words";

/** The one line the week has for today, for a link that already names the weekly round. */
export function useWeekLine(week: DayWeek | undefined): string | null {
  const locale = useLocale();
  const t = useText(WEEK_NOTE_TEXT);
  if (!week) return null;
  if (week.phase === "clues") return week.clue ? t.noteClue(week.clue.number) : null;
  return week.guessKm === null || week.guessKm === undefined ? t.noteGuessLine(week.held) : t.noteDone(km(week.guessKm, locale));
}

export function WeekNote({ week }: { week: DayWeek | undefined }) {
  const locale = useLocale();
  const t = useText(WEEK_NOTE_TEXT);
  if (!week) return null;
  if (week.phase === "clues") {
    // Told once, with the daily that opened it. Later results of the day leave it on its own page.
    if (!week.clue || !week.clue.fresh) return null;
    return <aside className="week-note">
      <p className="week-note-label">{t.noteClue(week.clue.number)}</p>
      <p className="week-note-text">{week.clue.text[locale]}</p>
      <NavigationLink href="/weekly">{t.title}</NavigationLink>
    </aside>;
  }
  if (week.guessKm !== null && week.guessKm !== undefined) return null;
  return <aside className="week-note" data-guess>
    <p className="week-note-label">{t.noteGuess}</p>
    <p className="week-note-text">{t.noteGuessLine(week.held)}</p>
    <NavigationLink href="/weekly">{t.guess}</NavigationLink>
  </aside>;
}
