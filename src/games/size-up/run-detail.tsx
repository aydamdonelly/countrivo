import { countryName } from "@/i18n/countries";
import type { Localized } from "@/i18n/locale";
import { getCountryByIso3 } from "@/lib/data/countries";
import { areaForStep } from "@/lib/game-logic/size-up/rules";
import { SIZE_WORDS, areaText, gapHeadline, gapOf, held, placeWords, relationText, sizeLine } from "@/lib/game-logic/size-up/words";
import type { RunDetailProps } from "@/games/types";
import { pointsTone } from "./format";
import "@/games/games.css";

function strings(v: unknown): string[] | null {
  return Array.isArray(v) && v.every((s) => typeof s === "string") ? v : null;
}

function numbers(v: unknown): number[] | null {
  return Array.isArray(v) && v.every((n) => typeof n === "number" && Number.isFinite(n)) ? v : null;
}

const TEXT: Localized<{ title: string; beside: string; guess: string; truth: string }> = {
  en: { title: "Five sizes", beside: "next to", guess: "Guess", truth: "True" },
  de: { title: "Fünf Größen", beside: "neben", guess: "Tipp", truth: "Wahr" },
};

/**
 * The rows behind a shared Size Up run. A run page exists for daily runs only, so it shows
 * nothing before the game is listed as a daily. It reads nothing but the stored result,
 * `{ v: 1, total, points, weights, guesses, references, targets, areas, referenceAreas }`, and
 * the server hands that to another device only once the day is over (anonymousRunDetail in
 * src/server/anonymous-runs.ts), so today's sizes are never read from a shared run. Both areas
 * of a round come from the board that was dealt; a run saved without the reference areas
 * prints its rows without the two lines on the relation. The stored result holds country codes
 * and numbers only, so the page is written in the language it is read in.
 */
export function RunDetail({ run, locale }: RunDetailProps) {
  const json = run.resultJson ?? {};
  const targets = strings(json.targets);
  const references = strings(json.references);
  const points = numbers(json.points);
  if (json.v !== 1 || !targets || !references || !points || targets.length !== references.length || points.length !== targets.length) return null;
  const t = TEXT[locale], words = SIZE_WORDS[locale];
  const weights = numbers(json.weights);
  const guesses = numbers(json.guesses);
  const areas = numbers(json.areas);
  const referenceAreas = numbers(json.referenceAreas);
  const total = typeof json.total === "number" ? json.total : null;
  const place = (iso3: string) => placeWords(locale, iso3, countryName(locale, iso3, getCountryByIso3(iso3)?.displayName ?? iso3));
  const rows = targets.map((iso3, i) => {
    const guess = guesses?.[i], area = areas?.[i], referenceArea = referenceAreas?.[i];
    const related = guess !== undefined && Number.isInteger(guess) && area !== undefined && area > 0 && referenceArea !== undefined && referenceArea > 0;
    return { target: place(iso3), reference: place(references[i]), points: points[i], weight: weights?.[i] ?? 1, sized: related ? { guess, area, referenceArea } : null };
  });
  // The headline of the run is its best pair, as on the result: the most points, and of equals the later one.
  const best = rows.reduce<(typeof rows)[number] | null>((top, row) => (row.sized && (!top || row.points >= top.points) ? row : top), null);
  return (
    <div>
      {total !== null ? (
        <div className="rhead">
          <b className="t-h3">{best?.sized ? gapHeadline(best.target.name, gapOf(areaForStep(best.sized.referenceArea, best.sized.guess), best.sized.area), locale) : t.title}</b>
          <span className="rfacts t-body">
            <b className="num">{total}</b> {words.of(600)}
          </span>
        </div>
      ) : null}
      <div className="rrows t-row">
        {rows.map((row, i) => (
          <div key={`${targets[i]}-${i}`} className="rrow su-run">
            <span className="nm">
              {row.target.name}
              <small className="t-meta">{t.beside} {held(row.reference.beside)}</small>
              {row.sized ? <small className="t-meta">{t.guess}: {sizeLine(row.reference, row.sized.guess, locale)}</small> : null}
              {row.sized ? <small className="t-meta">{t.truth}: {areaText(row.sized.area, locale)}, {relationText({ ...row.reference, area: row.sized.referenceArea }, { ...row.target, area: row.sized.area }, locale)}</small> : null}
            </span>
            <span className={`v t-meta num ${pointsTone(row.points) === "bad" ? "bad" : "mute"}`}>{row.points * row.weight} {words.of(100 * row.weight)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
