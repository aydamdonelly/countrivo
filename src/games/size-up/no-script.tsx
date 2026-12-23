import { SLIDER_STEPS, START_STEP, areaForStep, formatArea, guessLine, sentenceStart } from "@/lib/game-logic/size-up/rules";
import type { SizeUpView } from "@/lib/game-logic/size-up/view";
import { sizeWord } from "./format";
import { Stage, StageKey } from "./stage";
import "./size-up.css";

/** The sizes the form offers: every tenth step of the slider, 41 of them, from about 3.1% to about 32 times the first country. */
const STEPS: readonly number[] = Array.from({ length: (2 * SLIDER_STEPS) / 10 + 1 }, (_, i) => i * 10 - SLIDER_STEPS);

/*
 * Size Up without JavaScript: a server component inside the play page's <noscript> form. A
 * select is the control: 41 sizes in words, ten slider steps apart, so the best option is at
 * most five steps from any truth, and no two of them read the same (the rules write a share
 * under a tenth with one decimal). It opens on no size at all: the board locks none that nobody
 * has set, and neither does the form. There is no live preview; the two outlines are drawn at
 * equal area, which is where every round opens. It renders the same sanitized view as the
 * board, so it knows the size no earlier than the board does.
 *
 * It may import the stage (no state, effect or ref hook) and never ./board, which is full of
 * them: those hooks do not exist where a server component renders. The stage writes no id, so
 * it can stand in one document with the hidden board of the host.
 */
export function SizeNoScript({ view }: { view: SizeUpView }) {
  const round = view.round;
  if (!round) {
    return (
      <details open>
        <summary className="t-body">How it went</summary>
        {view.history.map((row, i) => (
          <p className="t-body" key={`${i}:${row.target.name}`}>
            {row.target.name} next to {row.reference.called}: {row.points * row.weight} of {100 * row.weight}. {row.fact}
          </p>
        ))}
      </details>
    );
  }
  const { reference, target } = round;
  const weight = round.doubled ? 2 : 1;
  const last = round.index + 1 >= round.total;
  const progress = <p className="t-body">Pair {round.index + 1} of {round.total}. {view.total} of 600.{round.doubled ? " Last pair, counts double." : ""}</p>;
  if (view.phase === "reveal" && round.guess !== null && round.truth !== null && round.points !== null) {
    return (
      <>
        <h2 className="t-h2">{target.name} next to {reference.called}</h2>
        {progress}
        <div className="su-ns">
          <Stage reference={reference} target={target} step={round.guess} truthArea={round.truth.area} settled points={round.points} label={`At the true size. ${round.truth.fact}`} />
        </div>
        <StageKey guessArea={areaForStep(reference.area, round.guess)} truthArea={round.truth.area} points={round.points} />
        <p className="t-h3">{sizeWord(round.points)}. {round.points * weight} of {100 * weight}.</p>
        <p className="t-body">You said {guessLine(reference.called, round.guess)}. {round.truth.fact}</p>
        <button name="move" value="next">{last ? "See result" : "Next"}</button>
      </>
    );
  }
  return (
    <>
      <h2 className="t-h2">How big is {target.called} next to {reference.called}?</h2>
      {progress}
      <div className="su-ns">
        <Stage reference={reference} target={target} step={START_STEP} truthArea={null} settled label={`${target.name} drawn at the size of ${reference.called}, beside ${reference.called} at its true size`} />
      </div>
      <p className="t-body">{sentenceStart(reference.called)} is {formatArea(reference.area)} and drawn at its true size. {sentenceStart(target.called)} is drawn at the same area.</p>
      <label>How big is {target.called}? <select name="step" defaultValue="" required><option value="">Choose a size</option>{STEPS.map((step) => <option key={step} value={step}>{guessLine(reference.called, step)}</option>)}</select></label>
      <button name="move" value="lock">Lock in</button>
    </>
  );
}
