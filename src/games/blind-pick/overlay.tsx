import { statLabel, statWording } from "@/lib/game-logic/blind-pick/display";
import { swapCycles } from "@/lib/game-logic/blind-pick/scoring";
import { joinAnd } from "@/i18n/format";
import type { Locale, Localized } from "@/i18n/locale";
import { CheckIcon } from "@/ui/icons/check";
import { BpFlag } from "./bp-flag";
import { CategoryArt } from "./category-art";
import "@/games/games.css";

/** A finished board in plain arrays: what the live result and the saved run both carry. */
interface OverlayData {
  /** Stat slugs in slot order. */
  stats: readonly string[];
  /** Countries in arrival order, named in the reader's language. */
  countries: readonly { iso2: string; name: string }[];
  /** Per country: the slot the player chose, its rank, the perfect slot, its rank. */
  placements: readonly number[];
  ranks: readonly number[];
  perfect: readonly number[];
  perfectRanks: readonly number[];
  over: number;
}

interface Words {
  lead: string;
  you: string;
  best: string;
  same: string;
  cost: (cost: number) => string;
  gives: string;
  swaps: string;
  swap: (a: string, b: string) => string;
  move: (country: string, ranking: string) => string;
  saved: (ranks: number) => string;
}

const TEXT: Localized<Words> = {
  en: {
    lead: "A perfect board places the same countries so that their ranks add up lowest.",
    you: "You", best: "Best", same: "Same as the perfect board",
    cost: cost => cost === 0 ? "nothing lost" : cost > 0 ? `${cost} ranks lost` : `${-cost} ranks better than the perfect board here`,
    gives: "A minus is fine: the perfect board gives a little away in one ranking to win more in another.",
    swaps: "What would have helped",
    swap: (a, b) => `Swap ${a} and ${b}`, move: (country, ranking) => `${country} to ${ranking}`,
    saved: ranks => ranks === 1 ? "1 rank better" : `${ranks} ranks better`,
  },
  de: {
    lead: "Das Optimum ist die beste Verteilung derselben Länder: Ihre Plätze ergeben zusammen die kleinste Summe.",
    you: "Du", best: "Am besten", same: "Wie im Optimum",
    cost: cost => cost === 0 ? "nichts verloren" : cost > 0 ? `${cost} Plätze verloren` : `hier ${-cost} Plätze besser als im Optimum`,
    gives: "Ein Minus ist in Ordnung: Das Optimum gibt in einer Rangliste etwas ab, um in einer anderen mehr zu gewinnen.",
    swaps: "Was geholfen hätte",
    swap: (a, b) => `${a} und ${b} tauschen`, move: (country, ranking) => `${country} auf ${ranking}`,
    saved: ranks => ranks === 1 ? "1 Platz besser" : `${ranks} Plätze besser`,
  },
};

/**
 * The review of a board: every ranking with the country the player put there and the one the best board
 * puts there, what that cost, and under them the swaps that would have helped. No hooks, so the live result
 * (client) and the run page (server) render the same rows.
 */
export function BoardOverlay({ d, locale }: { d: OverlayData; locale: Locale }) {
  const t = TEXT[locale];
  const swaps = swapCycles(d.placements, d.perfect, d.ranks, d.perfectRanks);
  const name = (country: number) => d.countries[country]?.name ?? "";
  // Per ranking: the rank of the player's country there minus the rank of the best board's country there.
  const costs = d.stats.map((_, slot) => (d.ranks[d.placements.indexOf(slot)] ?? 0) - (d.perfectRanks[d.perfect.indexOf(slot)] ?? 0));
  return <div className="bp-ov">
    {d.over > 0 ? <p className="bp-ov-lead">{t.lead}</p> : null}
    <ol className="bp-ov-rows">
      {d.stats.map((slug, slot) => {
        const mine = d.placements.indexOf(slot), best = d.perfect.indexOf(slot), cost = costs[slot];
        const mineC = d.countries[mine], bestC = d.countries[best];
        return <li key={slug} data-cost={cost > 0 ? "lost" : undefined}>
          <CategoryArt slug={slug} size={36} />
          <div className="bp-ov-text">
            <p className="bp-ov-head"><b>{statLabel(slug, locale)}</b><span className="bp-ov-cost num" aria-label={t.cost(cost)}>{cost > 0 ? `+${cost}` : cost < 0 ? `−${-cost}` : "0"}</span></p>
            <p className="bp-ov-line"><span>{t.you}</span>{mineC?.iso2 ? <BpFlag iso2={mineC.iso2} w={20} h={14} alt="" /> : null}<span className="bp-ov-name">{mineC?.name}</span><b className="num">{d.ranks[mine]}</b></p>
            {mine === best
              ? <p className="bp-ov-line bp-ov-same"><CheckIcon size={16} />{t.same}</p>
              : <p className="bp-ov-line bp-ov-best"><span>{t.best}</span>{bestC?.iso2 ? <BpFlag iso2={bestC.iso2} w={20} h={14} alt="" /> : null}<span className="bp-ov-name">{bestC?.name}</span><b className="num">{d.perfectRanks[best]}</b></p>}
          </div>
        </li>;
      })}
    </ol>
    {costs.some(cost => cost < 0) ? <p className="bp-ov-note">{t.gives}</p> : null}
    {swaps.length > 0 ? <div className="bp-swaps">
      <h3>{t.swaps}</h3>
      <ul>{swaps.map(swap => <li key={swap.moves.map(move => move.countryIdx).join("-")}>
        <span>{swap.moves.length === 2 ? t.swap(name(swap.moves[0].countryIdx), name(swap.moves[1].countryIdx))
          : joinAnd(swap.moves.map(move => t.move(name(move.countryIdx), statWording(d.stats[move.toSlot] ?? "", locale))), locale)}</span>
        <b className="num">{t.saved(swap.saved)}</b>
      </li>)}</ul>
    </div> : null}
  </div>;
}
