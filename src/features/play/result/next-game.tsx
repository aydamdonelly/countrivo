"use client";

import type { MouseEvent, ReactNode } from "react";
import { gamePresentation } from "@/content/table";
import type { DailyRef } from "@/games/types";
import { useLocale, useText } from "@/i18n/context";
import type { Localized } from "@/i18n/locale";
import { gameHref } from "@/lib/game-href";
import { trackUsage } from "@/lib/usage-events";
import type { DayView } from "@/types/day";
import { Clay, gameClayFrame } from "@/ui/clay";
import { Flame } from "@/ui/flame";
import { GamePlayLink } from "@/ui/game-play-link";
import { playTime } from "@/ui/result-format";
import { gapAhead } from "./day-rise";
import "./next-game.css";
import { GameName } from "@/ui/game-name";

interface Words {
  next: (position: number, total: number) => string;
  play: string;
  playGame: (title: string) => string;
  count: (done: number, total: number) => string;
  streak: (days: number) => string;
  first: string;
}

const TEXT: Localized<Words> = {
  en: { next: (position, total) => `Next · ${position} of ${total}`, play: "Play", playGame: title => `Play ${title}`, count: (done, total) => `${done} of ${total} played today`, streak: days => `${days} days in a row`, first: "Today’s first game" },
  de: { next: (position, total) => `Weiter · ${position} von ${total}`, play: "Spielen", playGame: title => `${title} spielen`, count: (done, total) => `${done} von ${total} heute gespielt`, streak: days => `${days} Tage in Folge`, first: "Erstes Spiel heute" },
};

/** The day in nine small discs, each in its game's colour once it is played, and the streak at the end of the line. */
export function DayMarks({ dailies, played, next, streak }: { dailies: readonly DailyRef[]; played: ReadonlySet<string>; next?: string; streak: number }) {
  const t = useText(TEXT);
  return <p className="day-marks">
    <span className="day-marks-row" role="img" aria-label={t.count(dailies.filter(daily => played.has(daily.slug)).length, dailies.length)}>
      {dailies.map(daily => <i key={daily.slug} data-game={daily.slug} data-on={played.has(daily.slug) || undefined} data-next={daily.slug === next || undefined} />)}
    </span>
    {streak > 1 ? <span className="day-marks-streak" title={t.streak(streak)}><Flame size={15} /><b className="num">{streak}</b><span className="sr-only">{t.streak(streak)}</span></span> : null}
  </p>;
}

export interface NextGameProps {
  next: DailyRef;
  dailies: readonly DailyRef[];
  played: ReadonlySet<string>;
  streak: number;
  day: DayView | null | undefined;
  /** A second action of the view gives the card a quieter button (practice, where "One more" comes first). */
  quiet?: boolean;
  children?: ReactNode;
}

/** The next game in its own colour: what it is, how long it takes, who is just ahead of you. The whole card is the button. */
export function NextGame({ next, dailies, played, streak, day, quiet, children }: NextGameProps) {
  const locale = useLocale();
  const t = useText(TEXT);
  const game = gamePresentation(next.slug, locale);
  if (!game) return null;
  const frame = gameClayFrame(game.clay, game.done);
  const gap = played.size && day?.available ? gapAhead(day.goals[0], locale) : null;
  const tapped = (event: MouseEvent<HTMLElement>) => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    trackUsage("game_control", { source: "result", action: "next", targetGame: next.slug });
  };
  return <section className="next-game" data-quiet={quiet || undefined}>
    {children}
    <DayMarks dailies={dailies} played={played} next={next.slug} streak={streak} />
    <div onClickCapture={tapped}>
      <GamePlayLink slug={next.slug} href={gameHref(next.slug)} prefetch warmOnRender ariaLabel={t.playGame(game.title)} className="next-game-card">
        <span className="next-game-body" data-game={next.slug}>
          <Clay object={game.clay} state={frame.state} tone={frame.tone} sizes="56px" loading="eager" />
          <span className="next-game-copy">
            <small>{played.size ? t.next(played.size + 1, dailies.length) : t.first} · {playTime(game.seconds, locale)}</small>
            <b><GameName>{game.title}</GameName></b>
            <span>{gap ?? game.action}</span>
          </span>
          <span className="next-game-go" aria-hidden="true"><span>{t.play}</span><span>{t.playGame(game.title)}</span></span>
        </span>
      </GamePlayLink>
    </div>
  </section>;
}
