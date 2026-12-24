import { formatPlain } from "@/i18n/format";
import { useLocale, useText } from "@/i18n/context";
import type { Locale, Localized } from "@/i18n/locale";
import type { CrowdStanding } from "@/types/server";
import "@/features/play/board.css";

/** From this share of weaker results on, the line compares. Below it only the picture speaks. */
export const COMPARE_FROM = 25;

const TEXT: Localized<{ best: (total: string) => string; better: (percent: number, total: string) => string; all: (total: string) => string; you: string; chart: (low: string, high: string, at: number, of: number) => string }> = {
  en: {
    best: total => `The best of ${total} games on all days`, better: (percent, total) => `Better than ${percent}% of ${total} games on all days`, all: total => `All ${total} games of all days`,
    you: "You", chart: (low, high, at, of) => `All results from ${low} to ${high}. Yours is in column ${at} of ${of}.`,
  },
  de: {
    best: total => `Das beste von ${total} Spielen an allen Tagen`, better: (percent, total) => `Besser als ${percent} % von ${total} Spielen an allen Tagen`, all: total => `Alle ${total} Spiele von allen Tagen`,
    you: "Du", chart: (low, high, at, of) => `Alle Ergebnisse von ${low} bis ${high}. Deins liegt in Spalte ${at} von ${of}.`,
  },
};

/** The captions under the first and the last column, stored in English with the format of the game. */
export function crowdCaption(caption: string, locale: Locale): string {
  if (locale === "en") return caption;
  return caption
    .replace(/(\d),(?=\d{3}\b)/g, "$1.")
    .replace(/^Under /, "Unter ")
    .replace(/ or more$/, " oder mehr")
    .replace(/ or fewer$/, " oder weniger")
    .replace(/^Missed$/, "Nicht gefunden")
    .replace(/^1 guess$/, "1 Versuch");
}

/**
 * The sentence over the picture. Games, not people: a regular is in it once a day. It says "all days", never
 * "so far": beside "8th of 8 today" those two words would mean today.
 */
export function crowdLine(crowd: CrowdStanding, locale: Locale): string {
  const t = TEXT[locale], total = formatPlain(crowd.total, locale);
  return crowd.top ? t.best(total) : crowd.percent >= COMPARE_FROM ? t.better(crowd.percent, total) : t.all(total);
}

/** Your result among every daily result of this game on every day, for the mornings when hardly anybody has played yet. */
export function AllGames({ crowd, fresh }: { crowd: CrowdStanding; fresh?: boolean }) {
  const locale = useLocale();
  const t = useText(TEXT);
  const low = crowdCaption(crowd.low, locale), high = crowdCaption(crowd.high, locale);
  return <div className="all-games" data-fresh={fresh || undefined}>
    <p className="all-games-line num">{crowdLine(crowd, locale)}</p>
    <div className="all-games-chart" role="img" aria-label={t.chart(low, high, crowd.you + 1, crowd.bars.length)}>
      {crowd.bars.map((height, index) => <i key={index} data-you={index === crowd.you || undefined} aria-hidden="true">{index === crowd.you ? <b data-side={index === 0 ? "left" : index === crowd.bars.length - 1 ? "right" : undefined}>{t.you}</b> : null}<s style={{ height: `${height}%` }} /></i>)}
    </div>
    <p className="all-games-ends num" aria-hidden="true"><span>{low}</span><span>{high}</span></p>
  </div>;
}
