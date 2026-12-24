import type { Localized } from "@/i18n/locale";

/** The sets every quiz by region is cut from: the whole world and the five continents of the country data. */
export const QUIZ_REGIONS = ["world", "europe", "africa", "asia", "americas", "oceania"] as const;
export type QuizRegion = (typeof QUIZ_REGIONS)[number];

export function isQuizRegion(value: unknown): value is QuizRegion {
  return typeof value === "string" && (QUIZ_REGIONS as readonly string[]).includes(value);
}

export interface RegionWords {
  /** On a button: `Europe`, `Europa`. */
  name: string;
  /** After a noun: `capitals of Europe`, `Hauptstädte Europas`. */
  of: string;
  /** After "in": `in Europe`, `in Europa`, `in the Americas`, `auf der ganzen Welt`. */
  where: string;
}

export const REGION_WORDS: Localized<Readonly<Record<QuizRegion, RegionWords>>> = {
  en: {
    world: { name: "World", of: "of the world", where: "in the world" },
    europe: { name: "Europe", of: "of Europe", where: "in Europe" },
    africa: { name: "Africa", of: "of Africa", where: "in Africa" },
    asia: { name: "Asia", of: "of Asia", where: "in Asia" },
    americas: { name: "Americas", of: "of the Americas", where: "in the Americas" },
    oceania: { name: "Oceania", of: "of Oceania", where: "in Oceania" },
  },
  de: {
    world: { name: "Welt", of: "der Welt", where: "auf der ganzen Welt" },
    europe: { name: "Europa", of: "Europas", where: "in Europa" },
    africa: { name: "Afrika", of: "Afrikas", where: "in Afrika" },
    asia: { name: "Asien", of: "Asiens", where: "in Asien" },
    americas: { name: "Amerika", of: "Amerikas", where: "in Amerika" },
    oceania: { name: "Ozeanien", of: "Ozeaniens", where: "in Ozeanien" },
  },
};
