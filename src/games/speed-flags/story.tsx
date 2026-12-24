import type { LocalStory } from "@/features/play/game-host";
import type { ResultStory } from "@/features/play/shell/types";
import { useCountryName } from "@/i18n/context";
import type { Locale, Localized } from "@/i18n/locale";
import type { SpeedFlagsState } from "@/lib/game-logic/speed-flags/engine";
import { buildSpeedFlagsShare } from "@/lib/share/speed-flags";
import { Flag } from "@/ui/flag";
import { CheckIcon } from "@/ui/icons/check";
import { CrossIcon } from "@/ui/icons/cross";
import { SPEED_SECONDS } from "./module";

interface Words {
  headline: (count: number) => string;
  first: string;
  record: (before: number) => string;
  level: string;
  short: (gap: number, best: number) => string;
  title: string;
  count: (right: number, total: number) => string;
  said: (name: string) => string;
  right: string;
  wrong: string;
}

const TEXT: Localized<Words> = {
  en: {
    headline: count => count === 0 ? "No flag this time" : `${count} ${count === 1 ? "flag" : "flags"} in ${SPEED_SECONDS} seconds`,
    first: "Your first run. That is the mark to beat.", record: before => `A new best. It was ${before} before.`, level: "Level with your best.",
    short: (gap, best) => `${gap} short of your best of ${best}.`, title: "Every flag you saw", count: (right, total) => `${right} of ${total} right`,
    said: name => `You said ${name}`, right: "Right", wrong: "Wrong",
  },
  de: {
    headline: count => count === 0 ? "Diesmal keine Flagge" : `${count} ${count === 1 ? "Flagge" : "Flaggen"} in ${SPEED_SECONDS} Sekunden`,
    first: "Deine erste Runde. Das ist jetzt die Marke.", record: before => `Neuer Bestwert. Vorher waren es ${before}.`, level: "Genau dein Bestwert.",
    short: (gap, best) => `${gap} unter deinem Bestwert von ${best}.`, title: "Alle Flaggen, die du gesehen hast", count: (right, total) => `${right} von ${total} richtig`,
    said: name => `Deine Antwort: ${name}`, right: "Richtig", wrong: "Falsch",
  },
};

/** A sprint is told by its count and by how it stands against the own best: there is nobody else to stand against. */
export function speedFlagsStory(state: SpeedFlagsState, { locale, best }: LocalStory): ResultStory {
  const t = TEXT[locale];
  const count = state.correct;
  const line = best === null ? t.first : count > best ? t.record(best) : count === best ? t.level : t.short(best - count, best);
  return {
    headline: t.headline(count),
    line,
    won: count > 0,
    review: state.total ? { title: t.title, count: t.count(count, state.total), body: <Review state={state} locale={locale} /> } : undefined,
    share: buildSpeedFlagsShare(count, locale),
  };
}

function Review({ state, locale }: { state: SpeedFlagsState; locale: Locale }) {
  const t = TEXT[locale];
  const name = useCountryName();
  return <ol className="rrows t-row sf-review">{state.answers.map((picked, index) => {
    const question = state.queue[index];
    const hit = picked === question.correctIdx, said = question.options[picked];
    return <li key={question.country.iso3} className="rrow">
      <Flag iso2={question.country.iso2} size="xs" alt="" />
      <span className="nm">{name(question.country.iso3, question.country.displayName)}
        {hit ? null : <small className="t-meta">{t.said(name(said.iso3, said.displayName))}</small>}</span>
      <span className={hit ? "ic-ok" : "ic-miss"}>{hit ? <CheckIcon size={18} /> : <CrossIcon size={18} />}<span className="sr-only">{hit ? t.right : t.wrong}</span></span>
    </li>;
  })}</ol>;
}
