import type { ResultStory } from "@/features/play/shell/types";
import type { HigherQuickView, HigherRow } from "@/games/quick-views";
import { inSentence } from "@/games/quick-words";
import type { HostProps } from "@/games/types";
import type { Locale, Localized } from "@/i18n/locale";
import { apartText, gapSize, statMeta } from "@/lib/game-logic/higher-or-lower/stats";
import { buildHigherOrLowerShareText } from "@/lib/share/higher-or-lower";
import { Flag } from "@/ui/flag";
import { sentenceNumber } from "@/ui/result-format";
import { Review } from "./review";

interface Words {
  all: string;
  right: (right: number, total: number) => string;
  row: (count: number) => string;
  first: string;
  closest: (left: string, right: string, apart: string) => string;
  ended: (left: string, right: string, apart: string) => string;
  none: string;
  of: string;
  title: (total: number) => string;
  practiceTitle: string;
}

const TEXT: Localized<Words> = {
  en: {
    all: "All ten right", right: (right, total) => `${right} of ${total} right`, row: count => `${count} in a row`, first: "Out on the first call",
    closest: (left, right, apart) => `Closest call you got: ${left} and ${right}, ${apart}.`,
    ended: (left, right, apart) => `It ended on ${left} and ${right}, ${apart}.`,
    none: "No call landed this time.", of: "of 13 points",
    title: total => `Your ${sentenceNumber(total, "en").toLowerCase()} calls`, practiceTitle: "Your calls",
  },
  de: {
    all: "Alle zehn richtig", right: (right, total) => `${right} von ${total} richtig`, row: count => `${count} in Folge`, first: "Gleich die erste daneben",
    closest: (left, right, apart) => `Dein knappster Treffer: ${left} und ${right}, ${apart}.`,
    ended: (left, right, apart) => `Schluss war bei ${left} und ${right}, ${apart}.`,
    none: "Diesmal saß keine Antwort.", of: "von 13 Punkten",
    title: total => `Deine ${sentenceNumber(total, "de").toLowerCase()} Antworten`, practiceTitle: "Deine Antworten",
  },
};

/** The longest run of right calls. */
function longestRun(calls: readonly HigherRow[]): number {
  let best = 0, run = 0;
  for (const call of calls) { run = call.ok ? run + 1 : 0; best = Math.max(best, run); }
  return best;
}

/**
 * The headline counts calls ("3 of 10 right"), the figure beside it counts points, where the last three calls are
 * worth two: it says "of 13 points", so that two totals side by side are not two counts of the same thing.
 *
 * The run is the story: all ten, nine of ten, or the longest row of right calls; under it the tightest call the
 * player got right, the one worth telling somebody. Practice is a streak and says how long it held.
 */
export function higherStory(view: HigherQuickView, host: HostProps, locale: Locale): ResultStory {
  const t = TEXT[locale], { stat, calls } = view;
  const practice = view.mode === "practice";
  const right = calls.filter(call => call.ok).length, run = longestRun(calls);
  const tight = calls.filter(call => call.ok).reduce<HigherRow | undefined>((best, call) => !best || gapSize(stat, call.left.value, call.right.value) < gapSize(stat, best.left.value, best.right.value) ? call : best, undefined);
  const lost = calls.find(call => !call.ok);
  const told = tight ?? (practice ? lost : undefined);
  const pair = (row: HigherRow, words: Words["closest"]) => words(inSentence(row.left, locale), inSentence(row.right, locale), apartText(stat, row.left.value, row.right.value, locale));
  const headline = practice ? view.streak > 0 ? t.row(view.streak) : t.first
    : right === calls.length && calls.length >= 10 ? t.all : right >= 9 || run < 4 ? t.right(right, calls.length) : t.row(run);
  return {
    headline,
    mark: told ? <Flag iso2={told.right.iso2} size="s" alt="" eager /> : undefined,
    line: tight ? pair(tight, t.closest) : practice && lost ? pair(lost, t.ended) : t.none,
    figure: practice ? undefined : { value: String(view.points), of: t.of },
    won: practice ? view.streak >= 3 : right >= 5, full: !practice && right === calls.length && calls.length >= 10,
    review: { title: practice ? t.practiceTitle : t.title(calls.length), count: practice ? undefined : t.right(right, calls.length), body: <Review view={view} locale={locale} /> },
    share: buildHigherOrLowerShareText({ practice, dateKey: host.dateKey, noun: locale === "de" ? statMeta(stat, "de").label : statMeta(stat).noun, points: view.points, max: 13, streak: view.streak, hits: calls.map(call => call.ok) }, locale),
  };
}
