/*
 * The country a browser most likely stands in, read from its languages. Only ever a suggestion in the flag
 * picker: nothing is chosen or saved from it. Pure, so scripts/check-device-country.ts can ask it anything.
 */
import { flagPlaceByIso2 } from "@/lib/data/flag-places";
import type { FlagPlace } from "@/types/country";

/** Languages at home in so many countries that a tag without a region names none of them. */
const WORLD_LANGUAGES: ReadonlySet<string> = new Set(["en", "es", "fr", "pt", "ar"]);

/** `en-US` is what an English browser says by default wherever it stands, so it counts only on an American clock. */
const US_ZONE = /^(?:US\/|Pacific\/Honolulu$|America\/(?:New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit|Boise|Juneau|Sitka|Yakutat|Nome|Metlakatla|Adak|Menominee|Indiana\/|Kentucky\/|North_Dakota\/))/;

/**
 * The first language tag that names a country believably: its own region (`de-AT`, `en-GB`), or the home of a
 * language that has one (`ja`, `pl`). Bare `en`, `es`, `fr`, `pt` and `ar` say nothing, and `en-US` away from an
 * American time zone is the browser's default, not the player's country: both are passed over.
 */
export function countryOfLanguages(tags: readonly string[], timeZone: string | undefined): FlagPlace | null {
  for (const tag of tags) {
    try {
      const locale = new Intl.Locale(tag);
      if (!locale.region && WORLD_LANGUAGES.has(locale.language)) continue;
      const region = locale.region ?? locale.maximize().region;
      if (region === "US" && locale.language === "en" && !US_ZONE.test(timeZone ?? "")) continue;
      const place = flagPlaceByIso2(region);
      if (place && !place.locked) return place;
    } catch { /* an unusual tag; try the next one */ }
  }
  return null;
}
