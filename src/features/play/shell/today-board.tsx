"use client";

import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useLocale, useText } from "@/i18n/context";
import type { Localized } from "@/i18n/locale";
import { flagPlaceByIso3 } from "@/lib/data/flag-places";
import type { BoardScore, BoardView, Cut, DayPlayer, DayView } from "@/types/day";
import type { ServerGameRun } from "@/types/server";
import { ChevronRightIcon } from "@/ui/icons/chevron-right";
import { NavigationLink } from "@/ui/navigation-link";
import { PlayerFlag } from "@/ui/player-flag";
import { RankMarker } from "@/ui/rank-marker";
import { boardResult, gameTitle, isChosenName, playerName } from "./board-words";
import { rowsOf, type GameRow } from "./game-rows";
import { NameRow, NameSheet } from "./name-entry";
import type { LiveScore } from "./types";
import { useClimb } from "./use-climb";
import "./today-board.css";

interface Words {
  title: string; players: (count: number) => string; game: string; all: string; switchLabel: string; you: string; playing: string; yours: string; saving: string; review: string;
  gap: (count: number) => string; missed: (count: number, more: boolean) => string; empty: string; emptyAll: string; yesterday: string; showAll: (count: number) => string; showMore: string; showLess: string;
  full: string; fullAll: string; change: string; unread: string; note: string; ofNine: (done: number) => string; points: string; join: string; noResult: string;
}

const TEXT: Localized<Words> = {
  en: {
    title: "Today’s board", players: count => `${count} ${count === 1 ? "player" : "players"}`, game: "This game", all: "All nine", switchLabel: "Which board", you: "You", playing: "playing now", yours: "your row", saving: "saving",
    review: "name under review", gap: count => `${count} more`, missed: (count, more) => `${count}${more ? " more" : ""} did not find it`, empty: "Nobody has finished this one today. Your result opens the board.", emptyAll: "Nobody has played today yet. Any game puts you on top.",
    yesterday: "Yesterday", showAll: count => `Show all ${count}`, showMore: "Show more", showLess: "Show less", full: "Whole leaderboard", fullAll: "Whole day", change: "Change my name", unread: "Today’s board cannot be read right now. Your result is safe.",
    note: "No account. Only your name and flag are shown.", ofNine: done => `${done} of 9 games`, points: "points", join: "Put your name on the board", noResult: "no result yet",
  },
  de: {
    title: "Bestenliste von heute", players: count => `${count} ${count === 1 ? "Person" : "Leute"}`, game: "Dieses Spiel", all: "Alle neun", switchLabel: "Welche Liste", you: "Du", playing: "spielst gerade", yours: "deine Zeile", saving: "wird gespeichert",
    review: "Name wird geprüft", gap: count => `${count} weitere`, missed: (count, more) => `${count}${more ? " weitere" : ""} nicht gefunden`, empty: "Heute ist hier noch niemand fertig. Dein Ergebnis eröffnet die Liste.", emptyAll: "Heute hat noch niemand gespielt. Mit jedem Spiel stehst du ganz oben.",
    yesterday: "Gestern", showAll: count => `Alle ${count} zeigen`, showMore: "Mehr zeigen", showLess: "Weniger zeigen", full: "Ganze Bestenliste", fullAll: "Der ganze Tag", change: "Namen ändern", unread: "Die Bestenliste ist gerade nicht erreichbar. Dein Ergebnis ist sicher.",
    note: "Kein Konto. Zu sehen sind nur dein Name und deine Flagge.", ofNine: done => `${done} von 9 Spielen`, points: "Punkte", join: "Trag dich in die Bestenliste ein", noResult: "noch kein Ergebnis",
  },
};

/** A finished daily of this device, with what a name needs. */
export interface BoardEntry {
  run: ServerGameRun;
  name: string | null;
  onNamed(run: ServerGameRun, name: string | null): void;
}

export interface TodayBoardProps {
  day: DayView | null | undefined;
  /** The daily on screen; null on a page without one. */
  slug: string | null;
  /** The game is on: where the running result would stand. */
  live?: LiveScore | null;
  /** The game is over and saved. */
  entry?: BoardEntry | null;
  /** The first screen of a phone result shows the leader and the rows around you; a tap opens the rest. */
  compact?: boolean;
  /** The result has just been made here: your row lands last. */
  fresh?: boolean;
  headingLevel?: 2 | 3;
  /** The heading names a sheet around the board. */
  headingId?: string;
}

