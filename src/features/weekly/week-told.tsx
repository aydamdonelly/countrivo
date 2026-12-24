/*
 * A place told in full: its name, how far off this device was, the map with both points, the story with its source
 * and the nearest guesses. Used for this week once the device has guessed and for last week, which is open to all.
 * No hooks: it renders on the server for the page and inside the client round after a guess.
 */
import type { ReactNode } from "react";
import type { Locale } from "@/i18n/locale";
import { onTheSpot } from "@/lib/weekly/distance";
import type { WeekBoard, WeekReveal } from "@/lib/weekly/types";
import { Flag } from "@/ui/flag";
import { PlayerFlag } from "@/ui/player-flag";
import { groupedCount } from "@/ui/result-format";
import { WeekMap } from "./week-map";
import { km } from "./note-words";
import { rankLine, WEEK_TEXT, weekRange } from "./words";

interface WeekToldProps {
  locale: Locale;
  reveal: WeekReveal;
  board: WeekBoard | null;
  /** Last week's place rather than the running one. */
  last?: boolean;
  /** `h1` when the place is the page's subject, `h2` below another heading. */
  level?: "h1" | "h2";
  /** Share, the way on and what else belongs under the story. */
  children?: ReactNode;
  note?: string;
}

export function Coordinates({ lat, lon }: { lat: number; lon: number }) {
  return <span className="num">{Math.abs(lat).toFixed(2)}° {lat >= 0 ? "N" : "S"}, {Math.abs(lon).toFixed(2)}° {lon >= 0 ? "E" : "W"}</span>;
}

export function WeekStory({ locale, reveal }: { locale: Locale; reveal: WeekReveal }) {
  const t = WEEK_TEXT[locale];
  return <section className="week-story">
    <h3>{reveal.title}</h3>
    {reveal.story.split(/\n{2,}/).map((part, index) => <p key={index}>{part}</p>)}
    <p className="week-source">{t.source}: <a href={reveal.source.url} target="_blank" rel="noreferrer">{reveal.source.label}</a></p>
  </section>;
}

export function WeekTold({ locale, reveal, board, last = false, level = "h2", children, note }: WeekToldProps) {
  const t = WEEK_TEXT[locale];
  const you = board?.you ?? null;
  const Heading = level;
  const count = board?.count ?? 0;
  const spot = you ? onTheSpot(you.km, reveal.spotKm) : false;
  return <article className="week-told" data-last={last || undefined}>
    <div className="week-told-text">
      <header className="week-told-head">
        <p className="week-kicker">{last ? t.lastTitle : t.title} · <span className="num">{weekRange(reveal.weekKey, locale)}</span></p>
        <Heading className="week-name">{reveal.name}</Heading>
        <p className="week-where">{reveal.countries.map(country => <span key={country.iso2}><Flag iso2={country.iso2} size="xs" alt="" />{country.name}</span>)}<Coordinates lat={reveal.lat} lon={reveal.lon} /></p>
      </header>
      {you ? <p className="week-off" role="status">
        <b className="num">{spot ? t.spot : t.off(km(you.km, locale))}</b>
        {spot || you.rank !== null ? <span className="num">{[spot ? t.off(km(you.km, locale)) : "", you.rank === null ? "" : rankLine(t, locale, you.rank, count, last)].filter(Boolean).join(" · ")}</span> : null}
      </p> : board && last ? <p className="week-count num">{count > 0 && board.rows[0] ? t.nearestOne(groupedCount(count, locale), km(board.rows[0].km, locale)) : t.nobody}</p> : null}
      {you?.rank === null && !last ? <p className="week-told-note">{t.joins}</p> : null}
      {note ? <p className="week-told-note">{note}</p> : null}
      <WeekStory locale={locale} reveal={reveal} />
    </div>
    <div className="week-told-side">
      <WeekMap pin={you ? { lat: you.lat, lon: you.lon } : null} place={{ lat: reveal.lat, lon: reveal.lon }} placeName={reveal.name} />
      {board && board.rows.length ? <section className="week-board">
        <h3>{t.nearest}</h3>
        <ol>{board.rows.map((row, index) => <li key={index} data-you={row.you || undefined}>
          <span className="week-board-rank num">{row.rank}</span>
          <PlayerFlag iso2={row.iso2} />
          <span className="week-board-name"><b>{row.name ?? t.guest}</b>{row.you ? <i>{t.you}</i> : null}</span>
          <span className="week-board-km num">{km(row.km, locale)} km</span>
        </li>)}</ol>
      </section> : null}
      {children}
    </div>
  </article>;
}
