import type { StatQuickView } from "@/games/quick-views";
import { inSentence } from "@/games/quick-words";
import type { Locale, Localized } from "@/i18n/locale";
import { Flag } from "@/ui/flag";
import { Review } from "./review";
import { contextLine, gapText, statName, statQuestion, valueText } from "./words";

const TEXT: Localized<{ how: string; round: (index: number, total: number, sum: number) => string; double: string; guess: string; lock: string; next: string; result: string; told: (guess: string, answer: string, gap: string, points: number, max: number) => string }> = {
  en: { how: "How it went", round: (index, total, sum) => `Number ${index} of ${total}. ${sum} of 600.`, double: "Counts double.", guess: "Your guess", lock: "Lock in", next: "Next", result: "See result",
    told: (guess, answer, gap, points, max) => `You said ${guess}. The answer is ${answer}. ${gap}. ${points} of ${max}.` },
  de: { how: "So lief es", round: (index, total, sum) => `Zahl ${index} von ${total}. ${sum} von 600.`, double: "Zählt doppelt.", guess: "Dein Tipp", lock: "Festlegen", next: "Weiter", result: "Zum Ergebnis",
    told: (guess, answer, gap, points, max) => `Dein Tipp: ${guess}. Die Antwort ist ${answer}. ${gap}. ${points} von ${max}.` },
};

/*
 * Stat Guesser without JavaScript: a server component inside the play page's <noscript> form. A select holds
 * every step of the ruler in words and opens on none, as the board does: no guess is made for the player.
 */
export function StatNoScript({ view, locale, done }: { view: StatQuickView; locale: Locale; done: boolean }) {
  const t = TEXT[locale];
  if (done) return <details open><summary className="t-body">{t.how}</summary><Review view={view} locale={locale} /></details>;
  const weight = view.doubled ? 2 : 1;
  const progress = <p className="t-body">{t.round(view.round + 1, view.total, view.sum)}{view.doubled ? ` ${t.double}` : ""}</p>;
  if (view.phase === "reveal" && view.actualValue !== null && view.guessValue !== null && view.points !== null) return <>
    {progress}
    <p className="t-h3">{t.told(valueText(view.stat, view.guessValue, locale), valueText(view.stat, view.actualValue, locale), gapText(view.stat, view.guessValue, view.actualValue, locale), view.points * weight, 100 * weight)}</p>
    {view.context.length ? <p className="t-body">{contextLine(view.context.map(country => inSentence(country, locale)), locale)}</p> : null}
    <button name="move" value="next">{view.round + 1 >= view.total ? t.result : t.next}</button>
  </>;
  return <>
    {progress}
    <p className="t-h3">{statQuestion(view.stat, view.country, locale)}</p>
    <p className="t-meta">{statName(view.stat, locale)}{view.year ? `, ${view.year}` : ""}</p>
    <div>{view.refs.map(ref => <p className="t-body" key={ref.iso3}><Flag iso2={ref.iso2} size="xs" alt="" /> {ref.name}: {valueText(view.stat, ref.value, locale)}</p>)}</div>
    <label>{t.guess}<select name="index" required defaultValue=""><option value="" disabled>–</option>{view.ruler.steps.map((value, i) => <option value={i} key={i}>{valueText(view.stat, value, locale)}</option>)}</select></label>
    <button>{t.lock}</button>
  </>;
}