/** Other results today below which yesterday's board keeps the page company. */
const FEW = 3;
const YESTERDAY_ROWS = 5;

/**
 * A board never scrolls inside itself. One with more rows than its place has room for is a short list: the three
 * leaders, a line that counts who is left out, the rows around you, a line for the rest. It is ten lines tall, eight
 * in a low window, and stays that tall while your row climbs through it. A tall window holds fourteen rows whole.
 */
const SHORT = 10, LOW = 8, TALL = 14, LEADERS = 3;
/** Up to this many rows a board opens whole in its place; a longer one is read on the leaderboard page. */
const OPENS = 60;

/** The rows of the short list that is `lines` tall, as positions in a list of `count` rows; `own` is -1 without a row of yours. */
function shortList(count: number, own: number, lines: number): Set<number> {
  const kept = new Set<number>(), around = lines >= SHORT ? 2 : 1;
  const keep = (from: number, to: number) => { for (let at = Math.max(0, from); at <= Math.min(count - 1, to); at += 1) kept.add(at); };
  if (count <= lines) keep(0, count - 1);
  // Near the top there is nobody to leave out above you: the first rows in one piece, then the line for the rest.
  else if (own < LEADERS + 2 + around) keep(0, lines - 2);
  // Near the end the same from below. A line that stands for one row would take the room of that row.
  else if (own + around >= count - 2) { keep(0, LEADERS - 1); keep(count - (lines - LEADERS - 1), count - 1); }
  else { keep(0, LEADERS - 1); keep(own - around, own + around); }
  return kept;
}

interface Cuts {
  /** Thresholds the board is longer than, as the styles ask for them: `8 10 14`. */
  over: string | undefined;
  /** Rows no layout shows are not drawn at all. */
  drawn: boolean[];
  /** Left out of the first screen of a phone result, of the short list and of the low one. */
  far: boolean[]; out: boolean[]; outLow: boolean[];
  /** Rows left out right before a row, and after the last one: in the short list, in the low one, and by the server alone. */
  gap: number[]; gapLow: number[]; gapAll: readonly number[]; rest: number; restLow: number; restAll: number;
}

/**
 * Which rows each layout shows. `hidden` counts what the server already left out before each row, `total` is the
 * length of the whole board, and `whole` draws every row there is. `asks`: your row holds the name field, and on the
 * first screen of a phone the sentence above that field takes the room of the row above yours.
 */
function cutsOf(hidden: readonly number[], own: number, total: number, whole: boolean, asks = false): Cuts {
  const count = hidden.length, all = hidden.map(() => false);
  // Where each row stands on the whole board.
  let skipped = 0;
  const at = hidden.map((gap, index) => { skipped += gap; return index + skipped; });
  const near = new Set(own < 0 ? [0, 1, 2, 3] : asks ? own < 3 ? [0, 1, 2] : [0, own, own + 1] : own < 4 ? [0, 1, 2, 3] : [0, own - 1, own, own + 1]);
  const far = hidden.map((_, index) => !near.has(index));
  const restAll = count ? Math.max(0, total - 1 - at[count - 1]) : 0;
  if (whole || count <= LOW) return { over: undefined, drawn: hidden.map(() => true), far, out: all, outLow: all, gap: all.map(() => 0), gapLow: all.map(() => 0), gapAll: hidden, rest: 0, restLow: 0, restAll };
  const layout = (lines: number) => {
    const kept = shortList(count, own, lines), gap = hidden.map(() => 0);
    let last = -1;
    for (const index of [...kept].sort((a, b) => a - b)) { gap[index] = at[index] - (last < 0 ? -1 : at[last]) - 1; last = index; }
    return { kept, gap, rest: Math.max(0, total - 1 - (last < 0 ? -1 : at[last])) };
  };
  const short = layout(SHORT), low = layout(LOW);
  return {
    over: [LOW, SHORT, TALL].filter(lines => count > lines).join(" "),
    drawn: hidden.map((_, index) => count <= TALL || short.kept.has(index) || low.kept.has(index) || near.has(index)),
    far, out: hidden.map((_, index) => !short.kept.has(index)), outLow: hidden.map((_, index) => !low.kept.has(index)),
    gap: short.gap, gapLow: low.gap, gapAll: hidden, rest: short.rest, restLow: low.rest, restAll,
  };
}

