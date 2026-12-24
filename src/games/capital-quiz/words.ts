/*
 * Capital Quiz in the reader's language. The engine and every stored run keep English names; a German board
 * looks each of them up here, by ISO code or by the English spelling, when it is drawn.
 */
import { CAPITAL_OVERRIDES } from "@/content/capitals";
import { REGION_WORDS, type RegionWords } from "@/content/quiz-regions";
import { capitalName } from "@/i18n/capitals";
import { germanCountry } from "@/i18n/german";
import type { Locale } from "@/i18n/locale";
import type { CapitalQuestion, CapitalRegion } from "@/lib/game-logic/capital-quiz/engine";

export function regionWords(region: CapitalRegion, locale: Locale): RegionWords {
  return REGION_WORDS[locale][region];
}

/** `Capitals of Europe`, `Hauptstädte Europas`, `World capitals`. */
export function scopeTitle(region: CapitalRegion, locale: Locale): string {
  if (locale === "de") return `Hauptstädte ${REGION_WORDS.de[region].of}`;
  return region === "world" ? "World capitals" : `Capitals ${REGION_WORDS.en[region].of}`;
}

/** The extra line of a country with more than one capital, or null. */
export function capitalPrompt(question: Pick<CapitalQuestion, "iso3" | "prompt">, locale: Locale): string | null {
  return CAPITAL_OVERRIDES[question.iso3]?.words[locale].question ?? question.prompt;
}

/** One sentence once the pick is made. `country` is the name in the reader's language. */
export function capitalExplanation(question: Pick<CapitalQuestion, "iso3" | "options" | "correctIndex" | "explanation">, country: string, locale: Locale): string {
  const override = CAPITAL_OVERRIDES[question.iso3];
  if (override) return override.words[locale].explanation;
  if (locale === "en") return question.explanation;
  return `Die Hauptstadt ${germanCountry(question.iso3, country, "of")} ist ${capitalName("de", question.options[question.correctIndex])}.`;
}
