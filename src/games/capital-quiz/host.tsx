"use client";

import { GameHost, type LocalGame } from "@/features/play/game-host";
import type { HostProps } from "@/games/types";
import type { Locale } from "@/i18n/locale";
import { CAPITAL_REGIONS, hits, isCapitalRegion, type CapitalRegion } from "@/lib/game-logic/capital-quiz/engine";
import { Board } from "./board";
import { codec } from "./codec";
import { gameModule, type CapitalAction, type CapitalState } from "./module";
import { capitalQuizStory } from "./story";
import { regionWords } from "./words";

const ROUND: Record<Locale, (index: number, total: number) => string> = {
  en: (index, total) => `Country ${index} of ${total}`,
  de: (index, total) => `Land ${index} von ${total}`,
};

const regionOf = (scope: string): CapitalRegion => (isCapitalRegion(scope) ? scope : CAPITAL_REGIONS[0]);

/** Everything the drill host knows about Capital Quiz. */
const GAME: LocalGame<CapitalState, CapitalAction> = {
  module: gameModule, Board, tellMs: 700,
  scope: state => (state.g.region === "world" ? "" : state.g.region),
  points: state => state.g.score,
  of: state => state.g.questions.length,
  started: state => state.g.answers.some(answer => answer !== null),
  rounds: (state, locale) => {
    const total = state.g.questions.length, done = state.g.answers.filter(answer => answer !== null).length;
    return { total, done, marks: hits(state.g).map(hit => (hit ? "good" : "miss")), label: ROUND[locale](Math.min(done + 1, total), total) };
  },
  score: (state, locale) => ({ value: String(state.g.score), of: `${locale === "de" ? "von" : "of"} ${state.g.questions.length}`, sort: null }),
  reveal: state => {
    if (state.g.phase !== "reveal") return null;
    const question = state.g.questions[state.g.current];
    return { id: String(state.g.current), mark: state.g.answers[state.g.current] === question.correctIndex ? "good" : "miss" };
  },
  // "One more" stays on the continent that was played.
  carry: state => (state.g.region === "world" ? "" : codec.enc([{ t: "region", r: state.g.region }])),
  story: capitalQuizStory,
  side: {
    en: { figure: run => (run.of ? `${run.score} of ${run.of}` : String(run.score)), unit: scope => (scope ? `capitals ${regionWords(regionOf(scope), "en").of}` : "capitals of the world"), set: scope => regionWords(regionOf(scope), "en").name },
    de: { figure: run => (run.of ? `${run.score} von ${run.of}` : String(run.score)), unit: scope => `Hauptstädte ${regionWords(regionOf(scope), "de").of}`, set: scope => regionWords(regionOf(scope), "de").name },
  },
};

export function CapitalQuizHost(p: HostProps) {
  return <GameHost game={GAME} host={p} />;
}