/**
 * The lines that count who is left out before a row. Each layout has its own (`data-gap`), and the styles show the one
 * of the layout that stands: `all` where every drawn row is shown, `short` and `low` in the two short lists.
 */
function GapLines({ cuts, index, t }: { cuts: Cuts; index: number; t: Pick<Words, "gap"> }) {
  const all = cuts.gapAll[index], short = cuts.gap[index], low = cuts.gapLow[index];
  return <>
    {all ? <li className="today-gap" data-gap="all" data-key="gap-above" data-far={cuts.far[index] || undefined}>{t.gap(all)}</li> : null}
    {short ? <li className="today-gap" data-gap="short" data-key="gap-above">{t.gap(short)}</li> : null}
    {low ? <li className="today-gap" data-gap="low" data-key="gap-above">{t.gap(low)}</li> : null}
  </>;
}

function RestLines({ cuts, t }: { cuts: Cuts; t: Pick<Words, "gap"> }) {
  return <>
    {cuts.restAll ? <li className="today-gap" data-gap="all" data-key="gap-below" data-far>{t.gap(cuts.restAll)}</li> : null}
    {cuts.rest ? <li className="today-gap" data-gap="short" data-key="gap-below">{t.gap(cuts.rest)}</li> : null}
    {cuts.restLow ? <li className="today-gap" data-gap="low" data-key="gap-below">{t.gap(cuts.restLow)}</li> : null}
  </>;
}

/** Today's table beside every game: who played, how well, and your own row, which is also where your name goes. */
export function TodayBoard({ day, slug, live, entry, compact, fresh, headingLevel = 2, headingId }: TodayBoardProps) {
  const t = useText(TEXT);
  const [tab, setTab] = useState<"game" | "all">(slug ? "game" : "all");
  const [open, setOpen] = useState(false);
  const Heading = headingLevel === 2 ? "h2" : "h3";
  if (!day?.available) return <section className="today"><header className="today-head"><Heading id={headingId}>{t.title}</Heading></header><p className="today-empty">{t.unread}</p></section>;
  const board = tab === "game" ? day.board : null;
  // `of` counts this device even before its first game.
  const count = board ? board.players : day.you.rank ? day.you.of : day.you.of - 1;
  const others = day.board ? day.board.rows.filter(row => !row.you).length : 0;
  // Hardly anybody yet: yesterday's board shows what there is to beat.
  const yesterday = board && others < FEW ? day.yesterday : null;
  const rows = board ? rowsOf(board, live) : [];
  // A board the server has cut is read whole on its own page.
  const listed = board ? rows.filter(row => row.kind !== "missed").length : day.rows.length;
  const complete = board ? !board.sorts : !day.rows.some(row => row.gap) && day.rows.length >= count;
  const opens = complete && listed <= OPENS, whole = open && opens;
  const more = listed > 4 ? opens ? t.showAll(Math.max(count, listed)) : t.showMore : yesterday ? t.yesterday : null;
  return <section className="today" data-tab={tab} data-compact={compact && !open || undefined} data-open={open || undefined} data-opens={opens || undefined} data-fresh={fresh || undefined}>
    <header className="today-head">
      <Heading id={headingId}>{t.title}</Heading>
      {count > 0 ? <span className="today-count num">{t.players(count)}</span> : null}
    </header>
    {slug ? <div className="today-tabs" role="group" aria-label={t.switchLabel}>
      <button type="button" aria-pressed={tab === "game"} onClick={() => setTab("game")}>{t.game}</button>
      <button type="button" aria-pressed={tab === "all"} onClick={() => setTab("all")}>{t.all}</button>
    </div> : null}
    {board ? <GameRows board={board} rows={rows} whole={whole} entry={entry} t={t} /> : <DayRows day={day} whole={whole} total={count} t={t} />}
    {yesterday ? <div className="today-yesterday">
      <h3>{t.yesterday}</h3>
      <ol className="today-rows">{yesterday.rows.slice(0, YESTERDAY_ROWS).map((row, index) => <ScoreRow key={index} row={row} slug={yesterday.slug} t={t} />)}</ol>
    </div> : null}
    <footer className="today-foot">
      {more ? <button type="button" className="btn btn-tertiary today-more" data-rows={listed > 4 || undefined} aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? t.showLess : more}</button> : null}
      <NavigationLink href={board && slug ? `/games/${slug}/leaderboard` : "/leaderboard"} className="today-full">{board ? t.full : t.fullAll}<ChevronRightIcon size={16} /></NavigationLink>
      {entry && isChosenName(entry.name) ? <ChangeName {...entry} label={t.change} /> : null}
    </footer>
  </section>;

}

