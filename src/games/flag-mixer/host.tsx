"use client";

import { commitFlagMixerSession, startFlagMixerPractice } from "@/app/actions/estimate-session";
import { EstimateRemoteHost, type EstimateGame } from "@/features/play/estimate-remote-host";
import type { HostProps } from "@/games/types";
import type { MixerView } from "@/lib/game-logic/flag-mixer/view";
import { buildFlagMixerShare } from "@/lib/share/flag-mixer";
import { Board } from "./board";
import type { MixerAction } from "./codec";
import { gradeWord } from "./format";
import { Review } from "./result";

/** Everything the shared estimate host knows about Flag Mixer. No engine, no data file, no seed. */
const GAME: EstimateGame<MixerView, MixerAction> = {
  title: "Flag Mixer", extra: "of 600", rounds: 5,
  commit: commitFlagMixerSession, startPractice: startFlagMixerPractice,
  next: { t: "next" }, isNext: (action) => action.t === "next",
  Board, Review, reviewSummary: "Your five mixes",
  outcome: gradeWord,
  share: (view, dateKey, practice) => buildFlagMixerShare({ total: view.total, max: 600, practice, rounds: view.history.map((row) => ({ family: row.family, points: row.points, weight: row.weight })) }, dateKey),
  pending: { lock: "Checking your mix…", next: "Opening the next flag…", result: "Opening your result…" },
  failure: "Could not save this mix.",
};

export function FlagMixerHost(p: HostProps) {
  return <EstimateRemoteHost {...p} game={GAME} initialView={p.flagMixerView} />;
}
