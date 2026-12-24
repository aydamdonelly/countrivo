"use client";

import { GameHost, type LocalGame } from "@/features/play/game-host";
import type { HostProps } from "@/games/types";
import type { SpeedFlagsState } from "@/lib/game-logic/speed-flags/engine";
import { Board } from "./board";
import { gameModule, SPEED_SECONDS, type SpeedAction } from "./module";
import { speedFlagsStory } from "./story";

/** Everything the drill host knows about Speed Flags. */
const GAME: LocalGame<SpeedFlagsState, SpeedAction> = {
  module: gameModule, Board, timed: true,
  scope: () => "",
  points: state => state.correct,
  of: () => null,
  started: state => state.phase !== "ready",
  score: (state, locale) => ({ value: String(state.correct), of: locale === "de" ? "richtig" : "right", sort: null }),
  story: speedFlagsStory,
  side: {
    en: { figure: run => String(run.score), unit: () => `flags in ${SPEED_SECONDS} seconds`, set: () => `in ${SPEED_SECONDS} seconds` },
    de: { figure: run => String(run.score), unit: () => `Flaggen in ${SPEED_SECONDS} Sekunden`, set: () => `in ${SPEED_SECONDS} Sekunden` },
  },
};

export function SpeedFlagsHost(p: HostProps) {
  return <GameHost game={GAME} host={p} />;
}
