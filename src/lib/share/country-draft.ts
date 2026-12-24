/**
 * Country Draft share text (SPEC 18). Never rendered on screen.
 *
 *   Countrivo · Country Draft · #240
 *   154 of 195 · Most of the map.
 *   fits 25 · 25 · 25 · 25 · 6
 *   rank 12th
 *   https://countrivo.com/games/country-draft?via=share
 *
 * No emoji: five fit values in the house's own middle-dot grammar say more than a row of
 * coloured squares, read as ours rather than as a Wordle clone, and survive every client
 * that mangles emoji.
 *
 * Spoiler safety: sorting the fits descending destroys the seat order, so the line reveals
 * the multiset of fits you achieved and nothing else. No name, no country, no seat, no
 * archetype, no standing. A reader learns that somebody found four naturals today, which
 * is the same class of information a Wordle grid leaks.
 *
 * German: the same five lines in German, the link to the German page of the game. English
 * is the default, and its text is what it always was.
 */
import { localePath, type Locale, type Localized } from "@/i18n/locale";
import { withShareSource } from "@/lib/share-source";
import { dailyNumber, ordinal } from "./share-utils";

interface CountryDraftShareInput {
  score: number;
  /** The band sentence, `Most of the map.` Printed in English only: German says the best seat's worth instead. */
  band: string;
  /** The five fit values, in any order; the line sorts them. */
  fits: readonly number[];
  rank?: number | null;
  practice?: boolean;
}

const MAX_SCORE = 195;

const TEXT: Localized<{ practice: string; score: (score: number, band: string) => string; fits: string; rank: (rank: number) => string }> = {
  en: { practice: "practice", score: (score, band) => `${score} of ${MAX_SCORE} · ${band}`, fits: "fits", rank: rank => `rank ${ordinal(rank)}` },
  de: { practice: "Übung", score: score => `${score} von ${MAX_SCORE}`, fits: "Passung", rank: rank => `Platz ${rank}` },
};

export function buildCountryDraftShareText(input: CountryDraftShareInput, dateKey: string, locale: Locale = "en"): string {
  const t = TEXT[locale];
  const header = `Countrivo · Country Draft · ${input.practice ? t.practice : `#${dailyNumber(dateKey)}`}`;
  const lines = [header, t.score(input.score, input.band)];
  if (input.fits.length > 0) {
    lines.push(`${t.fits} ${[...input.fits].sort((a, b) => b - a).join(" · ")}`);
  }
  if (!input.practice && input.rank != null) lines.push(t.rank(input.rank));
  lines.push(withShareSource(`https://countrivo.com${localePath(locale, "/games/country-draft")}`, "share"));
  return lines.join("\n");
}
