"use client";

/*
 * The column beside a practice drill, where a daily shows today's board: this device's best, its last runs
 * and where practice goes on. A drill is measured against yourself.
 */
import { gamePresentation } from "@/content/table";
import { useLocale, useText } from "@/i18n/context";
import type { Localized } from "@/i18n/locale";
import type { DrillRecord, DrillRun } from "@/types/drill";
import { Clay, gameClayFrame } from "@/ui/clay";
import { ChevronRightIcon } from "@/ui/icons/chevron-right";
import { NavigationLink } from "@/ui/navigation-link";
import { shortBoardDate } from "@/ui/result-format";
import { GameName } from "@/ui/game-name";
import "@/features/play/board.css";

/** What a drill says about its own runs. */
export interface DrillWords {
  /** A run as a figure: `14`, `8 of 10`. */
  figure(run: Pick<DrillRun, "score" | "of">): string;
  /** What the figure counts, under the best: `flags in 30 seconds`, `capitals of Europe`. */
  unit(scope: string): string;
  /** The set of a run in the list of the last ones: `Europe`; empty where there is one set only. */
  set(scope: string): string;
}

const SHOWN = 5;

const TEXT: Localized<{ best: string; none: string; last: string; today: string; more: string; quizzes: string; quizzesLine: string; map: string; mapLine: string }> = {
  en: { best: "Your best", none: "No run yet. Your first one sets the mark.", last: "Your last runs", today: "today", more: "More practice", quizzes: "All quizzes", quizzesLine: "Flags, capitals and maps by continent", map: "World Map Quiz", mapLine: "Find ten countries on the map" },
  de: { best: "Dein Bestwert", none: "Noch keine Runde. Die erste setzt die Marke.", last: "Deine letzten Runden", today: "heute", more: "Mehr üben", quizzes: "Alle Quiz", quizzesLine: "Flaggen, Hauptstädte und Karten nach Kontinent", map: "Weltkarten-Quiz", mapLine: "Finde zehn Länder auf der Karte" },
};

const OTHER: Readonly<Record<string, string>> = { "speed-flags": "capital-quiz", "capital-quiz": "speed-flags" };

interface DrillSideProps {
  slug: string;
  record: DrillRecord;
  /** The set on the board. */
  scope: string;
  words: DrillWords;
  /** Today in Berlin, so a run of today says so. */
  today: string;
  /** The games offered under "More practice"; a drill offers the other drill. */
  others?: readonly string[];
  /** Whether the World Map Quiz is offered; its own page leaves it out. */
  map?: boolean;
}

export function DrillSide({ slug, record, scope, words, today, others, map = true }: DrillSideProps) {
  const locale = useLocale();
  const t = useText(TEXT);
  const best = record.best[scope];
  const games = (others ?? [OTHER[slug] ?? ""]).flatMap(other => gamePresentation(other, locale) ?? []);
  const runs = record.runs.slice(0, SHOWN);
  return <section className="drill-side">
    <header className="drill-head"><h2>{t.best}</h2></header>
    {best === undefined ? <p className="drill-none">{t.none}</p>
      : <p className="drill-best num"><b>{words.figure({ score: best, of: record.runs.find(run => run.scope === scope)?.of ?? null })}</b><small>{words.unit(scope)}</small></p>}
    {runs.length ? <>
      <h3>{t.last}</h3>
      <ol className="drill-runs">{runs.map((run, index) => <li key={index} data-best={run.score > 0 && run.score === record.best[run.scope] || undefined}>
        <b className="num">{words.figure(run)}</b>
        <span>{words.set(run.scope)}</span>
        <small>{run.day === today ? t.today : shortBoardDate(run.day, locale)}</small>
      </li>)}</ol>
    </> : null}
    <h3>{t.more}</h3>
    <ul className="drill-more">
      {games.map(other => {
        const frame = gameClayFrame(other.clay, other.done);
        return <li key={other.slug} data-game={other.slug}><NavigationLink href={`/games/${other.slug}`} className="drill-link">
          <span className="drill-clay"><Clay object={other.clay} state={frame.state} tone={frame.tone} sizes="40px" /></span>
          <span className="drill-name"><GameName>{other.title}</GameName><small>{other.promise}</small></span><ChevronRightIcon size={16} />
        </NavigationLink></li>;
      })}
      {map ? <li data-game="pinpoint"><NavigationLink href="/world-map-quiz" className="drill-link">
        <span className="drill-clay"><Clay object="cl-24" state="afreu" sizes="40px" /></span>
        <span className="drill-name">{t.map}<small>{t.mapLine}</small></span><ChevronRightIcon size={16} />
      </NavigationLink></li> : null}
      <li data-game="flag-quiz"><NavigationLink href="/quiz" className="drill-link">
        <span className="drill-clay"><Clay object="cl-05" state="rosette" tone="color" sizes="40px" /></span>
        <span className="drill-name">{t.quizzes}<small>{t.quizzesLine}</small></span><ChevronRightIcon size={16} />
      </NavigationLink></li>
    </ul>
  </section>;
}
