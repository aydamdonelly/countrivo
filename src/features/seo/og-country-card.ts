import { readFileSync } from "node:fs";
import { join } from "node:path";
import { worldStandings, type WorldStanding } from "@/lib/data/world";
import { areaNumber } from "@/lib/seo/country-metadata";
import type { FactOgProps, OgArt, OgFact } from "@/lib/seo/og-fit";
import { formatNumber, ordinal } from "@/lib/utils";
import type { Country } from "@/types/country";

/**
 * What a country's share card says. It lives apart from og-cards.ts because it reads the flag
 * files: the build ships every file a route's code can read, and only the country card route
 * may carry 243 flags. Only that image file and scripts may import this module.
 */

/** The one flag whose 4:3 canvas is not filled: a line around it would frame empty paper. */
const PENNANT = "NP";

function flagArt(iso2: string): OgArt {
  try {
    const svg = readFileSync(join(process.cwd(), "public", "flags", `${iso2.toLowerCase()}.svg`));
    return { kind: "flag", src: `data:image/svg+xml;base64,${svg.toString("base64")}`, bare: iso2.toUpperCase() === PENNANT };
  } catch {
    // Reached only when a card is rendered at request time without the flag files beside the function.
    return { kind: "clay", object: "globe" };
  }
}

/** `Eastern Asia`, or `Caribbean · Americas` when the subregion does not name its continent. */
function regionLabel(country: Country): string {
  if (!country.subregion) return country.continent;
  return country.subregion.includes(country.continent.replace(/s$/, "")) ? country.subregion : `${country.subregion} · ${country.continent}`;
}

export function countryCard(country: Country): FactOgProps {
  const standings = worldStandings(country.iso3);
  const population = standings.find((row) => row.category.slug === "population");
  const area = standings.find((row) => row.category.slug === "area-km2");
  // A territory is never ranked as a country: the same rule as the page (src/lib/data/world.ts).
  const rank = (row: WorldStanding) => (row.sovereign ? `${ordinal(row.rank)} of ${row.count}` : undefined);
  const facts: OgFact[] = [];
  if (population) facts.push({ label: "Population", value: formatNumber(population.value), note: rank(population) });
  if (area) facts.push({ label: "Area", value: areaNumber(area.value), unit: "km²", note: rank(area) });
  if (country.capital) facts.push({ label: "Capital", value: country.capital });
  return { kicker: regionLabel(country), title: country.displayName, facts, footer: "Facts, neighbours and world statistics", art: flagArt(country.iso2) };
}
