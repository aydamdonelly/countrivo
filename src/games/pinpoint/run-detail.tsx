import type { RunDetailProps } from "@/games/types";
import { countryName } from "@/i18n/countries";
import { formatPlain } from "@/i18n/format";
import type { Localized } from "@/i18n/locale";
import { getCountryByIso3 } from "@/lib/data/countries";
import { Flag } from "@/ui/flag";
import { MAX, km } from "./text";
import "@/games/games.css";

interface StoredRound { iso3: string; distanceKm: number; points: number; inside: boolean; away: number }

function rounds(value: unknown): StoredRound[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row: unknown): StoredRound[] => {
    if (typeof row !== "object" || row === null) return [];
    const r: Record<string, unknown> = { ...row };
    return typeof r.iso3 === "string" && typeof r.distanceKm === "number" && typeof r.points === "number"
      ? [{ iso3: r.iso3, distanceKm: r.distanceKm, points: r.points, inside: r.inside === true, away: typeof r.away === "number" ? r.away : 0 }] : [];
  });
}

const TEXT: Localized<{ head: string; of: (max: string) => string; inside: string; away: (distance: string) => string; double: string }> = {
  en: { head: "Five pins around the world", of: max => `of ${max}`, inside: "inside", away: distance => `${distance} away`, double: "counted double" },
  de: { head: "Fünf Pins rund um die Welt", of: max => `von ${max}`, inside: "im Land", away: distance => `${distance} daneben`, double: "zählte doppelt" },
};

/**
 * The rows behind a shared Pinpoint run: the five countries, how far each pin was and what it scored. The
 * server hands a stored result to another device only once its day is over (anonymousRunDetail in
 * src/server/anonymous-runs.ts), so today's countries are never read from a shared run.
 */
export function RunDetail({ run, locale }: RunDetailProps) {
  const t = TEXT[locale], rows = rounds(run.resultJson?.rounds);
  return <div>
    <div className="rhead"><b className="t-h3">{t.head}</b><span className="rfacts t-body"><b className="num">{formatPlain(run.scoreRaw, locale)}</b> {t.of(formatPlain(MAX, locale))}</span></div>
    {rows.length ? <div className="rrows t-row pp-review">
      {rows.map((r, i) => {
        const country = getCountryByIso3(r.iso3);
        return <div className="rrow" key={r.iso3}>
          <span className="num">{i + 1}</span>
          <span className="nm pp-review-name">{country ? <Flag iso2={country.iso2} size="xs" alt="" /> : null}<span><b>{countryName(locale, r.iso3, country?.displayName ?? r.iso3)}</b>
            <small>{[r.inside ? t.inside : t.away(km(r.distanceKm, locale)), i === 4 ? t.double : null].filter(Boolean).join(" · ")}</small></span></span>
          <b className="v t-score num">{r.points}</b>
        </div>;
      })}
    </div> : null}
  </div>;
}
