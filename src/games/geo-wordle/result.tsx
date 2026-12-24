import { useState } from "react";
import { useCountryName, useLocale, useText } from "@/i18n/context";
import { capitalName } from "@/i18n/capitals";
import { englishCountry } from "@/i18n/english";
import { germanCountry, sentenceStart } from "@/i18n/german";
import type { Localized } from "@/i18n/locale";
import { countryBriefs } from "@/lib/data/briefs";
import { capitalBonusChoices, capitalIsAccepted } from "@/lib/game-logic/geo-wordle/bonus";
import type { GeoAnswer, GeoWordleView } from "@/lib/game-logic/geo-wordle/engine";
import { mulberry32, seededShuffle } from "@/lib/seeded-random";
import { Button } from "@/ui/button";
import { Flag } from "@/ui/flag";
import { CheckIcon } from "@/ui/icons/check";
import { CrossIcon } from "@/ui/icons/cross";
import { Link } from "@/ui/link";
import { Arrow } from "./map";
import { GEO_TEXT, bandWord, km } from "./text";

const BANDS = ["cold", "cool", "warm", "hot", "burning"] as const;

const KEY: Localized<{ far: string; near: string; label: string }> = {
  en: { far: "6,000 km and more", near: "under 500 km", label: "The colours run from far to near" },
  de: { far: "6.000 km und mehr", near: "unter 500 km", label: "Die Farben laufen von weit zu nah" },
};

/** What the five colours of the map mean. */
export function HeatKey() {
  const t = useText(KEY);
  return <figcaption className="gw-key" aria-label={t.label}><span>{t.far}</span><span className="gw-key-dots" aria-hidden="true">{BANDS.map(band => <i key={band} className={`gw-heat-${band}`} />)}</span><span>{t.near}</span></figcaption>;
}

/** Every row of the finished board: your guess, how far it was and which way the country lay. */
export function GeoReview({ view }: { view: GeoWordleView }) {
  const t = useText(GEO_TEXT), locale = useLocale();
  const rows = view.guesses.map(guess => ({ guess, clue: false }));
  if (view.clueAt !== null) rows.splice(view.clueAt, 0, { guess: view.guesses[0], clue: true });
  return <div className="rrows t-row gw-review">
    {rows.map(({ guess, clue }, i) => clue
      ? <div className="rrow" key="clue"><span className="num">{i + 1}</span><span className="nm">{t.outline}</span><span className="v mute">{t.outlineCost}</span></div>
      : <div className="rrow" key={guess.iso3}>
        <span className="num">{i + 1}</span>
        <span className="nm gw-review-name"><Flag iso2={guess.iso2} size="xs" alt="" /><span>{guess.name}</span></span>
        {guess.correct ? <span className="v gw-review-found"><CheckIcon size={18} className="ic-ok" />{t.found}</span>
          : <span className="v gw-review-facts"><b className="num">{guess.sharedBorder ? "0 km" : guess.distanceKm === 0 ? t.veryClose : km(guess.distanceKm, locale)}</b><Arrow bearing={guess.bearingDeg} size={18} />
            <i className={`gw-band gw-heat-${guess.sharedBorder ? "burning" : guess.band}`}>{bandWord(guess, t)}</i><span className="sr-only">{t.heard(guess)}</span></span>}
      </div>)}
    {view.clue ? <figure className="gw-review-clue">{view.clue.label ? <b>{view.clue.label}</b> : <svg viewBox={view.clue.viewBox} role="img" aria-label={t.outlineAlt}><path d={view.clue.path} /></svg>}<figcaption>{t.outline}</figcaption></figure> : null}
  </div>;
}

interface Choice { iso3: string; name: string; iso2: string; correct: boolean }

function bonusChoices(answer: GeoAnswer): Choice[] {
  const seed = answer.iso3.split("").reduce((n, c) => n * 31 + c.charCodeAt(0), 7);
  const pool = seededShuffle(countryBriefs.filter(c => c.iso3 !== answer.iso3), mulberry32(seed));
  const correct = answer.borders.length ? pool.filter(c => answer.borders.includes(c.iso3)).slice(0, 6) : pool.filter(c => c.iso3 === answer.nearestCountry);
  const distractors = pool.filter(c => !answer.borders.includes(c.iso3) && c.iso3 !== answer.nearestCountry).slice(0, Math.max(0, (answer.borders.length ? 6 : 4) - correct.length));
  return seededShuffle([...correct.map(c => ({ iso3: c.iso3, name: c.displayName, iso2: c.iso2, correct: true })), ...distractors.map(c => ({ iso3: c.iso3, name: c.displayName, iso2: c.iso2, correct: false }))], mulberry32(seed + 1));
}

