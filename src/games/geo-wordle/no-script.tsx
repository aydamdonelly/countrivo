import type { Locale } from "@/i18n/locale";
import { guessableCountries, type GeoWordleView } from "@/lib/game-logic/geo-wordle/engine";
import { localName, nameCollator } from "@/lib/game-logic/geo-wordle/input";
import { GEO_TEXT, MAX_ROWS, bandWord, km } from "./text";

const WORDS = {
  en: { guess: "Guess a country", send: "Guess", outline: "Show the outline, costs 1 guess", answer: (name: string) => `The answer is ${name}.`, towards: "towards the" },
  de: { guess: "Rate ein Land", send: "Raten", outline: "Umriss zeigen, kostet 1 Versuch", answer: (name: string) => `Gesucht war: ${name}.`, towards: "Richtung" },
} as const;

/*
 * GeoWordle without JavaScript: a server component inside the play page's <noscript> form. The
 * field offers every country in the reader's language and the server reads English and German
 * names alike. It renders the same sanitized view as the board, so it knows the answer no
 * earlier than the board does.
 */
export function GeoNoScript({ view, locale }: { view: GeoWordleView; locale: Locale }) {
  const t = GEO_TEXT[locale], w = WORDS[locale];
  const rows = view.guesses.length + (view.clueAt === null ? 0 : 1);
  const names = guessableCountries().filter(c => !view.guesses.some(g => g.iso3 === c.iso3)).map(c => localName(c, locale)).sort(nameCollator(locale).compare);
  return <>
    {view.phase === "playing" ? <p className="t-body">{t.round(Math.min(rows + 1, MAX_ROWS))}. {t.first}</p> : null}
    {view.guesses.map(guess => <p className="t-body" key={guess.iso3}>{guess.name}: {guess.correct ? t.found : `${guess.sharedBorder ? "0 km" : km(guess.distanceKm, locale)}, ${w.towards} ${t.towards[Math.round(guess.bearingDeg / 45) % 8]}, ${bandWord(guess, t)}`}</p>)}
    {view.clue ? view.clue.label ? <p className="t-body">{t.outline}: {view.clue.label}</p> : <svg viewBox={view.clue.viewBox} width="160" height="160" role="img" aria-label={t.outlineAlt}><path d={view.clue.path} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg> : null}
    {view.phase === "playing" ? <>
      <label>{w.guess}<input name="country" list="country-options" autoComplete="off" /></label>
      <datalist id="country-options">{names.map(name => <option key={name} value={name} />)}</datalist>
      <button>{w.send}</button>
      {view.clueAt === null && view.guesses.length >= 2 ? <button name="move" value="clue">{w.outline}</button> : null}
    </> : <p className="t-body">{w.answer(view.answer?.name ?? "")}</p>}
  </>;
}
