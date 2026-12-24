"use client";

import { useState, type ReactNode } from "react";
import { useLocale, useText } from "@/i18n/context";
import type { Locale, Localized } from "@/i18n/locale";
import { raceAt } from "@/lib/day-table";
import type { BoardView, DayView } from "@/types/day";
import { ChevronRightIcon } from "@/ui/icons/chevron-right";
import { ordinal } from "@/ui/result-format";
import { Sheet } from "@/ui/sheet";
import { boardResult, fullResult, isChosenName, playerName } from "./board-words";
import type { LiveScore } from "./types";

interface Words {
  first: string;
  firstSoFar: string;
  played: (count: number) => string;
  best: (name: string | null, result: string) => string;
  yesterday: (name: string | null, result: string) => string;
  /** GeoWordle on a day on which no one has got there. */
  unfound: string;
  yesterdayUnfound: string;
  place: (place: string, of: number) => string;
  next: (name: string, result: string) => string;
  ahead: (count: number) => string;
  open: string;
  close: string;
}

const TEXT: Localized<Words> = {
  en: {
    first: "Be the first today", firstSoFar: "You are the first today",
    played: count => `${count} played today`, best: (name, result) => name ? `best: ${name}, ${result}` : `best: ${result}`,
    yesterday: (name, result) => name ? `Yesterday’s best: ${name}, ${result}` : `Yesterday’s best: ${result}`,
    unfound: "nobody has found it yet", yesterdayUnfound: "Nobody found it yesterday",
    place: (place, of) => `${place} of ${of} so far`, next: (name, result) => `next: ${name}, ${result}`, ahead: count => `ahead of all ${count}`,
    open: "Open today’s board", close: "Back to the game",
  },
  de: {
    first: "Mach heute den Anfang", firstSoFar: "Heute bist du zuerst dran",
    played: count => `${count} heute gespielt`, best: (name, result) => name ? `am besten: ${name}, ${result}` : `am besten: ${result}`,
    yesterday: (name, result) => name ? `Gestern am besten: ${name}, ${result}` : `Gestern am besten: ${result}`,
    unfound: "noch nicht gefunden", yesterdayUnfound: "Gestern hat es niemand gefunden",
    place: (place, of) => `${place} von ${of} bisher`, next: (name, result) => `als Nächstes: ${name}, ${result}`, ahead: count => `vor allen ${count}`,
    open: "Bestenliste von heute öffnen", close: "Zurück zum Spiel",
  },
};

/** The two halves of the line: what is true now, and who or what comes next. */
export function raceWords(day: DayView | null | undefined, score: LiveScore | undefined, started: boolean, t: Words, locale: Locale): [string, string | null] {
  const board = day?.board;
  if (!board) return ["", null];
  const others = board.rows.some(row => row.you) ? board.players - 1 : board.players;
  if (!others) return [started ? t.firstSoFar : t.first, day?.yesterday ? bestOf(day.yesterday, t.yesterday, t.yesterdayUnfound, locale) : null];
  if (!started || !score || score.sort === null) return [t.played(others), bestOf(board, t.best, t.unfound, locale)];
  const race = raceAt(board, score.sort);
  return [t.place(ordinal(race.rank, locale), race.others + 1),
    race.next ? t.next(playerName(race.next.name, locale), boardResult(board.slug, race.next.display, locale)) : t.ahead(race.others)];
}

function bestOf(board: BoardView, say: (name: string | null, result: string) => string, unfound: string, locale: Locale): string | null {
  const top = board.rows.find(row => !row.you);
  if (!top || top.rank === null) return top && board.slug === "geo-wordle" ? unfound : null;
  // Told with a name when somebody who gave one shares the best result.
  const named = board.rows.find(row => !row.you && row.sort === top.sort && isChosenName(row.name));
  // The line is short: `467` under a game that counts to 600 says enough, `4/6` alone does not.
  return say(named?.name ?? null, board.slug === "geo-wordle" ? fullResult(board.slug, top.display, locale) : boardResult(board.slug, top.display, locale));
}

interface RaceLineProps {
  day: DayView | null | undefined;
  score?: LiveScore;
  /** At least one round is decided. */
  started: boolean;
  /** Today's board, for the sheet the line opens on a phone. */
  board: ReactNode;
}

/** One line under the band of a running game: where you would stand right now and who is next. A tap opens today's board. */
export function RaceLine({ day, score, started, board }: RaceLineProps) {
  const locale = useLocale();
  const t = useText(TEXT);
  const [open, setOpen] = useState(false);
  // A better place than a moment ago is told by the line itself: the number comes up in ember once.
  const rank = day?.available && day.board && started && score && score.sort !== null ? raceAt(day.board, score.sort).rank : null;
  const [last, setLast] = useState(rank);
  const [climbs, setClimbs] = useState(0);
  if (rank !== last) {
    setLast(rank);
    if (rank !== null && last !== null && rank < last) setClimbs(climbs + 1);
  }
  if (!day?.available || !day.board) return null;
  const [now, next] = raceWords(day, score, started, t, locale);
  return <>
    <button type="button" className="play-race" aria-haspopup="dialog" aria-label={`${now}${next ? `, ${next}` : ""}. ${t.open}`} onClick={() => setOpen(true)}>
      <span className="race-text"><span key={climbs} className="race-now" data-climbed={climbs > 0 || undefined}>{now}</span>{next ? <> <span className="race-next">{next}</span></> : null}</span><ChevronRightIcon size={16} />
    </button>
    <Sheet open={open} onClose={() => setOpen(false)} labelledBy="race-board-title" className="race-sheet">
      {board}
      <button type="button" className="btn btn-primary btn-block" onClick={() => setOpen(false)}>{t.close}</button>
    </Sheet>
  </>;
}
