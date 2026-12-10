import countriesData from '@/data/countries.json';
import categoriesData from '@/data/categories.json';
import capitalsAcceptedData from '@/data/capitals-accepted.json';
import centroidsData from '@/data/centroids.json';
import sovereignData from '@/data/sovereign.json';
import flagPlacesData from '@/data/flag-places.json';
import type { Country } from '@/types/country';
import type { Category } from '@/types/category';

// Client-safe metadata has no import path back to draft records or border geometry.
export const countries: Country[] = countriesData;
// Preserve historical source files while withholding rows with unverified reuse rights.
const WITHHELD_STATS = new Set(['beer-consumption-per-capita', 'coffee-consumption-per-capita', 'wine-consumption-per-capita', 'military-spending-pct']);
export const categories: Category[] = categoriesData.filter(category => !WITHHELD_STATS.has(category.slug)).map(category => {
  const direction = category.direction;
  if (direction !== 'higher_is_better' && direction !== 'lower_is_better' && direction !== 'neutral') {
    throw new Error(`Invalid direction for ${category.slug}`);
  }
  return { ...category, direction };
});
export const capitalsAccepted: Readonly<Record<string, readonly string[]>> = capitalsAcceptedData;
export const centroids: Record<string, number[]> = centroidsData;
export const sovereignIso3: readonly string[] = sovereignData;
/**
 * States kept out of every game (from 11 December 2026). Their flag shows, locked, in the
 * leaderboard picker (`locked` in flag-places.json, set by scripts/build-flag-places.mjs);
 * they are not in sovereignIso3 and cannot be guessed. Their country page, rankings and
 * lists stay as for any other country, and no copy names them.
 */
export const removedStates: readonly string[] = flagPlacesData.flatMap((place) => "locked" in place && place.locked === true ? [place.iso3] : []);
/** The countries the country pages, rankings and lists count: the game pool plus the removed states. */
export const listedIso3: readonly string[] = [...sovereignData, ...removedStates];
/** Places with a centroid that a game may name as a guess: every one except the removed states. */
export function inGameGuesses(iso3: string): boolean {
  return centroids[iso3] != null && !removedStates.includes(iso3);
}
