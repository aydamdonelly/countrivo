import { cssHex, cssRgb, hslToRgb, unpackRgb } from "@/lib/game-logic/flag-mixer/colour";
import type { MixerView } from "@/lib/game-logic/flag-mixer/view";
import { roundWord } from "@/games/estimate-views";
import { FlagArt } from "./flag-art";
import "./flag-mixer.css";

/*
 * Flag Mixer without JavaScript: a server component inside the play page's <noscript> form.
 * The browser's own colour picker is the control; there is no live preview on the flag, and
 * the label says what the colour is for. It renders the same sanitized view as the board, so
 * it knows the shade no earlier than the board does.
 *
 * It may import FlagArt (no state, effect or ref hook) and never ./board, which is full of
 * them: those hooks do not exist where a server component renders. The flags take prefixes of
 * their own, because the hidden board of the host is still in the document and two elements
 * must never share an id.
 */
export function MixerNoScript({ view }: { view: MixerView }) {
  const round = view.round;
  if (!round) {
    return (
      <details open>
        <summary className="t-body">How it went</summary>
        {view.history.map((row, i) => (
          <p className="t-body" key={`${i}:${row.name}`}>
            {row.name}, the {row.family}: {row.points * row.weight} of {100 * row.weight}. {row.difference}
          </p>
        ))}
      </details>
    );
  }
  const weight = round.doubled ? 2 : 1;
  const last = round.index + 1 >= round.total;
  const flagProps = { art: round.art, palette: round.palette, mixSlot: round.mixSlot };
  const progress = <p className="t-body">Flag {round.index + 1} of {round.total}. {view.total} of 600.{round.doubled ? " Last flag, counts double." : ""}</p>;
  if (view.phase === "reveal" && round.guess && round.target !== null && round.points !== null) {
    return (
      <>
        <h2 className="t-h2">The flag of {round.name}</h2>
        {progress}
        <div className="fm-ns-pair">
          <figure>
            <FlagArt {...flagProps} className="fm-ns-flag" colour={cssRgb(hslToRgb(round.guess))} prefix="fm-n-" label={`Your mix in the flag of ${round.name}`} />
            <figcaption className="t-meta">Your mix</figcaption>
          </figure>
          <figure>
            <FlagArt {...flagProps} className="fm-ns-flag" colour={cssRgb(unpackRgb(round.target))} prefix="fm-nt-" label={`The flag of ${round.name}`} />
            <figcaption className="t-meta">The flag</figcaption>
          </figure>
        </div>
        <p className="t-h3">{roundWord(round.points)}. {round.points * weight} of {100 * weight}.</p>
        <p className="t-body">{round.difference}</p>
        <button name="move" value="next">{last ? "See result" : "Next"}</button>
      </>
    );
  }
  return (
    <>
      <h2 className="t-h2">Mix the {round.family} in the flag of {round.name}</h2>
      {progress}
      <FlagArt {...flagProps} className="fm-ns-flag" colour={cssRgb(hslToRgb(round.start))} prefix="fm-n-" label={`The flag of ${round.name} with a stand-in colour in place of the ${round.family}`} />
      <label>Your colour for the {round.family} part <input type="color" name="mix" defaultValue={cssHex(hslToRgb(round.start))} /></label>
      <button name="move" value="lock">Lock in</button>
    </>
  );
}
