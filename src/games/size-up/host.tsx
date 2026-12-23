"use client";

import { commitSizeUpSession, startSizeUpPractice } from "@/app/actions/estimate-session";
import { EstimateRemoteHost, type EstimateGame } from "@/features/play/estimate-remote-host";
import type { HostProps } from "@/games/types";
import type { SizeUpView } from "@/lib/game-logic/size-up/view";
import { buildSizeUpShare } from "@/lib/share/size-up";
import { Board } from "./board";
import type { SizeUpAction } from "./codec";
import { gradeWord } from "./format";
import { Review } from "./result";

/** Everything the shared estimate host knows about Size Up. No engine, no data file, no seed. */
const GAME: EstimateGame<SizeUpView, SizeUpAction> = {
  title: "Size Up", extra: "of 600", rounds: 5,
  commit: commitSizeUpSession, startPractice: startSizeUpPractice,
  next: { t: "next" }, isNext: (action) => action.t === "next",
  Board, Review, reviewSummary: "Your five sizes",
  outcome: gradeWord,
  share: (view, dateKey, practice) => buildSizeUpShare({ total: view.total, max: 600, practice, points: view.history.map((row) => row.points) }, dateKey),
  pending: { lock: "Checking your size…", next: "Opening the next pair…", result: "Opening your result…" },
  failure: "Could not save this size.",
};

export function SizeUpHost(p: HostProps) {
  return <EstimateRemoteHost {...p} game={GAME} initialView={p.sizeUpView} />;
}
