"use client";

import type { CSSProperties, ReactNode } from "react";
import { gamePresentation } from "@/content/table";
import { useLocale, useText } from "@/i18n/context";
import type { Localized } from "@/i18n/locale";
import type { Mode } from "@/ui/types";
import { Clay, gameClayFrame } from "@/ui/clay";
import { GameHelp } from "@/ui/game-help";
import { ChevronLeftIcon } from "@/ui/icons/chevron-left";
import { NavigationLink } from "@/ui/navigation-link";
import type { LiveScore, Rounds } from "./types";
import { GameName } from "@/ui/game-name";

const TEXT: Localized<{ back: string; practice: string }> = {
  en: { back: "Back to today’s games", practice: "Practice" },
  de: { back: "Zurück zu den Spielen von heute", practice: "Übung" },
};

export interface PlayBarProps {
  slug: string;
  title: string;
  mode: Mode;
  rounds?: Rounds;
  score?: LiveScore;
  /** The heading level: a page that has its own headline above the game asks for 2. */
  level?: 1 | 2;
  /** More for the help sheet, under its three steps. False for a board that borrows a game's colour and is not that game: it shows no help. */
  help?: ReactNode;
  children?: ReactNode;
}

/** The band of a game in its full colour: the way back, the clay object, the name, the rounds, the running score, the help. */
export function PlayBar({ slug, title, mode, rounds, score, level = 1, help, children }: PlayBarProps) {
  const locale = useLocale();
  const t = useText(TEXT);
  const game = gamePresentation(slug, locale);
  const frame = game ? gameClayFrame(game.clay, game.done) : null;
  const Heading = level === 1 ? "h1" : "h2";
  return <header className="play-bar" data-many={rounds && rounds.total >= 8 || undefined} data-marks={rounds ? "" : undefined}
    style={mode === "practice" && rounds ? { "--play-mode": JSON.stringify(t.practice) } as CSSProperties : undefined}>
    <NavigationLink href={mode === "daily" ? "/" : "/practice"} aria-label={t.back} className="play-back"><ChevronLeftIcon size={24} /></NavigationLink>
    {game && frame ? <Clay object={game.clay} state={frame.state} tone={frame.tone} sizes="44px" loading="eager" className="play-bar-clay" /> : null}
    <Heading className="play-title">{title === game?.title ? <GameName>{title}</GameName> : title}{mode === "practice" ? <><span className="sr-only">, </span><small>{t.practice}</small></> : null}</Heading>
    {rounds ? <RoundMarks {...rounds} /> : null}
    {score ? <p className="play-score num"><b key={score.value}>{score.value}</b>{score.of ? <small>{score.of}</small> : null}</p> : null}
    {children}
    {help === false ? null : <GameHelp slug={slug} title={game?.title ?? title}>{help}</GameHelp>}
  </header>;
}

/** One mark per round, the doubled ones taller, so the size of the game and its finale show from the first second. */
export function RoundMarks({ total, done, doubled = [], marks, label }: Rounds) {
  return <span className="round-marks" role="img" aria-label={label}>
    {Array.from({ length: total }, (_, index) => <i key={index} data-doubled={doubled.includes(index) || undefined}
      data-state={index < done ? marks?.[index] ?? "done" : index === done ? "now" : undefined} />)}
  </span>;
}
