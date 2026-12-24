import type { Locale, Localized } from "@/i18n/locale";
import { SLIDER_STEPS, START_STEP, areaForStep } from "@/lib/game-logic/size-up/rules";
import type { SizeUpView } from "@/lib/game-logic/size-up/view";
import { SIZE_WORDS, areaText, gapOf, gapText, sizeLine, startOf } from "@/lib/game-logic/size-up/words";
import { Stage, StageKey } from "./stage";
import "@/games/games.css";

/** The sizes the form offers: every tenth step of the slider, 41 of them, from about 3.1% to about 32 times the first country. */
const STEPS: readonly number[] = Array.from({ length: (2 * SLIDER_STEPS) / 10 + 1 }, (_, i) => i * 10 - SLIDER_STEPS);

interface Words {
  went: string;
  beside: (target: string, reference: string) => string;
  progress: (index: number, total: number, points: number) => string;
  last: string;
  /** What stands beside the drawing: the first country's area, and that the second is drawn as large. */
  opening: (reference: string, area: string, target: string, many: boolean, manyTarget: boolean) => string;
  choose: (target: string, many: boolean) => string;
  none: string;
}

const TEXT: Localized<Words> = {
  en: {
    went: "How it went",
    beside: (target, reference) => `${target} next to ${reference}`,
    progress: (index, total, points) => `Pair ${index} of ${total}. ${points} of 600.`,
    last: " Last pair, counts double.",
    opening: (reference, area, target) => `${startOf(reference)} is ${area} and drawn at its true size. ${startOf(target)} is drawn at the same area.`,
    choose: target => `How big is ${target}?`,
    none: "Choose a size",
  },
  de: {
    went: "So lief es",
    beside: (target, reference) => `${target} neben ${reference}`,
    progress: (index, total, points) => `Paar ${index} von ${total}. ${points} von 600.`,
    last: " Letztes Paar, zählt doppelt.",
    opening: (reference, area, target, many, manyTarget) => `${startOf(reference)} ${many ? "sind" : "ist"} ${area} groß und in wahrer Größe gezeichnet. ${startOf(target)} ${manyTarget ? "sind" : "ist"} gleich groß gezeichnet.`,
    choose: (target, many) => `Wie groß ${many ? "sind" : "ist"} ${target}?`,
    none: "Größe wählen",
  },
};

/*
 * Size Up without JavaScript: a server component inside the play page's <noscript> form. A
 * select is the control: 41 sizes in words, ten slider steps apart, so the best option is at
 * most five steps from any truth, and no two of them read the same (the rules write a share
 * under a tenth with one decimal). It opens on no size at all: the board locks none that nobody
 * has set, and neither does the form. There is no live preview; the two outlines are drawn at
 * equal area, which is where every round opens. It renders the same sanitized view as the
 * board, so it knows the size no earlier than the board does, and in the same language.
 *
 * It may import the stage (no state, effect or ref hook) and never ./board, which is full of
 * them: those hooks do not exist where a server component renders. The stage writes no id, so
 * it can stand in one document with the hidden board of the host.
 */
export function SizeNoScript({ view, locale }: { view: SizeUpView; locale: Locale }) {
  const t = TEXT[locale], words = SIZE_WORDS[locale];
  const round = view.round;
  if (!round) {
    return (
      <details open>
        <summary className="t-body">{t.went}</summary>
        {view.history.map((row, i) => (
          <p className="t-body" key={`${i}:${row.target.iso2}`}>
            {t.beside(row.target.name, row.reference.beside)}: {row.points * row.weight} {words.of(100 * row.weight)}. {row.fact}
          </p>
        ))}
      </details>
    );
  }
  const { reference, target } = round;
  const weight = round.doubled ? 2 : 1;
  const last = round.index + 1 >= round.total;
  const progress = <p className="t-body">{t.progress(round.index + 1, round.total, view.total)}{round.doubled ? t.last : ""}</p>;
  if (view.phase === "reveal" && round.guess !== null && round.truth !== null && round.points !== null) {
    const guessArea = areaForStep(reference.area, round.guess);
    return (
      <>
        <h2 className="t-h2">{t.beside(target.name, reference.beside)}</h2>
        {progress}
        <div className="su-ns">
          <Stage reference={reference} target={target} step={round.guess} truthArea={round.truth.area} settled points={round.points} label={words.drawnTrue(round.truth.fact)} />
        </div>
        <StageKey guessArea={guessArea} truthArea={round.truth.area} points={round.points} locale={locale} />
        <p className="t-h3">{gapText(gapOf(guessArea, round.truth.area), locale)}. {round.points * weight} {words.of(100 * weight)}.</p>
        <p className="t-body">{words.said(sizeLine(reference, round.guess, locale))} {round.truth.fact}</p>
        <button name="move" value="next">{last ? words.result : words.next}</button>
      </>
    );
  }
  return (
    <>
      <h2 className="t-h2">{words.question(target, reference)}</h2>
      {progress}
      <div className="su-ns">
        <Stage reference={reference} target={target} step={START_STEP} truthArea={null} settled label={words.drawn(target, reference, sizeLine(reference, START_STEP, locale))} />
      </div>
      <p className="t-body">{t.opening(reference.called, areaText(reference.area, locale), target.called, reference.many, target.many)}</p>
      <label>{t.choose(target.called, target.many)} <select name="step" defaultValue="" required><option value="">{t.none}</option>{STEPS.map((step) => <option key={step} value={step}>{sizeLine(reference, step, locale)}</option>)}</select></label>
      <button name="move" value="lock">{words.lock}</button>
    </>
  );
}
