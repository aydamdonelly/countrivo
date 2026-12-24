import type { LocalStory } from "@/features/play/game-host";
import type { ResultStory } from "@/features/play/shell/types";
import { gotAway } from "@/games/quick-words";
import { capitalName } from "@/i18n/capitals";
import { useCountryName } from "@/i18n/context";
import type { Locale, Localized } from "@/i18n/locale";
import { hits } from "@/lib/game-logic/capital-quiz/engine";
import { buildCapitalQuizShare } from "@/lib/share/capital-quiz";
import { Flag } from "@/ui/flag";
import { CheckIcon } from "@/ui/icons/check";
import { CrossIcon } from "@/ui/icons/cross";
import { Link } from "@/ui/link";
import { numberWord, sentenceNumber } from "@/ui/result-format";
import type { CapitalState } from "./module";
import { regionWords, scopeTitle } from "./words";

interface Words {
  all: (total: number) => string;
  none: (total: number) => string;
  count: (score: number, total: number) => string;
  first: string;
  record: (before: number) => string;
  level: string;
  short: (gap: number, best: number, total: number) => string;
  of: (total: number) => string;
  title: (scope: string) => string;
  picked: (city: string) => string;
  right: string;
  wrong: string;
}

const TEXT: Localized<Words> = {
  en: {
    all: total => `All ${numberWord(total, "en") ?? total} capitals`, none: total => `None of ${numberWord(total, "en") ?? total} this time`,
    count: (score, total) => `${score === 1 ? "One" : sentenceNumber(score, "en")} of ${numberWord(total, "en") ?? total} capitals`,
    first: "Your first run here. That is the mark to beat.", record: before => `A new best. It was ${before} before.`, level: "Level with your best.",
    short: (gap, best, total) => `${gap} short of your best of ${best} of ${total}.`, of: total => `of ${total}`,
    title: scope => `${scope}, your answers`, picked: city => `You picked ${city}`, right: "Right", wrong: "Wrong",
  },
  de: {
    all: total => `Alle ${numberWord(total, "de") ?? total} Hauptstädte`, none: total => `Diesmal keine von ${numberWord(total, "de") ?? total}`,
    count: (score, total) => `${score === 1 ? "Eine" : sentenceNumber(score, "de")} von ${numberWord(total, "de") ?? total} Hauptstädten`,
    first: "Deine erste Runde hier. Das ist jetzt die Marke.", record: before => `Neuer Bestwert. Vorher waren es ${before}.`, level: "Genau dein Bestwert.",
    short: (gap, best, total) => `${gap} unter deinem Bestwert von ${best} von ${total}.`, of: total => `von ${total}`,
    title: scope => `${scope}, deine Antworten`, picked: city => `Deine Antwort: ${city}`, right: "Richtig", wrong: "Falsch",
  },
};

/** How many missed countries a headline can still name. */
const NAMED = 2;

/**
 * Ten capitals are told by what got away: one or two missed countries are the headline, a clean board says
 * so, and anything else is the count. The line under it measures the run against this device's own best.
 */
export function capitalQuizStory(state: CapitalState, { locale, best, name }: LocalStory): ResultStory {
  const t = TEXT[locale];
  const { g } = state;
  const total = g.questions.length, score = g.score;
  const missed = g.questions.filter((question, index) => g.answers[index] !== question.correctIndex);
  const headline = score === total ? t.all(total) : score === 0 ? t.none(total) : missed.length <= NAMED ? gotAway(missed.map(question => ({ iso3: question.iso3, name: name(question.iso3, question.country) })), locale) : t.count(score, total);
  const line = best === null ? t.first : score > best ? t.record(best) : score === best ? t.level : t.short(best - score, best, total);
  const scope = scopeTitle(g.region, locale);
  return {
    headline,
    mark: missed.length === 1 ? <Flag iso2={missed[0].iso2} size="s" alt="" eager /> : undefined,
    line,
    figure: { value: String(score), of: t.of(total) },
    won: score > 0, full: score === total,
    review: { title: t.title(scope), count: `${score} ${t.of(total)}`, body: <Review state={state} locale={locale} /> },
    share: buildCapitalQuizShare({ score, total, hits: hits(g), scope: g.region === "world" ? null : regionWords(g.region, locale).name }, locale),
  };
}

/** The ten countries in board order: the capital, a mark for the pick and the city that was picked when it was wrong. */
function Review({ state, locale }: { state: CapitalState; locale: Locale }) {
  const t = TEXT[locale];
  const name = useCountryName();
  const { g } = state;
  return <ol className="rrows t-row cq-review">{g.questions.map((question, index) => {
    const answer = g.answers[index], hit = answer === question.correctIndex;
    return <li key={question.iso3}>
      <Link href={`/countries/${question.slug}`} className="rrow">
        <Flag iso2={question.iso2} size="xs" alt="" />
        <span className="nm">{name(question.iso3, question.country)}
          <span>{capitalName(locale, question.options[question.correctIndex])}</span>
          {!hit && answer !== null ? <small className="t-meta">{t.picked(capitalName(locale, question.options[answer]))}</small> : null}</span>
        <span className={hit ? "ic-ok" : "ic-miss"}>{hit ? <CheckIcon size={18} /> : <CrossIcon size={18} />}<span className="sr-only">{hit ? t.right : t.wrong}</span></span>
      </Link>
    </li>;
  })}</ol>;
}
