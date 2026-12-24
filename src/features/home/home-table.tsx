"use client";

import { GamePips, PlayerRow } from "@/features/play/shell/today-board";
import { useLocale, useText } from "@/i18n/context";
import type { Localized } from "@/i18n/locale";
import type { DayView } from "@/types/day";
import { ChevronRightIcon } from "@/ui/icons/chevron-right";
import { NavigationLink } from "@/ui/navigation-link";
import { groupedCount, ordinal } from "@/ui/result-format";
import "@/features/play/shell/today-board.css";

interface Words {
  title: string;
  players: (count: number) => string;
  standing: (place: string, of: number, points: string) => string;
  seat: string;
  seatLine: string;
  empty: string;
  yesterday: string;
  unread: string;
  full: string;
  gap: (count: number) => string;
  you: string;
  ofNine: (done: number) => string;
  legend: string;
}

const TEXT: Localized<Words> = {
  en: {
    title: "Today’s leaderboard", players: count => `${count} ${count === 1 ? "player" : "players"} so far`,
    standing: (place, of, points) => `You are ${place} of ${of} so far with ${points} points`,
    seat: "Your seat is free", seatLine: "Play one game and you are on the board. A name is optional.",
    empty: "Nobody has played today yet. Any game puts you on top.", yesterday: "Yesterday",
    unread: "Today’s leaderboard cannot be read right now. Your results are safe.", full: "Whole leaderboard",
    gap: count => `${count} more`, you: "You", ofNine: done => `${done} of 9 games`, legend: "All nine games together. Each game gives up to 100 points.",
  },
  de: {
    title: "Bestenliste von heute", players: count => `bisher ${count} ${count === 1 ? "Person" : "Leute"}`,
    standing: (place, of, points) => `Du bist bisher ${place} von ${of} mit ${points} Punkten`,
    seat: "Dein Platz ist frei", seatLine: "Spiel ein Spiel und du stehst auf der Liste. Ein Name ist freiwillig.",
    empty: "Heute hat noch niemand gespielt. Mit jedem Spiel stehst du ganz oben.", yesterday: "Gestern",
    unread: "Die Bestenliste ist gerade nicht erreichbar. Deine Ergebnisse sind sicher.", full: "Ganze Bestenliste",
    gap: count => `${count} weitere`, you: "Du", ofNine: done => `${done} von 9 Spielen`, legend: "Alle neun Spiele zusammen. Jedes Spiel bringt bis zu 100 Punkte.",
  },
};

/** Rows of yesterday that keep a quiet morning company. */
const YESTERDAY_ROWS = 5;

/**
 * Today's table of all nine games on the home: the leaders, the rows around you, and your own row. Before
 * the first game of this device a free seat stands where its row will be. While fewer than three others
 * have played, yesterday's table stands below under its own heading.
 */
export function HomeTable({ day, yesterday }: { day: DayView; yesterday: DayView | null }) {
  const t = useText(TEXT), locale = useLocale();
  if (!day.available) return <section className="home-block home-table" aria-labelledby="home-table"><h2 id="home-table" className="home-h">{t.title}</h2><p className="home-note">{t.unread}</p></section>;
  const players = day.you.rank ? day.you.of : day.you.of - 1;
  const seated = !!day.you.rank;
  return <section className="home-block home-table" aria-labelledby="home-table">
    <header className="home-head">
      <h2 id="home-table" className="home-h">{t.title}</h2>
      {players > 0 ? <span className="home-count num">{t.players(players)}</span> : null}
    </header>
    <p className="home-note">{seated && day.you.rank ? <b>{t.standing(ordinal(day.you.rank, locale), day.you.of, groupedCount(day.you.points, locale))}. </b> : null}{players > 0 ? t.legend : t.empty}</p>
    <ol className="today-rows home-rows">
      {day.rows.map((row, index) => <PlayerRow key={index} row={row} day={day} t={t} />)}
      {seated ? null : <li className="today-row today-player home-seat" data-you>
        <span className="rank-marker"><span className="rank-num" aria-hidden="true">–</span></span>
        <span className="today-name"><b>{t.seat}</b></span>
        <GamePips played={[]} games={Object.keys(day.games)} label={t.ofNine(0)} />
        <b className="today-score num">0</b>
        <small className="home-seat-line">{t.seatLine}</small>
      </li>}
    </ol>
    {yesterday ? <div className="home-yesterday-table">
      <h3>{t.yesterday}</h3>
      <ol className="today-rows home-rows">
        {yesterday.rows.slice(0, YESTERDAY_ROWS).map((row, index) => <PlayerRow key={index} row={{ ...row, gap: undefined }} day={yesterday} t={t} />)}
      </ol>
    </div> : null}
    <NavigationLink href="/leaderboard" className="home-link">{t.full}<ChevronRightIcon size={16} /></NavigationLink>
  </section>;
}
