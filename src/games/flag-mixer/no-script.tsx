import type { Locale, Localized } from "@/i18n/locale";
import { cssHex, cssRgb, hslToRgb, unpackRgb, type MixFamily } from "@/lib/game-logic/flag-mixer/colour";
import type { MixerView } from "@/lib/game-logic/flag-mixer/view";
import { MIX_WORDS, familyNoun, familyWord, ownerText } from "@/lib/game-logic/flag-mixer/words";
import { FlagArt } from "./flag-art";
import "@/games/games.css";

interface Words {
  went: string;
  row: (name: string, family: MixFamily) => string;
  progress: (index: number, total: number, points: number) => string;
  last: string;
  /** What the flag shows before a colour is chosen. */
  standIn: (owner: string, family: MixFamily) => string;
  yours: (family: MixFamily) => string;
}

const TEXT: Localized<Words> = {
  en: {
    went: "How it went",
    row: (name, family) => `${name}, ${familyNoun(family, "en")}`,
    progress: (index, total, points) => `Flag ${index} of ${total}. ${points} of 600.`,
    last: " Last flag, counts double.",
    standIn: (owner, family) => `The flag ${owner} with a stand-in colour in place of ${familyNoun(family, "en")}`,
    yours: family => `Your colour for the ${familyWord(family, "en")} part`,
  },
  de: {
    went: "So lief es",
    row: (name, family) => `${name}, ${familyNoun(family, "de")}`,
    progress: (index, total, points) => `Flagge ${index} von ${total}. ${points} von 600.`,
    last: " Letzte Flagge, zählt doppelt.",
    standIn: (owner, family) => `Die Flagge ${owner} mit einer Ersatzfarbe anstelle von ${familyWord(family, "de")}`,
    yours: family => `Deine Farbe für ${familyNoun(family, "de")}`,
  },
};

/*
 * Flag Mixer without JavaScript: a server component inside the play page's <noscript> form.
 * The browser's own colour picker is the control; there is no live preview on the flag, and
 * the label says what the colour is for. It renders the same sanitized view as the board, so
 * it knows the shade no earlier than the board does, and in the same language.
 *
 * It may import FlagArt (no state, effect or ref hook) and never ./board, which is full of
 * them: those hooks do not exist where a server component renders. The flags take prefixes of
 * their own, because the hidden board of the host is still in the document and two elements
 * must never share an id.
 */
export function MixerNoScript({ view, locale }: { view: MixerView; locale: Locale }) {
  const t = TEXT[locale], words = MIX_WORDS[locale];
  const round = view.round;
  if (!round) {
    return (
      <details open>
        <summary className="t-body">{t.went}</summary>
        {view.history.map((row, i) => (
          <p className="t-body" key={`${i}:${row.iso2}`}>
            {t.row(row.name, row.family)}: {row.points * row.weight} {words.of(100 * row.weight)}. {row.difference}
          </p>
        ))}
      </details>
    );
  }
  const weight = round.doubled ? 2 : 1;
  const last = round.index + 1 >= round.total;
  const owner = ownerText(round.owner);
  const flagProps = { art: round.art, palette: round.palette, mixSlot: round.mixSlot };
  const progress = <p className="t-body">{t.progress(round.index + 1, round.total, view.total)}{round.doubled ? t.last : ""}</p>;
  if (view.phase === "reveal" && round.guess && round.target !== null && round.points !== null) {
    return (
      <>
        <h2 className="t-h2">{words.flagLine(owner)}</h2>
        {progress}
        <div className="fm-ns-pair">
          <figure>
            <FlagArt {...flagProps} className="fm-ns-flag" colour={cssRgb(hslToRgb(round.guess))} prefix="fm-n-" label={words.mixed(owner)} />
            <figcaption className="t-meta">{words.yourMix}</figcaption>
          </figure>
          <figure>
            <FlagArt {...flagProps} className="fm-ns-flag" colour={cssRgb(unpackRgb(round.target))} prefix="fm-nt-" label={words.real(owner)} />
            <figcaption className="t-meta">{words.theFlag}</figcaption>
          </figure>
        </div>
        <p className="t-h3">{round.verdict}. {round.points * weight} {words.of(100 * weight)}.</p>
        <p className="t-body">{round.difference}</p>
        <button name="move" value="next">{last ? words.result : words.next}</button>
      </>
    );
  }
  return (
    <>
      <h2 className="t-h2">{words.taskLine(round.family, owner)}</h2>
      {progress}
      <FlagArt {...flagProps} className="fm-ns-flag" colour={cssRgb(hslToRgb(round.start))} prefix="fm-n-" label={t.standIn(owner, round.family)} />
      <label>{t.yours(round.family)} <input type="color" name="mix" defaultValue={cssHex(hslToRgb(round.start))} /></label>
      <button name="move" value="lock">{words.lock}</button>
    </>
  );
}