function GameRows({ board, rows, whole, entry, t }: { board: BoardView; rows: GameRow[]; whole: boolean; entry?: BoardEntry | null; t: Words }) {
  const locale = useLocale();
  const list = useRef<HTMLOListElement>(null);
  const scored = rows.filter((row): row is Exclude<GameRow, { kind: "missed" }> => row.kind !== "missed"), missed = rows.find(row => row.kind === "missed");
  const own = scored.findIndex(row => row.kind === "you" || !!row.row.you);
  const lost = missed?.kind === "missed" ? missed.count : 0;
  const total = board.players - lost + (scored.some(row => row.kind === "you") ? 1 : 0);
  const cuts = cutsOf(scored.map(row => row.kind === "score" ? row.row.gap ?? 0 : row.gap), own, total, whole, !!entry && !isChosenName(entry.name));
  useClimb(list, own, rows.length, whole);
  if (!rows.length) return <p className="today-empty">{t.empty}</p>;
  let shown = 0;
  return <ol ref={list} className="today-rows" data-over={cuts.over} aria-label={gameTitle(board.slug)}>
    {scored.map((row, index) => {
      if (!cuts.drawn[index]) return null;
      const far = cuts.far[index] || undefined, out = cuts.out[index] || undefined, outLow = cuts.outLow[index] || undefined;
      const order = out ? shown : shown++;
      return <Fragment key={row.key}>
        <GapLines cuts={cuts} index={index} t={t} />
        {row.kind === "you" ? <li className="today-row" data-key="you" data-you data-live data-far={far} data-out={out} data-out-low={outLow}>
          {row.rank === null ? <span className="rank-marker" /> : <RankMarker rank={row.rank} locale={locale} spoken />}
          <span className="today-name"><b>{t.you}</b><small>{t.playing}</small></span>
          <b className="today-score num">{row.value === null ? <><span aria-hidden="true">–</span><span className="sr-only">{t.noResult}</span></> : row.value}</b>
        </li> : <ScoreRow row={row.row} name={row.key} slug={board.slug} t={t} far={far} out={out} outLow={outLow} entry={row.row.you ? entry : null} index={order} />}
      </Fragment>;
    })}
    <RestLines cuts={cuts} t={t} />
    {missed?.kind === "missed" ? <li className="today-gap" data-key="missed" data-far={!(own < 4 ? scored.length <= 3 : scored.length === own + 1) || undefined}>{t.missed(missed.count, missed.more)}</li> : null}
  </ol>;
}

