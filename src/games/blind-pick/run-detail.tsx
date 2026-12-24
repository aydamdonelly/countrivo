import type { RunDetailProps } from "@/games/types";
import { getCountryByIso3 } from "@/lib/data/countries";
import { countryName } from "@/i18n/countries";
import type { Localized } from "@/i18n/locale";
import { Flag } from "@/ui/flag";
import { BoardOverlay } from "./overlay";
import "@/games/games.css";

function ints(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;
  return value.every((v): v is number => typeof v === "number" && Number.isInteger(v)) ? value : null;
}

function strings(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  return value.every((v): v is string => typeof v === "string") ? value : null;
}

function isLegacy(value: unknown): value is { countryIdx: number; rank: number } {
  return typeof value === "object" && value !== null && "countryIdx" in value && typeof value.countryIdx === "number" && "rank" in value && typeof value.rank === "number";
}

const TEXT: Localized<{ lead: (mine: number, best: number) => string; perfect: (sum: number) => string; rank: (rank: number) => string }> = {
  en: { lead: (mine, best) => `The ranks add up to ${mine}, the best possible was ${best}.`, perfect: sum => `A perfect board: the ranks add up to ${sum}.`, rank: rank => `rank ${rank}` },
  de: { lead: (mine, best) => `Die Plätze ergeben ${mine}, bestenfalls waren ${best} möglich.`, perfect: sum => `Perfekt gelöst: Die Plätze ergeben ${sum}.`, rank: rank => `Platz ${rank}` },
};

/**
 * What stands behind a shared Blind Pick run. A run with a best board on file (resultJson v2 and later) gets
 * the review of the live result: every ranking with the player's country and the best board's, and the swaps.
 * A run saved under the first rules keeps a plain list of each country with its rank. The saved run holds
 * ISO codes; names are looked up here, in the reader's language.
 */
export function RunDetail({ run, locale }: RunDetailProps) {
  const json = run.resultJson ?? {}, t = TEXT[locale];
  const iso3s = strings(json.countryIso3s) ?? [];
  const stats = strings(json.stats), placements = ints(json.placements), ranks = ints(json.ranks), perfect = ints(json.perfect), perfectRanks = ints(json.perfectRanks);
  const named = (iso3: string) => { const country = getCountryByIso3(iso3); return { iso2: country?.iso2 ?? "", name: country ? countryName(locale, iso3, country.displayName) : iso3 }; };

  if (stats && placements && ranks && perfect && perfectRanks && typeof json.over === "number") {
    const mine = ranks.reduce((sum, rank) => sum + rank, 0);
    return <div className="bp-run">
      <p className="bp-run-lead">{json.over === 0 ? t.perfect(mine) : t.lead(mine, mine - json.over)}</p>
      <BoardOverlay locale={locale} d={{ stats, countries: iso3s.map(named), placements, ranks, perfect, perfectRanks, over: json.over }} />
    </div>;
  }

  // A run from the first rules (before October 2026).
  const legacy = Array.isArray(json.assignments) ? json.assignments.filter(isLegacy) : [];
  if (legacy.length === 0) return null;
  return <div className="rrows t-row">
    {legacy.map(row => {
      const country = named(iso3s[row.countryIdx] ?? "");
      return <div key={row.countryIdx} className="rrow">
        <Flag iso2={country.iso2 || null} size="xs" alt="" />
        <span className="nm">{country.name}</span>
        <b className="v t-num num">{t.rank(row.rank)}</b>
      </div>;
    })}
  </div>;
}
