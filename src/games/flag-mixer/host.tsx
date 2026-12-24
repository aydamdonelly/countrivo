"use client";

import { commitFlagMixerSession, startFlagMixerPractice } from "@/app/actions/estimate-session";
import { EstimateRemoteHost, type EstimateGame } from "@/features/play/estimate-remote-host";
import { estimateMark } from "@/games/estimate-views";
import type { HostProps } from "@/games/types";
import type { MixerView } from "@/lib/game-logic/flag-mixer/view";
import { Board } from "./board";
import type { MixerAction } from "./codec";
import { flagMixerStory } from "./story";

/** Everything the shared estimate host knows about Flag Mixer. No engine, no data file, no seed. */
const GAME: EstimateGame<MixerView, MixerAction> = {
  rounds: 5, doubled: [4], max: 600,
  commit: commitFlagMixerSession, startPractice: startFlagMixerPractice,
  isNext: action => action.t === "next",
  marks: view => view.history.map(row => estimateMark(row.points)),
  Board, story: flagMixerStory,
  words: {
    en: { round: (index, total) => `Flag ${index} of ${total}`, lock: "Checking your mix…", next: "Opening the next flag…", result: "Opening your result…" },
    de: { round: (index, total) => `Flagge ${index} von ${total}`, lock: "Deine Mischung wird geprüft…", next: "Die nächste Flagge kommt…", result: "Dein Ergebnis kommt…" },
  },
};

export function FlagMixerHost(p: HostProps) {
  return <EstimateRemoteHost host={p} game={GAME} view={p.flagMixerView} />;
}
