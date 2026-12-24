"use client";

import { useLocale, useText } from "@/i18n/context";
import { groupedCount } from "@/ui/result-format";
import type { Localized } from "@/i18n/locale";
import type { DailyRef } from "@/games/types";
import type { DayView } from "@/types/day";
import { Clay } from "@/ui/clay";
import { Countdown } from "@/ui/countdown";
import { NavigationLink } from "@/ui/navigation-link";
import { ordinal } from "@/ui/result-format";
import { ShareButton } from "@/ui/share-button";
import { useWeekLine } from "@/features/weekly/week-note";
import { DayMarks } from "./next-game";
import "./next-game.css";

interface Words { title: string; standing: (place: string, of: number, points: string) => string; share: string; shareShort: string; week: string; weekLine: string; party: string; partyLine: string; practice: string; practiceLine: string; more: string }

const TEXT: Localized<Words> = {
  en: { title: "All nine played", standing: (place, of, points) => `${place} of ${of} · ${points} points`, share: "Share your day", shareShort: "Share", week: "This week’s place", weekLine: "One place, four clues, one guess", party: "Play with friends", partyLine: "One code, up to twelve players", practice: "Practice", practiceLine: "New boards as often as you like", more: "More to play" },
  de: { title: "Alle neun gespielt", standing: (place, of, points) => `${place} von ${of} · ${points} Punkte`, share: "Deinen Tag teilen", shareShort: "Teilen", week: "Der Ort der Woche", weekLine: "Ein Ort, vier Hinweise, ein Tipp", party: "Mit Freunden spielen", partyLine: "Ein Code, bis zu zwölf Leute", practice: "Üben", practiceLine: "Neue Runden, so oft du magst", more: "Mehr zum Spielen" },
};

interface DayDoneProps {
  dailies: readonly DailyRef[];
  streak: number;
  day: DayView | null | undefined;
  share: string;
  resetAt: number;
  serverNow: number;
  source: "home" | "result";
}

/**
 * What is open until midnight. In the card of the finished day it is one line of links; a low phone, where that card is
 * docked and has no room for them, finds the same three as rows right under its board.
 */
export function DayDoneMore({ day }: { day: DayView | null | undefined }) {
  const t = useText(TEXT);
  // What the week really has for this device today; the fixed line only while that is unknown.
  const weekLine = useWeekLine(day?.week);
  return <nav className="day-done-more" aria-label={t.more}>
    <NavigationLink href="/weekly"><b>{t.week}</b><small>{weekLine ?? t.weekLine}</small></NavigationLink>
    <NavigationLink href="/party"><b>{t.party}</b><small>{t.partyLine}</small></NavigationLink>
    <NavigationLink href="/practice"><b>{t.practice}</b><small>{t.practiceLine}</small></NavigationLink>
  </nav>;
}

/** The end of the day: the place it earned, the one thing worth sending, and what is open until midnight. */
export function DayDone({ dailies, streak, day, share, resetAt, serverNow, source }: DayDoneProps) {
  const locale = useLocale();
  const t = useText(TEXT);
  // Nine games and not one point: there is no place to tell.
  const you = day?.available && day.you.points > 0 ? day.you : null;
  return <section className="next-game day-done-card">
    <DayMarks dailies={dailies} played={new Set(dailies.map(daily => daily.slug))} streak={streak} />
    <div className="day-done-body">
      <Clay object={you?.rank && you.rank <= 3 ? (["cl-20", "cl-21", "cl-22"] as const)[you.rank - 1] : "cl-20"} sizes="72px" loading="eager" />
      <div className="next-game-copy"><b>{t.title}</b>{you?.rank ? <span className="num">{t.standing(ordinal(you.rank, locale), you.of, groupedCount(you.points, locale))}</span> : null}
        <Countdown resetAt={resetAt} serverNow={serverNow} label="New boards in" /></div>
    </div>
    <ShareButton variant="primary" block label={<><span className="day-done-long">{t.share}</span><span className="day-done-short" aria-hidden="true">{t.shareShort}</span></>} kind="day" source={source} text={share} />
    <DayDoneMore day={day} />
  </section>;
}