function ScoreRow({ row, name: key, slug, t, far, out, outLow, entry, index }: { row: Cut<BoardScore>; name?: string; slug: string; t: Words; far?: true; out?: true; outLow?: true; entry?: BoardEntry | null; index?: number }) {
  const locale = useLocale();
  const named = entry ? isChosenName(entry.name) : isChosenName(row.name);
  const hidden = !!entry?.run.moderationHidden;
  // The form gives way to the name: the row takes the focus the form had, and comes back into view if it left it.
  const own = useRef<HTMLLIElement>(null), before = useRef(named);
  useEffect(() => {
    if (named && !before.current && entry) {
      own.current?.focus({ preventScroll: true });
      // In view already, as on every wide screen: the page stays where it is.
      const box = own.current?.getBoundingClientRect();
      if (box && (box.top < 72 || box.bottom > window.innerHeight - 120)) own.current?.scrollIntoView({ block: "center", behavior: "instant" });
    }
    before.current = named;
  }, [named, entry]);
  const flag = row.you ? entry && named ? flagPlaceByIso3(entry.run.placeCountry)?.iso2 ?? null : named ? row.iso2 : null : row.iso2;
  const result = boardResult(slug, row.display, locale);
  return <li ref={own} tabIndex={entry ? -1 : undefined} className="today-row" data-key={key} data-you={row.you} data-far={far} data-out={out} data-out-low={outLow} style={index === undefined ? undefined : { "--i": Math.min(index, 12) } as CSSProperties}>
    <RankMarker rank={row.rank} locale={locale} spoken />
    <span className="today-name">{row.you && !named ? null : <PlayerFlag iso2={flag} />}<b>{row.you && !named ? t.you : playerName(entry && named ? entry.name : row.name, locale)}</b>
      {row.you && named ? <small>{hidden ? t.review : t.you}</small> : null}</span>
    <b className="today-score num" data-words={/^\D+$/.test(result) || undefined}>{result}</b>
    {row.you && entry && !named ? <div className="today-join"><NameRow {...entry} title={t.join} /><small>{t.note}</small></div> : null}
  </li>;
}

/** The day across all nine: every player's games as nine marks and the sum of the points. */
function DayRows({ day, whole, total, t }: { day: DayView; whole: boolean; total: number; t: Words }) {
  const list = useRef<HTMLOListElement>(null);
  const own = day.rows.findIndex(row => row.you);
  const cuts = cutsOf(day.rows.map(row => row.gap ?? 0), own, total, whole);
  useClimb(list, own, day.rows.length, whole);
  if (!day.rows.length) return <p className="today-empty">{t.emptyAll}</p>;
  return <ol ref={list} className="today-rows" data-over={cuts.over}>
    {day.rows.map((row, index) => cuts.drawn[index] ? <Fragment key={index}>
      <GapLines cuts={cuts} index={index} t={t} />
      <PlayerRow row={{ ...row, gap: undefined }} day={day} t={t} name={`row-${index}`} out={cuts.out[index] || undefined} outLow={cuts.outLow[index] || undefined} />
    </Fragment> : null)}
    <RestLines cuts={cuts} t={t} />
  </ol>;
}

export function PlayerRow({ row, day, t, name: key, out, outLow }: { row: Cut<DayPlayer>; day: DayView; t: Pick<Words, "gap" | "you" | "ofNine">; name?: string; out?: true; outLow?: true }): ReactNode {
  const locale = useLocale();
  const named = isChosenName(row.name);
  return <>
    {row.gap ? <li className="today-gap">{t.gap(row.gap)}</li> : null}
    <li className="today-row today-player" data-key={key} data-you={row.you} data-out={out} data-out-low={outLow}>
      {/* No point yet, no place: as on the board of a game that brought nothing. */}
      <RankMarker rank={row.points > 0 ? row.rank : null} locale={locale} spoken />
      <span className="today-name">{row.you && !named ? null : <PlayerFlag iso2={row.iso2} />}<b>{row.you && !named ? t.you : playerName(row.name, locale)}</b>{row.you && named ? <small>{t.you}</small> : null}</span>
      <GamePips played={row.games} games={Object.keys(day.games)} label={t.ofNine(row.games.length)} />
      <b className="today-score num">{row.points}</b>
    </li>
  </>;
}

/** One mark per daily in the colour of the game, filled once it is played. */
export function GamePips({ played, games, label }: { played: readonly string[]; games: readonly string[]; label: string }) {
  return <span className="game-pips" role="img" aria-label={label}>{games.map(slug => <i key={slug} data-game={slug} data-on={played.includes(slug) || undefined} />)}</span>;
}

function ChangeName({ label, ...entry }: BoardEntry & { label: string }) {
  const [open, setOpen] = useState(false);
  return <><button type="button" className="btn btn-tertiary" onClick={() => setOpen(true)}>{label}</button><NameSheet {...entry} open={open} onClose={() => setOpen(false)} /></>;
}
