"use client";

import { commitSizeUpSession, startSizeUpPractice } from "@/app/actions/estimate-session";
import { EstimateRemoteHost, type EstimateGame } from "@/features/play/estimate-remote-host";
import { estimateMark } from "@/games/estimate-views";
import type { HostProps } from "@/games/types";
import type { SizeUpView } from "@/lib/game-logic/size-up/view";
import { Board } from "./board";
import type { SizeUpAction } from "./codec";
import { sizeUpStory } from "./story";

/** Everything the shared estimate host knows about Size Up. No engine, no data file, no seed. */
const GAME: EstimateGame<SizeUpView, SizeUpAction> = {
  rounds: 5, doubled: [4], max: 600,
  commit: commitSizeUpSession, startPractice: startSizeUpPractice,
  isNext: action => action.t === "next",
  marks: view => view.history.map(row => estimateMark(row.points)),
  Board, story: sizeUpStory,
  words: {
    en: { round: (index, total) => `Pair ${index} of ${total}`, lock: "Checking your size…", next: "Opening the next pair…", result: "Opening your result…" },
    de: { round: (index, total) => `Paar ${index} von ${total}`, lock: "Deine Größe wird geprüft…", next: "Das nächste Paar kommt…", result: "Dein Ergebnis kommt…" },
  },
};

export function SizeUpHost(p: HostProps) {
  return <EstimateRemoteHost host={p} game={GAME} view={p.sizeUpView} />;
}
