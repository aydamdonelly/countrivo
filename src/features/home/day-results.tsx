import { gamePresentation } from "@/content/table";
import { fullResult } from "@/features/play/shell/board-words";
import type { DailyRef } from "@/games/types";
import type { Locale, Localized } from "@/i18n/locale";
import { gameHref } from "@/lib/game-href";
import type { DayView } from "@/types/day";
import { Clay, gameClayFrame } from "@/ui/clay";
import { GamePlayLink } from "@/ui/game-play-link";
import { ChevronRightIcon } from "@/ui/icons/chevron-right";
import { ordinal } from "@/ui/result-format";
import { GameName } from "@/ui/game-name";

interface Words {
  place: (place: string, of: number) => string;
  points: (points: number) => string;
  see: (title: string, result: string) => string;
}

const TEXT: Localized<Words> = {
  en: { place: (place, of) => `${place} of ${of} so far`, points: points => `${points} ${points === 1 ? "point" : "points"}`, see: (title, result) => `${title}: ${result}. See the result` },
  de: { place: (place, of) => `bisher ${place} von ${of}`, points: points => `${points} ${points === 1 ? "Punkt" : "Punkte"}`, see: (title, result) => `${title}: ${result}. Ergebnis ansehen` },
};

interface DayResultsProps {
  locale: Locale;
  dailies: readonly DailyRef[];
  day: DayView;
  scores: Readonly<Record<string, string>>;
}

/** The finished day in one list: every game with the own result, the place on its board and the points it brought. */
export function DayResults({ locale, dailies, day, scores }: DayResultsProps) {
  const t = TEXT[locale];
  return <ol className="home-results">{dailies.map(daily => {
    const game = gamePresentation(daily.slug, locale), score = scores[daily.slug];
    if (!game || !score) return null;
    const line = day.available ? day.games[daily.slug] : undefined;
    const result = fullResult(daily.slug, score, locale);
    const frame = gameClayFrame(game.clay, game.done);
    return <li key={daily.slug} data-game={daily.slug}>
      <GamePlayLink slug={daily.slug} href={gameHref(daily.slug)} prefetch={false} ariaLabel={t.see(game.title, result)} className="home-result">
        <span className="home-result-clay"><Clay object={game.clay} state={frame.state} tone={frame.tone} sizes="40px" loading="eager" /></span>
        <span className="home-result-name"><b><GameName>{game.title}</GameName></b>{line?.you ? <small className="num">{line.you.rank === null ? null : `${t.place(ordinal(line.you.rank, locale), line.players)} · `}{t.points(line.you.points)}</small> : null}</span>
        <b className="home-result-score num">{result}</b>
        <ChevronRightIcon size={18} />
      </GamePlayLink>
    </li>;
  })}</ol>;
}
