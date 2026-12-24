/*
 * An English sentence needs more than a name as well: "49 km from the Netherlands", "It was the Philippines".
 * The one list of names that take an article; german.ts holds the German ones.
 */
const WITH_THE: ReadonlySet<string> = new Set([
  "ALA", "ARE", "BES", "BHS", "CAF", "CCK", "COG", "COK", "COM", "CYM", "DOM", "FLK", "FRO", "GBR", "GMB", "IMN",
  "MDV", "MHL", "MNP", "NLD", "PCN", "PHL", "SLB", "SYC", "TCA", "USA", "VGB", "VIR",
]);

/** `englishCountry("NLD", "Netherlands")` is `the Netherlands`, `englishCountry("FRA", "France")` is `France`. */
export function englishCountry(iso3: string, name: string): string {
  return WITH_THE.has(iso3) ? `the ${name}` : name;
}
