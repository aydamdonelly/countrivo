import type { Localized } from "@/i18n/locale";

/**
 * The continents a ten-flag regional practice board can be dealt from. Kept free of the
 * country data, so the run ticket parser and the play page can validate a `region` value
 * without loading the pools.
 *
 * Oceania is left out on purpose: its 14 sovereign states cannot fill ten answers plus
 * three distinct options each once today's daily flags are excluded.
 */
export const FLAG_PRACTICE_REGIONS = ["europe", "africa", "asia", "americas"] as const;
export type FlagPracticeRegion = (typeof FLAG_PRACTICE_REGIONS)[number];

/** The `continent` value in countries.json each region deals from. */
export const FLAG_REGION_CONTINENT: Readonly<Record<FlagPracticeRegion, string>> = {
  europe: "Europe",
  africa: "Africa",
  asia: "Asia",
  americas: "Americas",
};

/** The play bar title of a regional board, e.g. `Europe flags` and `Flaggen Europas`. */
export const FLAG_REGION_TITLE: Localized<Readonly<Record<FlagPracticeRegion, string>>> = {
  en: { europe: "Europe flags", africa: "Africa flags", asia: "Asia flags", americas: "Americas flags" },
  de: { europe: "Flaggen Europas", africa: "Flaggen Afrikas", asia: "Flaggen Asiens", americas: "Flaggen Amerikas" },
};

export function isFlagPracticeRegion(value: unknown): value is FlagPracticeRegion {
  return typeof value === "string" && (FLAG_PRACTICE_REGIONS as readonly string[]).includes(value);
}