interface BonusWords {
  title: string; sub: (capital: boolean) => string; start: string; step: (i: number, n: number) => string;
  every: (answer: GeoAnswer) => string; three: (answer: GeoAnswer) => string; nearest: (answer: GeoAnswer) => string;
  check: string; next: string; done: string; all: string; some: (hits: number, of: number) => string;
  borders: (answer: GeoAnswer, n: number) => string; isNearest: (name: string) => string;
  right: string; wrong: string; source: string; more: (answer: GeoAnswer) => string;
  verdict: (name: string, ok: boolean) => string;
}

const BONUS: Localized<BonusWords> = {
  en: {
    title: "Bonus round", sub: capital => `Its neighbours${capital ? " and its capital" : ""}, just for fun. Your result stays as it is.`, start: "Start",
    step: (i, n) => `Bonus ${i} of ${n}`,
    every: a => `Tap every country that borders ${englishCountry(a.iso3, a.name)}.`, three: a => `Tap any three neighbours of ${englishCountry(a.iso3, a.name)}.`, nearest: a => `Which country lies nearest to ${englishCountry(a.iso3, a.name)}?`,
    check: "Check", next: "Next", done: "Done", all: "All found.", some: (hits, of) => `${hits} of ${of} found.`,
    borders: (a, n) => `${sentenceStart(englishCountry(a.iso3, a.name))} borders ${n} ${n === 1 ? "country" : "countries"}.`, isNearest: name => `Nearest is ${name}, measured from centre to centre.`,
    right: "Correct.", wrong: "Not quite.", source: "Source", more: a => `More about ${englishCountry(a.iso3, a.name)}`,
    verdict: (name, ok) => `${name}: ${ok ? "correct" : "not a match"}`,
  },
  de: {
    title: "Bonusrunde", sub: capital => `Die Nachbarn${capital ? " und die Hauptstadt" : ""}, nur zum Spaß. Dein Ergebnis bleibt, wie es ist.`, start: "Los",
    step: (i, n) => `Bonus ${i} von ${n}`,
    every: a => `Wähl jedes Land, das an ${germanCountry(a.iso3, a.name, "acc")} grenzt.`, three: a => `Wähl drei Nachbarn ${germanCountry(a.iso3, a.name, "of")}.`,
    nearest: a => `Welches Land liegt ${germanCountry(a.iso3, a.name, "dat")} am nächsten?`,
    check: "Prüfen", next: "Weiter", done: "Fertig", all: "Alle gefunden.", some: (hits, of) => `${hits} von ${of} gefunden.`,
    borders: (a, n) => `${n === 1 ? "1 Land grenzt" : `${n} Länder grenzen`} an ${germanCountry(a.iso3, a.name, "acc")}.`, isNearest: name => `Am nächsten: ${name}, gemessen von Mitte zu Mitte.`,
    right: "Richtig.", wrong: "Nicht ganz.", source: "Quelle", more: a => `Mehr über ${germanCountry(a.iso3, a.name, "acc")} (auf Englisch)`,
    verdict: (name, ok) => `${name}: ${ok ? "richtig" : "falsch"}`,
  },
};

