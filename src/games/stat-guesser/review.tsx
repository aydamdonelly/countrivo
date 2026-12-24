import type { StatQuickView } from "@/games/quick-views";
import type { Locale, Localized } from "@/i18n/locale";
import { Flag } from "@/ui/flag";
import { gapText, statName, valueText } from "./words";
import "@/games/games.css";

const TEXT: Localized<{ said: (guess: string) => string; of: (max: number) => string }> = {
  en: { said: guess => `You said ${guess}`, of: max => `of ${max}` },
  de: { said: guess => `Dein Tipp: ${guess}`, of: max => `von ${max}` },
};

/** Every round of a finished game: the country and its statistic, the true value, the guess and what it earned. */
export function Review({ view, locale }: { view: StatQuickView; locale: Locale }) {
  const t = TEXT[locale];
  return <ol className="sg-review">
    {view.rows.map((row, index) => {
      const weight = row.doubled ? 2 : 1;
      return <li className="sg-review-row" key={`${index}:${row.country.iso3}`} data-tone={row.points >= 50 ? undefined : "miss"}>
        <Flag iso2={row.country.iso2} size="xs" alt="" />
        <span className="sg-review-body">
          <span className="sg-review-head"><b>{row.country.name}</b> <span>{statName(row.stat, locale)}</span></span>
          <small>{t.said(valueText(row.stat, row.guess, locale))}. {gapText(row.stat, row.guess, row.actual, locale)}.</small>
        </span>
        <span className="sg-review-side"><b className="num">{valueText(row.stat, row.actual, locale)}</b><small className="num">{row.points * weight} {t.of(100 * weight)}</small></span>
      </li>;
    })}
  </ol>;
}
