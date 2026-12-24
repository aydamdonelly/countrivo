/* eslint-disable @next/next/no-img-element -- opaque static quiz flags bypass identifying asset names */
import type { FlagQuickView } from "@/games/quick-views";
import type { Locale, Localized } from "@/i18n/locale";
import { flagWords } from "./words";

const TEXT: Localized<{ how: string; row: (name: string, guess: string, correct: boolean, points: number) => string }> = {
  en: { how: "How it went", row: (name, guess, correct, points) => correct ? `${name}. Right. Points: ${points}.` : `${name}. You picked ${guess}. Points: 0.` },
  de: { how: "So lief es", row: (name, guess, correct, points) => correct ? `${name}. Richtig. Punkte: ${points}.` : `${name}. Du hast ${guess} gewählt. Punkte: 0.` },
};

/*
 * The ten-flag quiz without JavaScript: a server component inside the play page's <noscript> form, one button per
 * name. The sprint runs on a live clock and has no such form. The flag keeps its opaque file name, so the page
 * source tells no more than the picture.
 */
export function FlagNoScript({ view, locale, done }: { view: FlagQuickView; locale: Locale; done: boolean }) {
  const t = TEXT[locale], words = flagWords(locale);
  if (done) return <details open><summary className="t-body">{t.how}</summary>{view.rows.map((row, i) => <p className="t-body" key={i}>{t.row(row.name, row.guess, row.correct, row.points)}</p>)}</details>;
  const progress = <p className="t-body">{words.round(view.round + 1, view.total)}. {view.points} {words.of(view.max)}.{view.doubled ? ` ${words.double}.` : ""}</p>;
  if (view.phase === "reveal") {
    const answer = view.correctIndex === null ? "" : view.options[view.correctIndex] ?? "", guess = view.picked === null ? "" : view.options[view.picked] ?? "";
    return <>
      {progress}
      <p className="t-h3">{view.picked === view.correctIndex ? `${words.correct} ${answer}.` : words.picked(guess, answer)}</p>
      {view.fact ? <p className="t-body">{view.fact}</p> : null}
      <button name="move" value="next">{view.round + 1 >= view.total ? words.seeResult : words.next}</button>
    </>;
  }
  return <>
    {progress}
    <img src={view.flagSrc} alt={words.flagAlt} width={280} height={210} />
    <p className="t-h3">{words.which}</p>
    {view.options.map((name, i) => <button name="choice" value={i} key={i}>{name}</button>)}
  </>;
}
