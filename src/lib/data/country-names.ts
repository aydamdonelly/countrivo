import germanNames from "@/data/country-names-de.json";

/** German country names by ISO alpha-3 code (scripts/build-country-names-de.mjs). About 5 KB: server components only, the layout hands them to the browser. */
export const countryNamesDe: Readonly<Record<string, string>> = germanNames;
