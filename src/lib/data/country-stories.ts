import storiesData from "@/data/country-stories.json";
import type { Localized } from "@/i18n/locale";

interface CountryStory {
  /** Told without the country's name: a question. */
  clue: Localized<string>;
  /** Names the country and adds a detail: the answer. */
  story: Localized<string>;
  source: { label: string; url: string };
}

/**
 * One checked story per playable country (scripts/build-country-stories.mjs), about 150 KB: server only.
 * A story names its country, so it leaves the server only once that country is no secret.
 */
export const countryStories: Readonly<Record<string, CountryStory>> = storiesData;