/** Two questions about the country that was just found or missed. They change no result and stand below it, never in front of the next game. */
export function GeoBonus({ view }: { view: GeoWordleView }) {
  const t = useText(BONUS), locale = useLocale(), nameOf = useCountryName();
  const [stage, setStage] = useState<"offer" | "neighbours" | "capital" | "end">("offer");
  const [picks, setPicks] = useState<string[]>([]), [checked, setChecked] = useState(false), [capital, setCapital] = useState<string | null>(null);
  const answer = view.answer;
  if (!answer) return null;
  const choices = bonusChoices(answer), many = answer.borders.length > 6;
  const required = many ? 3 : choices.filter(c => c.correct).length, hits = choices.filter(c => c.correct && picks.includes(c.iso3)).length, wrong = picks.length - hits;
  const cities = capitalBonusChoices(answer.capitalsAccepted, mulberry32(answer.iso3.charCodeAt(0) * 17), city => capitalName(locale, city)), hasCapital = cities.length > 0;
  const steps = hasCapital ? 2 : 1;
  const nearest = countryBriefs.find(c => c.iso3 === answer.nearestCountry);
  const closing = <p className="gw-bonus-links"><a href={answer.capitalSourceUrl} target={answer.capitalSourceUrl.startsWith("/") ? undefined : "_blank"} rel="noreferrer">{t.source}: {answer.capitalSourceLabel}</a><Link href={`/countries/${answer.slug}`}>{t.more(answer)}</Link></p>;
  return <section className="gw-bonus" data-stage={stage}>
    {stage === "offer" ? <div className="gw-bonus-offer"><p><b>{t.title}</b><span>{t.sub(hasCapital)}</span></p><Button variant="secondary" onClick={() => setStage("neighbours")}>{t.start}</Button></div>
      : stage === "neighbours" ? <>
        <p className="gw-bonus-step">{t.step(1, steps)}</p>
        <h3 className="gw-bonus-ask">{answer.borders.length ? many ? t.three(answer) : t.every(answer) : t.nearest(answer)}</h3>
        <div className="gw-bonus-tiles">{choices.map(c => {
          const picked = picks.includes(c.iso3), name = nameOf(c.iso3, c.name);
          return <button key={c.iso3} type="button" className="gw-bonus-tile" data-picked={picked || undefined} data-mark={!checked ? undefined : picked && !c.correct ? "wrong" : c.correct ? picked ? "right" : "missed" : undefined}
            aria-pressed={picked} aria-label={checked ? t.verdict(name, c.correct) : undefined} disabled={checked}
            onClick={() => setPicks(p => p.includes(c.iso3) ? p.filter(x => x !== c.iso3) : answer.borders.length ? [...p, c.iso3] : [c.iso3])}>
            <Flag iso2={c.iso2} size="xs" alt="" /><span>{name}</span>{checked && c.correct ? <CheckIcon size={18} /> : checked && picked ? <CrossIcon size={18} /> : null}</button>;
        })}</div>
        {checked ? <>
          <p className="gw-bonus-said" role="status">{hits >= required && wrong === 0 ? t.all : t.some(Math.min(hits, required), required)} {answer.borders.length ? t.borders(answer, answer.borders.length) : nearest ? t.isNearest(nameOf(nearest.iso3, nearest.displayName)) : ""}</p>
          <Button variant="secondary" onClick={() => setStage(hasCapital ? "capital" : "end")}>{hasCapital ? t.next : t.done}</Button>
        </> : <Button variant="secondary" onClick={() => setChecked(true)} disabled={!picks.length}>{t.check}</Button>}
      </> : stage === "capital" ? <>
        <p className="gw-bonus-step">{t.step(2, 2)}</p>
        <h3 className="gw-bonus-ask"><Flag iso2={answer.iso2} size="xs" alt="" /> {answer.name}: {answer.capitalQuestion}</h3>
        <div className="gw-bonus-tiles">{cities.map(city => {
          const ok = capitalIsAccepted(answer.capitalsAccepted, city);
          return <button type="button" key={city} disabled={capital !== null} className="gw-bonus-tile" data-picked={capital === city || undefined} data-mark={capital === null ? undefined : capital === city && !ok ? "wrong" : ok ? capital === city ? "right" : "missed" : undefined}
            onClick={() => setCapital(city)}><span>{city}</span>{capital !== null && ok ? <CheckIcon size={18} /> : capital === city ? <CrossIcon size={18} /> : null}</button>;
        })}</div>
        {capital !== null ? <><p className="gw-bonus-said" role="status">{capitalIsAccepted(answer.capitalsAccepted, capital) ? t.right : t.wrong} {answer.capitalExplanation}</p>{closing}</> : null}
      </> : <><p className="gw-bonus-said">{answer.where}</p>{closing}</>}
  </section>;
}
