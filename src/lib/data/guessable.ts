import flagPlacesData from "@/data/flag-places.json";
import { centroids } from "./centroids";

/**
 * States kept out of every game (from 11 December 2026). Their flag shows, locked, in the
 * leaderboard picker (`locked` in flag-places.json, set by scripts/build-flag-places.mjs);
 * they are not in sovereignIso3 and cannot be guessed. Their country page, rankings and
 * lists stay as for any other country, and no copy names them.
 */
export const removedStates: readonly string[] = flagPlacesData.flatMap((place) => "locked" in place && place.locked === true ? [place.iso3] : []);

/** Places with a centroid that a game may name as a guess: every one except the removed states. */
export function inGameGuesses(iso3: string): boolean {
  return centroids[iso3] != null && !removedStates.includes(iso3);
}
