import type { RunDetailProps } from "@/games/types";
import { getCountryByIso3 } from "@/lib/data/countries";
import { personName } from "@/lib/game-logic/country-draft/german";
import { MAX_FAME, MAX_FIT, MAX_SCORE } from "@/lib/game-logic/country-draft/tables";
import { BONUS_WORDS, DRAFT_WORDS, fitMark, fitStamp, jobWords } from "@/lib/game-logic/country-draft/words";
import { countryName } from "@/i18n/countries";
import type { Localized } from "@/i18n/locale";
import { draftRunReview } from "@/server/draft-review";
import { Flag } from "@/ui/flag";
import { DraftCountries, DraftReviewDetails, DraftSeatsReview } from "./review";
import { Seats } from "./seats";
import "@/games/games.css";

/*
 * What stands behind a shared Country Draft run. A run whose board is still on file is replayed on the
 * server and told like the result itself: the cabinet, the five seats with their sentence, the countries,
 * and what the day allows of the people who were passed on. An older run keeps the rows it saved; those
 * carry the English note, so only names, jobs and fit words follow the reader's language.
 */

interface Row { round: number; seat: number; name: string; slug: string | null; iso3: string; fit: number; points: number }

function isRow(x: unknown): x is Omit<Row, "slug"> & { slug?: unknown } {
  if (typeof x !== "object" || x === null) return false;
  return "round" in x && typeof x.round === "number" && "seat" in x && typeof x.seat === "number"
    && "name" in x && typeof x.name === "string" && "iso3" in x && typeof x.iso3 === "string"
    && "fit" in x && typeof x.fit === "number" && "points" in x && typeof x.points === "number";
}

function rows(value: unknown): Row[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRow).map(row => ({ round: row.round, seat: row.seat, name: row.name, slug: typeof row.slug === "string" ? row.slug : null, iso3: row.iso3, fit: row.fit, points: row.points }))
    .sort((a, b) => a.round - b.round);
}

const TEXT: Localized<{ lead: (score: number, max: number) => string }> = {
  en: { lead: (score, max) => `${score} of ${max} points.` },
  de: { lead: (score, max) => `${score} von ${max} Punkten.` },
};

export async function RunDetail({ run, locale }: RunDetailProps) {
  const json = run.resultJson ?? {};
  const saved = rows(json.appointments);
  if (saved.length === 0) return null;
  const view = await draftRunReview(run.runId, locale);
  if (view && view.seats.every(seat => seat !== null)) {
    return <div className="dr-run">
      <Seats seats={view.seats} locale={locale} picture />
      <DraftSeatsReview view={view} locale={locale} />
      <DraftCountries view={view} locale={locale} />
      <DraftReviewDetails review={view.review} seats={view.seats} locale={locale} />
    </div>;
  }
  const score = typeof json.score === "number" ? json.score : run.scoreRaw;
  const rawBonuses = json.bonuses;
  const bonuses: Record<string, unknown> = typeof rawBonuses === "object" && rawBonuses !== null && !Array.isArray(rawBonuses) ? Object.fromEntries(Object.entries(rawBonuses)) : {};
  const words = DRAFT_WORDS[locale];
  return <div className="dr-run">
    <p className="dr-run-lead">{TEXT[locale].lead(score, MAX_SCORE)}</p>
    <ol className="dr-rv-seats">{saved.map(row => {
      const country = getCountryByIso3(row.iso3);
      const name = row.slug ? personName({ slug: row.slug, name: row.name }, locale) : row.name;
      return <li className="dr-rv-seat" key={row.round} data-q={fitMark(row.fit)}>
        <div className="dr-rv-text">
          <p className="dr-rv-who"><b>{name}</b> <span className="dr-rv-points num">{row.points} <small>{words.of(MAX_FIT + MAX_FAME)}</small></span></p>
          <p className="dr-rv-job"><Flag iso2={country?.iso2 ?? null} size="xs" alt="" /> {country ? `${countryName(locale, row.iso3, country.displayName)} · ` : ""}{jobWords(row.seat, locale).name} · <b>{fitStamp(row.fit, locale)}</b></p>
        </div>
      </li>;
    })}</ol>
    <ul className="dr-rv-sums">{BONUS_WORDS[locale].map(bonus => <li key={bonus.key} data-earned={bonuses[bonus.key] === true || undefined}>
      <span>{bonus.name}<small>{bonuses[bonus.key] === true ? bonus.needs : locale === "de" ? "Nicht erreicht." : "Not earned."}</small></span><b className="num">{bonuses[bonus.key] === true ? `+${bonus.points}` : "0"}</b>
    </li>)}</ul>
  </div>;
}
