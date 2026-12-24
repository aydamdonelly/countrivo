import countriesData from '@/data/countries.json';
import categoriesData from '@/data/categories.json';
import { removedStates } from './guessable';
import { sovereignIso3 } from './sovereign';
import type { Country } from '@/types/country';
import type { Category } from '@/types/category';

/*
 * The whole records, for the server. Code that runs in the browser imports the narrow modules beside this one
 * (briefs, centroids, sovereign, capitals-accepted, guessable): a bundle takes a module whole, and this one
 * holds countries.json (scripts/check-weight.mjs holds the line).
 */
export { capitalsAccepted } from './capitals-accepted';
export { centroids } from './centroids';
export { sovereignIso3 } from './sovereign';
export { removedStates, inGameGuesses } from './guessable';

// No import path back to draft records or border geometry.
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
/** The countries the country pages, rankings and lists count: the game pool plus the removed states. */
export const listedIso3: readonly string[] = [...sovereignIso3, ...removedStates];
