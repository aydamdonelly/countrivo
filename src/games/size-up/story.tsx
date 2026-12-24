import type { ResultStory } from "@/features/play/shell/types";
import { estimateMark } from "@/games/estimate-views";
import type { HostProps } from "@/games/types";
import type { Locale, Localized } from "@/i18n/locale";
import { areaForStep } from "@/lib/game-logic/size-up/rules";
import { bestRow, type SizeUpView } from "@/lib/game-logic/size-up/view";
import { SIZE_WORDS, gapHeadline, gapOf } from "@/lib/game-logic/size-up/words";
import { buildSizeUpShare } from "@/lib/share/size-up";
import { Flag } from "@/ui/flag";
import { sentenceNumber } from "@/ui/result-format";
import { Review } from "./result";
import { Stage, StageKey } from "./stage";

interface Words {
  line: (hits: number) => string;
  /** Every point there was: that is the news, not one of five equal sizes. */
  full: string;
  fullLine: string;
  /** Not one of the five brought a point: the headline names one of them, and nothing calls it the closest. */
  none: string;
  title: string;
  /** What the picture of the best pair shows, for a screen reader. */
  picture: (target: string, reference: string) => string;
}

const TEXT: Localized<Words> = {
  en: {
    line: hits => hits >= 2 ? `Your closest size. ${sentenceNumber(hits, "en")} of five were close.` : "Your closest size of the five.",
    full: "All five spot on", fullLine: "Five sizes, not a point lost.",
    none: "No size was close enough to score.",
    title: "Your five sizes",
    picture: (target, reference) => `Your size of ${target} and its true size, next to ${reference}`,
  },
  de: {
    line: hits => hits >= 2 ? `Dein bester Tipp. ${sentenceNumber(hits, "de")} von fünf lagen dicht dran.` : "Dein bester Tipp von fünf.",
    full: "Alle fünf auf den Punkt", fullLine: "Fünf Größen, kein Punkt verloren.",
    none: "Für Punkte war keine Größe nah genug.",
    title: "Deine fünf Größen",
    picture: (target, reference) => `Dein Tipp für ${target} und die wahre Größe, neben ${reference}`,
  },
};

/** The best of the five sizes is the headline: what a player remembers is the one that sat, not the sum. Beside it, that pair as it stood after the lock. */
export function sizeUpStory(view: SizeUpView, host: HostProps, locale: Locale): ResultStory {
  const t = TEXT[locale], words = SIZE_WORDS[locale];
  const best = view.history[bestRow(view.history)];
  const guessArea = best ? areaForStep(best.reference.area, best.guess) : 0;
  const drawn = best && view.picture?.row === view.history.indexOf(best) ? view.picture : undefined, full = view.total === 600;
  return {
    headline: full ? t.full : best ? gapHeadline(best.target.name, gapOf(guessArea, best.target.area), locale) : t.title,
    mark: best && !full ? <Flag iso2={best.target.iso2} size="s" alt="" eager /> : undefined,
    line: full ? t.fullLine : best?.points === 0 ? t.none : t.line(view.history.filter(row => estimateMark(row.points) === "good").length),
    figure: { value: String(view.total), of: words.of(600) }, full,
    picture: best && drawn ? <figure className="su-picture">
      <Stage reference={{ area: best.reference.area, outline: drawn.reference }} target={{ outline: drawn.target }} step={best.guess} truthArea={best.target.area} settled points={best.points} label={t.picture(best.target.name, best.reference.beside)} />
      <figcaption><StageKey guessArea={guessArea} truthArea={best.target.area} points={best.points} locale={locale} /></figcaption>
    </figure> : undefined,
    review: { title: t.title, count: `${view.total} ${words.of(600)}`, body: <Review view={view} locale={locale} /> },
    share: buildSizeUpShare({ total: view.total, max: 600, practice: host.mode === "practice", points: view.history.map(row => row.points) }, host.dateKey, locale),
  };
}
