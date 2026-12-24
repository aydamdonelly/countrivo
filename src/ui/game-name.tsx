"use client";

import type { ReactNode } from "react";
import { useLocale } from "@/i18n/context";

/*
 * The name of a game where it stands as a name of its own: a heading, a tile, a row of the chain. The
 * games keep their English names in German, so a German page marks them as English and a German voice
 * reads "Higher or Lower" as it is said. In English it adds nothing. Not for a name inside a sentence.
 */
export function GameName({ children }: { children: ReactNode }) {
  return useLocale() === "en" ? children : <span lang="en">{children}</span>;
}
