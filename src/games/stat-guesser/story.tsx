import type { ResultStory } from "@/features/play/shell/types";
import type { StatQuickView, StatRow } from "@/games/quick-views";
import type { HostProps } from "@/games/types";
import type { Locale, Localized } from "@/i18n/locale";
import { buildStatGuesserShareText } from "@/lib/share/stat-guesser";
import { Flag } from "@/ui/flag";
import { sentenceNumber } from "@/ui/result-format";
import { Review } from "./review";
import { missSize, missText, statOf } from "./words";

const TEXT: Localized<{ full: string; fullLine: string; line: (close: number) => string; alone: string; nearest: string; none: string; title: string; of: string }> = {
  en: { full: "All five spot on", fullLine: "Five numbers, not a point lost.", line: close => `Your best number. ${sentenceNumber(close, "en")} of five were close.`, alone: "Your best number of the five.", nearest: "The nearest of your five. None was close enough to score.", none: "No number today.", title: "Your five numbers", of: "of 600" },
  de: { full: "Fünf Volltreffer", fullLine: "Fünf Zahlen, kein Punkt verloren.", line: close => `Deine beste Zahl. ${sentenceNumber(close, "de")} von fünf saßen fast.`, alone: "Deine beste Zahl von fünf.", nearest: "Am nächsten dran von deinen fünf. Für Punkte war keine nah genug.", none: "Heute keine Zahl.", title: "Deine fünf Zahlen", of: "von 600" },
};

/**
 * The best of the five numbers is the headline: `Romania’s GDP per person, 9% off`. Best is the round with the
 * most points; when no round scored, it is the one that missed by the least, and the line says that none scored
 * (the first round is not "your best" because it came first).
 */
export function statStory(view: StatQuickView, host: HostProps, locale: Locale): ResultStory {
  const t = TEXT[locale];
  const miss = (row: StatRow) => missSize(row.stat, row.guess, row.actual);
  const best = view.rows.reduce<StatRow | undefined>((top, row) => !top || row.points > top.points || row.points === top.points && miss(row) < miss(top) ? row : top, undefined);
  // Every point there was: that is the news, not one of five equal numbers.
  const close = view.rows.filter(row => row.points >= 80).length, full = view.sum === view.max;
  return {
    headline: full ? t.full : best ? `${statOf(best.stat, best.country, locale)}, ${missText(best.stat, best.guess, best.actual, locale)}` : t.none,
    mark: best && !full ? <Flag iso2={best.country.iso2} size="s" alt="" eager /> : undefined,
    line: full ? t.fullLine : best && best.points === 0 ? t.nearest : close >= 2 ? t.line(close) : t.alone,
    figure: { value: String(view.sum), of: t.of },
    won: view.sum >= 300, full,
    review: { title: t.title, count: `${view.sum} ${t.of}`, body: <Review view={view} locale={locale} /> },
    share: buildStatGuesserShareText({ total: view.sum, max: view.max, points: view.rows.map(row => row.points), practice: view.mode === "practice" }, host.dateKey, locale),
  };
}
