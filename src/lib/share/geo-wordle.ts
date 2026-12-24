/**
 * GeoWordle share text.
 *
 *   Countrivo GeoWordle #357 4/6
 *   ⬜🟨🟧🟩
 *   https://countrivo.com/games/geo-wordle?via=share
 *
 * One square per row, coloured by how close the guess was: never the country, never the
 * direction, so the grid gives nothing away to someone who has not played yet. The outline
 * is a black square. A practice board has no number and says so. A German player shares the
 * German page, in German words.
 *
 * The emoji palette has no deep orange, so "hot" and "burning" share one square where the
 * board has two colours. Both run from far to near and read the same way.
 */
import { localePath, type Locale } from "@/i18n/locale";
import { withShareSource } from "@/lib/share-source";
import { dailyNumber } from "./share-utils";

/** Mirrors GeoBand in game-logic/geo-wordle/engine.ts. */
const BAND_SQUARE: Record<string, string> = {
  hit: "🟩",
  burning: "🟧",
  hot: "🟧",
  warm: "🟨",
  cool: "⬜",
  cold: "⬜",
};

const MAX_GUESSES = 6;

interface GeoWordleGuessLike {
  band?: string;
  correct?: boolean;
}

interface GeoWordleShareInput {
  won: boolean;
  guesses: readonly GeoWordleGuessLike[];
  clueAt?: number | null;
  practice?: boolean;
}

export function buildGeoWordleShareText(input: GeoWordleShareInput, dateKey: string, locale: Locale = "en"): string {
  const used = input.won ? input.guesses.length + (input.clueAt == null ? 0 : 1) : MAX_GUESSES;
  const score = input.won ? `${used}/${MAX_GUESSES}` : `X/${MAX_GUESSES}`;
  // Guesses persisted before the band field existed fall back to the coldest square rather than dropping out of the grid.
  const squares = input.guesses.map(g => BAND_SQUARE[g.correct ? "hit" : (g.band ?? "cold")] ?? BAND_SQUARE.cold);
  if (input.clueAt != null) squares.splice(input.clueAt, 0, "⬛");
  const head = input.practice || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)
    ? `Countrivo GeoWordle ${locale === "de" ? "Übung" : "practice"} ${score}`
    : `Countrivo GeoWordle #${dailyNumber(dateKey)} ${score}`;
  return [head, squares.join(""), withShareSource(`https://countrivo.com${localePath(locale, "/games/geo-wordle")}`, "share")].join("\n");
}
