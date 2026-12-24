import germanCapitals from "@/data/capitals-de.json";

/** German names of the capitals a German speaker spells differently, by the English name the data carries (scripts/build-capitals-de.mjs). About 1 KB. */
export const capitalNamesDe: Readonly<Record<string, string>> = germanCapitals;
