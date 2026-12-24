import type { ResultStory } from "@/features/play/shell/types";
import type { HostProps } from "@/games/types";
import { statLabel } from "@/lib/game-logic/blind-pick/display";
import { computeResult, overLabel, placementMark } from "@/lib/game-logic/blind-pick/scoring";
import type { Locale, Localized } from "@/i18n/locale";
import { buildBlindPickShareText } from "@/lib/share/blind-pick";
import { BpFlag } from "./bp-flag";
import type { BlindPickState } from "./module";
import { BoardOverlay } from "./overlay";
import { Tiles } from "./tiles";

interface Words {
  perfect: string;
  perfectLine: (sum: number) => string;
  swaps: (count: number) => string;
  tile: (country: string, ranking: string, rank: number) => string;
  line: (mine: number, best: number) => string;
  over: string;
  title: (count: number) => string;
}

const TEXT: Localized<Words> = {
  en: {
    perfect: "A perfect board", perfectLine: sum => `Your ranks add up to ${sum}. Nobody can do better with these countries.`,
    swaps: count => count === 1 ? "One swap from perfect" : "Two swaps from perfect",
    tile: (country, ranking, rank) => `${country} on ${/^[A-Z]{2}/.test(ranking) ? ranking : ranking[0].toLowerCase() + ranking.slice(1)}, rank ${rank}`,
    line: (mine, best) => `Your ranks add up to ${mine}, the best possible was ${best}.`,
    over: "over perfect",
    title: count => count === 8 ? "Your eight ranks" : "Your ranks",
  },
  de: {
    perfect: "Perfekt gelöst", perfectLine: sum => `Deine Plätze ergeben ${sum}. Besser geht es mit diesen Ländern nicht.`,
    swaps: count => count === 1 ? "Ein Tausch bis zum Optimum" : "Zwei Tausche bis zum Optimum",
    tile: (country, ranking, rank) => `${country} bei ${ranking}, Platz ${rank}`,
    line: (mine, best) => `Deine Plätze ergeben ${mine}, bestenfalls waren ${best} möglich.`,
    over: "über dem Optimum",
    title: count => count === 8 ? "Deine acht Plätze" : "Deine Plätze",
  },
};

/**
 * A board is told by how far it is from the best one when that is one or two swaps, otherwise by its best
 * tile. The figure is the golf score the leaderboard sorts by, the line says the two sums it comes from, the
 * picture is the board itself.
 */
export function blindPickStory(view: BlindPickState, host: HostProps, locale: Locale): ResultStory {
  const t = TEXT[locale], cfg = view.g.config;
  const r = computeResult(view.g);
  // The best tile: the lowest rank on the board, the earlier country on a tie.
  const top = r.ranks.reduce((best, rank, index) => rank < r.ranks[best] ? index : best, 0);
  const country = cfg.countries[top], slug = cfg.categories[r.placements[top]]?.slug ?? "";
  const pairs = r.swaps.every(swap => swap.moves.length === 2) ? r.swaps.length : 0;
  const headline = r.over === 0 ? t.perfect : pairs === 1 || pairs === 2 ? t.swaps(pairs) : t.tile(country.displayName, statLabel(slug, locale), r.ranks[top]);
  return {
    headline,
    mark: r.over === 0 || pairs ? undefined : <BpFlag iso2={country.iso2} w={36} h={24} alt="" />,
    line: r.over === 0 ? t.perfectLine(r.playerScore) : t.line(r.playerScore, r.optimalScore),
    figure: r.over === 0 ? undefined : { value: overLabel(r.over), of: t.over }, full: r.over === 0,
    picture: <Tiles g={view.g} locale={locale} />,
    review: {
      title: t.title(cfg.countries.length), count: r.over === 0 ? undefined : `${overLabel(r.over)} ${t.over}`,
      body: <BoardOverlay locale={locale} d={{ stats: cfg.categories.map(category => category.slug), countries: cfg.countries.map(c => ({ iso2: c.iso2, name: c.displayName })), placements: r.placements, ranks: r.ranks, perfect: r.perfect, perfectRanks: r.perfectRanks, over: r.over }} />,
    },
    share: buildBlindPickShareText({ over: r.over, marks: r.placements.map((slot, c) => placementMark(slot, r.ranks[c], r.perfect[c], r.perfectRanks[c])), practice: host.mode === "practice" }, host.dateKey, locale),
  };
}
