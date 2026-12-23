"use client";

import { GameHost } from "@/features/play/game-host";
import type { HostProps } from "@/games/types";
import { gameModule } from "./module";
import { Board } from "./board";
import { Result } from "./result";
import { ShapesProvider } from "./shapes";

export function SizeUpHost(p: HostProps) {
  return (
    <ShapesProvider initial={p.sizeUpShapes}>
      <GameHost module={gameModule} Board={Board} Result={Result} {...p} />
    </ShapesProvider>
  );
}
