import { statDefinition, statLabel, statUnit, statWording, worldRankLevel, worldRankQuality } from "@/lib/game-logic/blind-pick/display";
import type { BlindPickGame } from "@/lib/game-logic/blind-pick/types";
import type { Locale } from "@/i18n/locale";
import { BpFlag } from "./bp-flag";
import { CategoryArt } from "./category-art";
import { BLIND_WORDS } from "./words";

interface TilesProps {
  g: BlindPickGame;
  locale: Locale;
  /** The ranking that is chosen but not locked. */
  chosen?: number | null;
  onChoose?: (slot: number) => void;
  disabled?: boolean;
  /** The ranking that was filled a moment ago: its flag lands, its rank stamps. */
  landed?: number | null;
  /** The chosen ranking is being locked: it waits, without a rank. */
  pending?: boolean;
}

/** "Central African Republic" and "Nordmazedonien" in a tile of a small phone: smaller letters, so that a name keeps its words and its two lines. */
const longPlace = (name: string) => name.length > 18 || name.split(/[\s-]+/).some(word => word.length > 12) || undefined;

/**
 * The board: one tile per ranking. A free tile is a button that chooses it, a filled one shows the flag and
 * the rank the country holds there. Without `onChoose` it is the picture of a board, as the result and the
 * run page show it.
 */
export function Tiles({ g, locale, chosen = null, onChoose, disabled, landed = null, pending }: TilesProps) {
  const t = BLIND_WORDS[locale], cfg = g.config;
  const current = cfg.countries[g.placements.length];
  return <ol className="bp-tiles" aria-label={t.rankings} data-count={cfg.categories.length}>
    {cfg.categories.map((category, slot) => {
      const owner = g.placements.indexOf(slot), country = owner >= 0 ? cfg.countries[owner] : null;
      const label = statLabel(category.slug, locale), wording = statWording(category.slug, locale), definition = statDefinition(category.slug, locale);
      const head = (quality?: string, fresh?: boolean) => <span className="bp-tile-head">
        <CategoryArt slug={category.slug} size={36} />
        <span className="bp-tile-name"><b data-long={label.length > 13 || undefined}>{label}</b>
          {/* once a country stands here the line under the name says how good its rank is */}
          <small className={fresh ? "rv-verdict" : undefined}>{quality ?? statUnit(category.slug, locale)}</small></span>
      </span>;
      if (country) {
        const rank = cfg.costMatrix[owner][slot], of = cfg.of[slot], fresh = landed === slot;
        return <li key={category.slug} data-slot={slot} data-stat={category.slug} data-state="placed" data-level={worldRankLevel(rank, of) ?? undefined} data-landed={fresh || undefined}>
          <div className="bp-tile" role="group" aria-label={t.placed(country.displayName, wording, rank, of, worldRankQuality(rank, of, locale))}>
            {head(worldRankQuality(rank, of, locale), fresh)}
            <span className="bp-tile-foot" aria-hidden="true">
              <span className="bp-tile-who"><BpFlag iso2={country.iso2} w={24} h={16} alt="" className={fresh ? "rv-truth" : undefined} /><span lang={locale} data-long={longPlace(country.displayName)}>{country.displayName}</span></span>
              <span className="bp-tile-rank num"><b className={fresh ? "rv-gap" : undefined}>{rank}</b></span>
            </span>
          </div>
        </li>;
      }
      const picked = chosen === slot;
      return <li key={category.slug} data-slot={slot} data-stat={category.slug} data-state={picked ? "chosen" : "open"} aria-busy={picked && pending || undefined}>
        {onChoose && current ? <button type="button" className="bp-tile" disabled={disabled} aria-pressed={picked}
          aria-label={picked ? t.chosen(current.displayName, wording) : t.choose(current.displayName, wording, definition)} onClick={() => onChoose(slot)}>
          {head()}
          <span className="bp-tile-foot" aria-hidden="true">{picked ? <span className="bp-tile-who"><BpFlag iso2={current.iso2} w={24} h={16} alt="" /><span lang={locale} data-long={longPlace(current.displayName)}>{current.displayName}</span></span> : <span className="bp-tile-key num">{slot + 1}</span>}</span>
        </button> : <div className="bp-tile" role="group" aria-label={t.open(wording, definition)}>{head()}<span className="bp-tile-foot" aria-hidden="true" /></div>}
      </li>;
    })}
  </ol>;
}
