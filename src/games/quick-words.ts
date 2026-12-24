/*
 * How a country stands inside a sentence of the three quick games, in both languages. Pure: the server
 * makes views with it and the boards make their lines with it, so a sentence reads the same in the first
 * HTML and after hydration.
 */
import { englishCountry } from "@/i18n/english";
import { joinAnd } from "@/i18n/format";
import { germanCountry, isPluralCountry, sentenceStart } from "@/i18n/german";
import type { Locale } from "@/i18n/locale";

/** A country a player sees: its name in the reader's language and the codes that make a flag and a sentence. */
export interface SeenCountry {
  iso3: string;
  iso2: string;
  name: string;
}

/** `the Netherlands`, `Germany`; `die Niederlande`, `Deutschland`. */
export function inSentence(country: Pick<SeenCountry, "iso3" | "name">, locale: Locale): string {
  return locale === "de" ? germanCountry(country.iso3, country.name, "nom") : englishCountry(country.iso3, country.name);
}

/** `The Netherlands`, `Die Niederlande`. */
export function startsSentence(country: Pick<SeenCountry, "iso3" | "name">, locale: Locale): string {
  return sentenceStart(inSentence(country, locale));
}

/** `That was the Netherlands`, `Das waren die Niederlande`: the answer of a flag that is gone from the screen. */
export function thatWas(country: Pick<SeenCountry, "iso3" | "name">, locale: Locale): string {
  return `${locale === "de" ? isPluralCountry(country.iso3) ? "Das waren" : "Das war" : "That was"} ${inSentence(country, locale)}`;
}

/** `That is the Netherlands`, `Das sind die Niederlande`: the answer of a flag that is still there. */
export function thatIs(country: Pick<SeenCountry, "iso3" | "name">, locale: Locale): string {
  return `${locale === "de" ? isPluralCountry(country.iso3) ? "Das sind" : "Das ist" : "That is"} ${inSentence(country, locale)}`;
}

/** `Only the Netherlands got away`, `Chad and Niger got away`; `Nur die Niederlande fehlen`: the few countries a quiz was missed by. */
export function gotAway(countries: readonly Pick<SeenCountry, "iso3" | "name">[], locale: Locale): string {
  const names = joinAnd(countries.map(country => inSentence(country, locale)), locale);
  if (countries.length > 1) return locale === "de" ? `${sentenceStart(names)} fehlen` : `${sentenceStart(names)} got away`;
  return locale === "de" ? `Nur ${names} ${countries.length && isPluralCountry(countries[0].iso3) ? "fehlen" : "fehlt"}` : `Only ${names} got away`;
}

/** `Vietnam’s`, `the Netherlands’`. English only: German puts the country behind the noun. */
export function possessive(country: Pick<SeenCountry, "iso3" | "name">): string {
  const called = inSentence(country, "en");
  return /s$/i.test(called) ? `${called}’` : `${called}’s`;
}

/** `in Vietnam`, `in der Schweiz`, `auf Kuba`; `von Vietnam`, `der Schweiz`. German only. */
export function germanForms(country: Pick<SeenCountry, "iso3" | "name">): { inside: string; of: string; dat: string } {
  return { inside: germanCountry(country.iso3, country.name, "in"), of: germanCountry(country.iso3, country.name, "of"), dat: germanCountry(country.iso3, country.name, "dat") };
}

/** A line holds a name together where it would otherwise end on an article: `the Netherlands`, `der Schweiz`. */
export function held(text: string): string {
  return text.replace(/\b(the|der|die|das|den|dem|des|im|in|auf|von) /g, "$1\u00a0");
}
