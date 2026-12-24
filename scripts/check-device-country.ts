/*
 * The flag the picker suggests (src/lib/device-country.ts): a guess from the browser's languages and its clock.
 * A wrong guess pushes a player to a wrong flag, so it is made only where the browser really says a country.
 * Run: tsx scripts/check-device-country.ts
 */
import { countryOfLanguages } from "@/lib/device-country";

let failed = 0, passed = 0;
function eq(actual: unknown, expected: unknown, label: string): void {
  if (actual === expected) { passed++; return; }
  failed++;
  console.error(`FAIL ${label}\n  expected ${String(expected)}\n  actual   ${String(actual)}`);
}
const guess = (tags: string[], zone?: string): string | null => countryOfLanguages(tags, zone)?.iso2 ?? null;

eq(guess(["en-US", "en"], "Europe/Berlin"), null, "an English browser in Berlin is not told it is American");
eq(guess(["en-US"], "Asia/Kolkata"), null, "nor one in India");
eq(guess(["en-US"], undefined), null, "nor one whose clock is unknown");
eq(guess(["en"], "America/New_York"), null, "English without a region names no country, wherever the clock stands");
eq(guess(["en-US", "en"], "America/Chicago"), "US", "an English browser on an American clock is American");
eq(guess(["en-US"], "America/Indiana/Indianapolis"), "US", "every American zone counts");
eq(guess(["en-US"], "Pacific/Honolulu"), "US", "Hawaii too");
eq(guess(["en-US"], "America/Toronto"), null, "Canada's clock is not an American one");
eq(guess(["en-US", "de-DE", "de"], "Europe/Berlin"), "DE", "the next language that names a country is taken");
eq(guess(["en-GB", "en"], "Europe/Berlin"), "GB", "a region somebody chose is believed");
eq(guess(["de"], "Europe/Vienna"), "DE", "a language with one home gives that home");
eq(guess(["de-AT", "de"], "Europe/Vienna"), "AT", "and its own region first");
eq(guess(["ja"], "Asia/Tokyo"), "JP", "Japanese is Japan");
eq(guess(["es"], "America/Mexico_City"), null, "Spanish alone is twenty countries");
eq(guess(["es-MX", "es"], "America/Mexico_City"), "MX", "Spanish of Mexico is Mexico");
eq(guess(["fr", "pt", "ar"], "Europe/Paris"), null, "French, Portuguese and Arabic alone name none");
eq(guess(["pt-BR"], "America/Sao_Paulo"), "BR", "Portuguese of Brazil is Brazil");
eq(guess(["he-IL"], "Asia/Jerusalem"), null, "a locked flag is never suggested");
eq(guess(["not a tag", "pl"], "Europe/Warsaw"), "PL", "a broken tag is passed over");
eq(guess([], "Europe/Berlin"), null, "no language, no guess");

console.log(`check-device-country: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
