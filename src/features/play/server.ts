import { getDailyGames } from "@/lib/data/games";
import type { DailyRef } from "@/games/types";
import type { GameSlug } from "@/ui/types";

/** The dailies in registry order, Country Draft first (it is the flagship and first in the registry). */
export function dailyRefs(): DailyRef[] {
  return getDailyGames()
    .map((g) => ({ slug: g.slug as GameSlug, title: g.title }));
}
