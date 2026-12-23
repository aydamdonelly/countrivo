"use client";

import { GameHost } from "@/features/play/game-host";
import type { HostProps } from "@/games/types";
import { Board } from "./board";
import { gameModule } from "./module";
import { Result } from "./result";

export function FlagMixerHost(p: HostProps) {
  return <GameHost module={gameModule} Board={Board} Result={Result} {...p} />;
}
