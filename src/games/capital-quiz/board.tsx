"use client";

import type { LocalBoardProps } from "@/features/play/game-host";
import { PlayDock, PlayStage, useFrameTelling } from "@/features/play/shell/stage";
import { capitalName } from "@/i18n/capitals";
import { useCountryName, useLocale, useText } from "@/i18n/context";
import { englishCountry } from "@/i18n/english";
import type { Localized } from "@/i18n/locale";
import { CAPITAL_REGIONS, canChooseRegion } from "@/lib/game-logic/capital-quiz/engine";
import { optionState } from "@/games/_shared/option-list";
import { Button } from "@/ui/button";
import { Clay } from "@/ui/clay";
import { Flag } from "@/ui/flag";
import { CheckIcon } from "@/ui/icons/check";
import { CrossIcon } from "@/ui/icons/cross";
import type { CapitalAction, CapitalState } from "./module";
import { capitalExplanation, capitalPrompt, regionWords, scopeTitle } from "./words";
import "@/features/play/board.css";

/** The face of the clay globe (cl-24) that shows a country's region. */
function globeFace(region: string): string {
  if (region === "Americas") return "americas";
  if (region === "Asia") return "asia";
  if (region === "Oceania") return "pacific";
  return "afreu";
}

interface Words {
  from: string;
  /** The line over the name: `What is the capital of the` stands over `Netherlands`. */
  lead: (iso3: string, name: string) => string;
  cities: string;
  hint: string;
  right: string;
  wrong: string;
  next: string;
  result: string;
  best: (score: number, total: number) => string;
}

const TEXT: Localized<Words> = {
  en: { from: "Capitals from", lead: (iso3, name) => englishCountry(iso3, name) === name ? "What is the capital of" : "What is the capital of the", cities: "Four cities", hint: "Pick the capital", right: "Right.", wrong: "Not quite.", next: "Next country", result: "See result", best: (score, total) => `Your best: ${score} of ${total}` },
  de: { from: "Hauptstädte aus", lead: () => "Hauptstadt gesucht", cities: "Vier Städte", hint: "Wähl die Hauptstadt", right: "Richtig.", wrong: "Nicht ganz.", next: "Nächstes Land", result: "Zum Ergebnis", best: (score, total) => `Dein Bestwert: ${score} von ${total}` },
};

/**
 * Capital Quiz: the continent to play (before the first pick only), the country with its flag, four cities,
 * and after the pick the right one with one sentence. The board renders entirely from `state`, so the first
 * HTML is the first question.
 */
export function Board({ state, dispatch, busy, best, stage }: LocalBoardProps<CapitalState, CapitalAction>) {
  const t = useText(TEXT);
  const locale = useLocale();
  const name = useCountryName();
  const telling = useFrameTelling();
  const { g } = state;
  if (g.phase === "results") return null;
  const question = g.questions[g.current];
  const reveal = g.phase === "reveal";
  const chosen = g.answers[g.current];
  const right = chosen === question.correctIndex;
  const last = g.current + 1 >= g.questions.length;
  const country = name(question.iso3, question.country);
  const choosing = canChooseRegion(g);
  const prompt = capitalPrompt(question, locale);
  const told = reveal ? `${right ? t.right : t.wrong} ${capitalExplanation(question, country, locale)}` : "";

  return <>
    <PlayStage ref={stage} className="cq" data-phase={g.phase}>
      {choosing ? <div className="cq-regions" role="group" aria-label={t.from}>
        {CAPITAL_REGIONS.map(region => <button key={region} type="button" className="cq-region" aria-pressed={g.region === region} onClick={() => dispatch({ t: "region", r: region })}>{regionWords(region, locale).name}</button>)}
      </div> : <p className="cq-scope">{scopeTitle(g.region, locale)}</p>}

      <div className="cq-ask">
        <Clay object="cl-24" state={globeFace(question.region)} sizes="72px" loading="eager" className="cq-globe" />
        <p className="cq-lead">{t.lead(question.iso3, country)}</p>
        <h2 className="cq-country"><Flag iso2={question.iso2} size="s" alt="" eager /><span>{country}</span></h2>
        {reveal ? <p className="cq-told rv-verdict" aria-hidden="true"><b>{right ? t.right : t.wrong}</b> {capitalExplanation(question, country, locale)}</p>
          : <p className="cq-told">{prompt ?? (choosing && best !== null ? t.best(best, g.questions.length) : "")}</p>}
        <p className="sr-only" role="status">{telling.told ? told : ""}</p>
      </div>

      <div className="cq-opts" role="group" aria-label={t.cities} data-busy={busy || reveal || undefined}>
        {question.options.map((city, index) => {
          const shown = optionState(index, chosen, question.correctIndex, reveal);
          return <button key={`${g.current}-${city}`} type="button" className="cq-opt" data-state={shown} disabled={reveal} onClick={() => dispatch({ t: "pick", i: index })}>
            <span className="lbl">{capitalName(locale, city)}</span>
            {shown === "chosen-right" || shown === "answer" ? <CheckIcon size={18} /> : shown === "chosen-wrong" ? <CrossIcon size={18} /> : <kbd aria-hidden="true">{index + 1}</kbd>}
          </button>;
        })}
      </div>
    </PlayStage>
    <PlayDock hint={t.hint}>
      {reveal ? <Button block className="rv-verdict" onClick={() => (telling.armed() ? dispatch({ t: "next" }) : telling.skip())}>{last ? t.result : t.next}</Button> : null}
    </PlayDock>
  </>;
}
