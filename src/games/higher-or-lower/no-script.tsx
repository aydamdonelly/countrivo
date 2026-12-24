import type { HigherQuickView } from "@/games/quick-views";
import type { Locale, Localized } from "@/i18n/locale";
import { callWords, cardValue } from "@/lib/game-logic/higher-or-lower/stats";
import { Review } from "./review";
import { higherWords, question, spokenVerdict, unitLine } from "./words";

const TEXT: Localized<{ how: string; call: (index: number, total: number) => string; points: (points: number) => string; row: (count: number) => string }> = {
  en: { how: "How it went", call: (index, total) => `Call ${index} of ${total}.`, points: points => `${points} of 13.`, row: count => `${count} in a row.` },
  de: { how: "So lief es", call: (index, total) => `Frage ${index} von ${total}.`, points: points => `${points} von 13.`, row: count => `${count} in Folge.` },
};

/*
 * Higher or Lower without JavaScript: a server component inside the play page's <noscript> form. Two buttons
 * make the call, a third goes on. It renders the same sanitized view as the board, so it knows the hidden value
 * no earlier than the board does.
 */
export function HigherNoScript({ view, locale, done }: { view: HigherQuickView; locale: Locale; done: boolean }) {
  const t = TEXT[locale], words = higherWords(locale), calls = callWords(view.stat, locale);
  if (done) return <details open><summary className="t-body">{t.how}</summary><Review view={view} locale={locale} /></details>;
  const progress = <p className="t-body">{view.mode === "daily" ? `${t.call(view.round + 1, view.total)} ${t.points(view.points)}` : t.row(view.streak)}{view.doubled ? ` ${words.double}.` : ""}</p>;
  if (view.phase === "reveal") return <>
    {progress}
    <p className="t-h3">{spokenVerdict(view, locale)}</p>
    <button name="move" value="next">{view.round + 1 >= view.total ? words.result : words.next}</button>
  </>;
  return <>
    {progress}
    <p className="t-body">{view.left.name}: {cardValue(view.stat, view.left.value, locale)} ({unitLine(view.stat, view.year, locale)})</p>
    <p className="t-h3">{question(view.stat, view.right, locale)}</p>
    <button name="choice" value="lower">{calls.lower}</button>
    <button name="choice" value="higher">{calls.higher}</button>
  </>;
}
