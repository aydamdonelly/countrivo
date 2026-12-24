"use client";

import type { ReactNode } from "react";
import { gamePresentation } from "@/content/table";
import type { DailyRef } from "@/games/types";
import { useLocale, useText } from "@/i18n/context";
import type { Locale, Localized } from "@/i18n/locale";
import { placeTells } from "@/lib/day-table";
import { gameHref } from "@/lib/game-href";
import type { DayView } from "@/types/day";
import { Clay, gameClayFrame } from "@/ui/clay";
import { Countdown } from "@/ui/countdown";
import { GamePlayLink } from "@/ui/game-play-link";
import { aboutMinutes, discTime, ordinal, playTime } from "@/ui/result-format";
import { boardResult } from "./board-words";
import { GameName } from "@/ui/game-name";

interface Words {
  title: string;
  fresh: string;
  count: (done: number, total: number) => string;
  standing: (place: string, of: number, points: number) => string;
  place: (place: string, of: number) => string;
  /** `time` is `about 9 minutes` (aboutMinutes). */
  all: (time: string) => string;
  left: (time: string) => string;
  last: string;
  done: string;
  now: string;
  next: string;
  of: (place: string, players: number) => string;
  open: (title: string) => string;
}

const TEXT: Localized<Words> = {
  en: {
    title: "Today", fresh: "Nine games a day", count: (done, total) => `${done} of ${total} played`,
    standing: (place, of, points) => `${place} of ${of} so far with ${points} points`, place: (place, of) => `${place} of ${of} so far`, all: time => `All nine take ${time}`,
    left: time => `${time.charAt(0).toUpperCase()}${time.slice(1)} left`, last: "One short game left", done: "All nine played",
    now: "now", next: "next", of: (place, players) => `${place} of ${players}`, open: title => `Today’s ${title}`,
  },
  de: {
    title: "Heute", fresh: "Neun Spiele am Tag", count: (done, total) => `${done} von ${total} gespielt`,
    standing: (place, of, points) => `${place} von ${of} bisher mit ${points} Punkten`, place: (place, of) => `bisher ${place} von ${of}`, all: time => `Alle neun dauern ${time}`,
    left: time => `Noch ${time}`, last: "Noch ein kurzes Spiel", done: "Alle neun gespielt",
    now: "jetzt", next: "weiter", of: (place, players) => `${place} von ${players}`, open: title => `${title} von heute`,
  },
};

/** Under a disc there is room for a figure: a country that was not found is a dash. */
function shortResult(slug: string, score: string, locale: Locale): string {
  return score.startsWith("X") ? "–" : boardResult(slug, score, locale);
}

export interface DayChainProps {
  dailies: readonly DailyRef[];
  day: DayView | null | undefined;
  /** This device's finished scores today by slug, as stored. */
  scores: Readonly<Record<string, string>>;
  /** The game on screen. */
  current?: string;
  /** The game on screen is over. */
  finished?: boolean;
  /** The one to play after it. */
  next?: string;
  resetAt: number;
  serverNow: number;
  /** The chain heads the home page: its first line is the page's headline, and a phone shows the nine as a strip. */
  home?: boolean;
  intro?: { title: string; line: string };
}

/** The day as a chain of nine: what is done with its result and place, where you are, what comes next, how long it takes. */
export function DayChain({ dailies, day, scores, current, finished, next, resetAt, serverNow, home, intro }: DayChainProps) {
  const locale = useLocale();
  const t = useText(TEXT);
  const done = dailies.filter(daily => scores[daily.slug]);
  const open = dailies.filter(daily => !scores[daily.slug]);
  const time = aboutMinutes(open.reduce((sum, daily) => sum + (gamePresentation(daily.slug)?.seconds ?? 60), 0), locale);
  const you = day?.available ? day.you : null;
  const Title = home ? "h1" : "h2";
  const tells = !!you && placeTells(you);
  const standing = done.length && tells && you?.rank ? <span className="chain-place"> · {t.place(ordinal(you.rank, locale), you.of)}</span> : null;
  return <nav className="chain" aria-label={t.title}>
    <header className="chain-head">
      <Title>{intro?.title ?? (done.length ? t.title : t.fresh)}</Title>
      <p>{intro?.line ?? <>{done.length ? t.count(done.length, dailies.length) : t.all(time)}{standing}</>}</p>
    </header>
    {home ? <ol className="chain-strip">{dailies.map(daily => {
      const game = gamePresentation(daily.slug, locale);
      if (!game) return null;
      const score = scores[daily.slug], frame = gameClayFrame(game.clay, game.done);
      const state = score ? "done" : daily.slug === current && !finished ? "now" : daily.slug === next ? "next" : "open";
      return <li key={daily.slug} data-game={daily.slug} data-state={state}>
        <GamePlayLink slug={daily.slug} href={gameHref(daily.slug)} prefetch={state === "next" ? "auto" : undefined} ariaLabel={score ? `${game.title}, ${boardResult(daily.slug, score, locale)}` : t.open(game.title)} className="chain-disc">
          <span className="chain-clay"><Clay object={game.clay} state={frame.state} tone={frame.tone} sizes="34px" /></span>
          <small className="num">{score ? shortResult(daily.slug, score, locale) : state === "now" ? t.now : discTime(game.seconds, locale)}</small>
        </GamePlayLink>
      </li>;
    })}</ol> : null}
    <ol className="chain-list">{dailies.map(daily => {
      const game = gamePresentation(daily.slug, locale);
      if (!game) return null;
      const score = scores[daily.slug], own = day?.games[daily.slug];
      const here = daily.slug === current, state = score ? "done" : here && !finished ? "now" : daily.slug === next ? "next" : "open";
      const frame = gameClayFrame(game.clay, game.done);
      let side: ReactNode = playTime(game.seconds, locale);
      if (score) side = <><b className="num">{/^X\b/.test(score) ? "X/6" : boardResult(daily.slug, score, locale)}</b>{own?.you?.rank ? <small>{t.of(ordinal(own.you.rank, locale), own.players)}</small> : null}</>;
      else if (state === "now") side = t.now;
      else if (state === "next") side = <><b>{t.next}</b><small>{playTime(game.seconds, locale)}</small></>;
      return <li key={daily.slug} data-game={daily.slug} data-state={state} data-here={here || undefined}>
        <GamePlayLink slug={daily.slug} href={gameHref(daily.slug)} prefetch={state === "next" ? "auto" : undefined} ariaLabel={t.open(game.title)} className="chain-link">
          <span className="chain-clay"><Clay object={game.clay} state={frame.state} tone={frame.tone} sizes="34px" /></span>
          <span className="chain-name"><GameName>{game.title}</GameName><small>{game.action}</small></span>
          <span className="chain-side">{side}</span>
        </GamePlayLink>
      </li>;
    })}</ol>
    <footer className="chain-foot">
      {tells && you?.rank && done.length ? <p>{t.standing(ordinal(you.rank, locale), you.of, you.points)}</p> : null}
      {done.length ? <p>{open.length > 1 ? t.left(time) : open.length ? t.last : t.done}</p> : null}
      <Countdown resetAt={resetAt} serverNow={serverNow} label="New boards in" />
    </footer>
  </nav>;
}
