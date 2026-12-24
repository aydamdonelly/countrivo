import { getGameBySlug } from "@/lib/data/registry";
import type { Mode } from "@/ui/types";

/** Whether a game has a daily board; the two drills are practice only. */
export function isDailyGame(slug: string): boolean {
  return getGameBySlug(slug)?.availableModes.includes("daily") === true;
}

/**
 * Where a game is played. The daily board stands on the game's own address, the one people search,
 * share and bookmark; so does the board of a practice-only drill. Practice of a daily game, archived
 * days and filtered boards keep the separate address `/games/{slug}/play`.
 */
export function gameHref(slug: string, mode: Mode = "daily", query: Readonly<Record<string, string>> = {}): string {
  const own = mode === "daily" || !isDailyGame(slug);
  const search = new URLSearchParams(own ? query : { mode: "practice", ...query }).toString();
  // A filtered board of a drill (Capital Quiz on one continent) is a practice address too.
  const base = own && !(mode === "practice" && search) ? `/games/${slug}` : `/games/${slug}/play`;
  return `${base}${search ? `?${search}` : ""}`;
}
