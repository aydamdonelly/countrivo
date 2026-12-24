import type { RunDetailProps } from "@/games/types";
import type { Localized } from "@/i18n/locale";
import { MAX_ROWS, km } from "./text";

interface StoredGuess {
  distanceKm?: unknown;
  correct?: unknown;
}

const TEXT: Localized<{ won: string; lost: string; rows: (used: number) => string; miss: string; closest: string }> = {
  en: { won: "Found it", lost: "Not found", rows: used => `${used} of ${MAX_ROWS} guesses`, miss: "Closest miss", closest: "Closest guess" },
  de: { won: "Gefunden", lost: "Nicht gefunden", rows: used => `${used} von ${MAX_ROWS} Versuchen`, miss: "Knappster Fehlversuch", closest: "Bester Versuch" },
};

/**
 * The rows behind a shared GeoWordle run. The guessed countries and the answer are never
 * printed: a run link is public and the board of its day may still be open for somebody, so
 * the page says how the run went and nothing that would solve it.
 */
export function RunDetail({ run, locale }: RunDetailProps) {
  const t = TEXT[locale], json = run.resultJson ?? {};
  const guesses: StoredGuess[] = Array.isArray(json.guesses) ? (json.guesses as StoredGuess[]) : [];
  if (guesses.length === 0) return null;
  const won = json.won === true;
  const used = won ? guesses.length + (typeof json.clueAt === "number" ? 1 : 0) : MAX_ROWS;
  const misses = guesses
    .filter(g => g.correct !== true)
    .map(g => (typeof g.distanceKm === "number" ? g.distanceKm : Number.NaN))
    .filter(n => Number.isFinite(n) && n > 0);
  return (
    <div>
      <div className="rhead">
        <b className="t-h3">{won ? t.won : t.lost}</b>
        <span className="rfacts t-body">{t.rows(used)}</span>
      </div>
      {misses.length > 0 ? (
        <div className="rrows t-row">
          <div className="rrow">
            <span />
            <span className="nm">{won ? t.miss : t.closest}</span>
            <b className="v t-score num">{km(Math.min(...misses), locale)}</b>
          </div>
        </div>
      ) : null}
    </div>
  );
}
