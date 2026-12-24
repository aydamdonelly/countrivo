/*
 * Everything Higher or Lower says, in English and German, made from the data of a view: the question above
 * the two cards, the verdict, what the higher value has over the lower one. Pure, so the board, the result,
 * the page without scripts and the share text say the same.
 */
import type { HigherCall, HigherQuickView } from "@/games/quick-views";
import { germanForms, possessive, startsSentence, type SeenCountry } from "@/games/quick-words";
import { isPluralCountry } from "@/i18n/german";
import type { Locale, Localized } from "@/i18n/locale";
import { callWords, gapText, lineValue, statMeta, statQuestion, type HoLStat } from "@/lib/game-logic/higher-or-lower/stats";

/** `Is Vietnam’s population higher or lower?`, `Ist die Einwohnerzahl in Vietnam höher oder niedriger?` */
export function question(stat: HoLStat, asked: SeenCountry, locale: Locale): string {
  const german = locale === "de" ? germanForms(asked) : { inside: "", of: "" };
  return statQuestion(stat, { possessive: locale === "en" ? possessive(asked) : "", inside: german.inside, of: german.of }, locale);
}

interface Words {
  right: string;
  wrong: string;
  /** `Vietnam is higher.` */
  is: (name: string, word: string, area: boolean) => string;
  or: string;
  next: string;
  result: string;
  auto: string;
  source: string;
  sourceLine: (source: string, year: number) => string;
  double: string;
  calls: (words: { higher: string; lower: string }) => string;
  open: string;
  said: (word: string) => string;
  against: string;
  keys: string;
}

const TEXT: Localized<Words> = {
  en: {
    right: "Right.", wrong: "Wrong.",
    is: (name, word) => `${name} is ${word}.`,
    or: "or", next: "Next", result: "See result", auto: "Auto next", source: "Source",
    sourceLine: (source, year) => `${source}, ${year}`,
    double: "Counts double",
    calls: words => `${words.lower} or ${words.higher.toLowerCase()}`,
    open: "Still hidden",
    said: word => `You said ${word}.`,
    against: "against",
    keys: "Arrow up and arrow down answer too.",
  },
  de: {
    right: "Richtig.", wrong: "Falsch.",
    is: (name, word, area) => area ? `${name} ist ${word}.` : `${name} liegt ${word}.`,
    or: "oder", next: "Weiter", result: "Zum Ergebnis", auto: "Automatisch weiter", source: "Quelle",
    sourceLine: (source, year) => `${source === "World Bank" ? "Weltbank" : source}, ${year}`,
    double: "Zählt doppelt",
    calls: words => `${words.lower} oder ${words.higher.toLowerCase()}`,
    open: "Noch verdeckt",
    said: word => `Du hast ${word} gesagt.`,
    against: "gegen",
    keys: "Pfeil hoch und Pfeil runter antworten auch.",
  },
};

export function higherWords(locale: Locale): Words {
  return TEXT[locale];
}

/** The truth of a pair in one short sentence: `Vietnam is higher.`, `Die Schweiz liegt höher.` */
export function truthLine(stat: HoLStat, asked: SeenCountry, answer: HigherCall, locale: Locale): string {
  const word = callWords(stat, locale)[answer].toLowerCase(), area = stat === "area-km2";
  const name = startsSentence(asked, locale);
  if (locale === "de" && isPluralCountry(asked.iso3)) return area ? `${name} sind ${word}.` : `${name} liegen ${word}.`;
  return TEXT[locale].is(name, word, area);
}

/** `Right. Vietnam is higher.` */
function verdictLine(view: Pick<HigherQuickView, "stat" | "right" | "left" | "correct">, locale: Locale): string {
  if (view.right.value === null) return "";
  const t = TEXT[locale];
  return `${view.correct ? t.right : t.wrong} ${truthLine(view.stat, view.right, view.right.value > view.left.value ? "higher" : "lower", locale)}`;
}

/** What a screen reader hears at a reveal: the verdict, both values, the distance. */
export function spokenVerdict(view: HigherQuickView, locale: Locale): string {
  const { stat, left, right } = view, value = right.value;
  if (value === null) return "";
  return `${verdictLine(view, locale)} ${right.name}: ${lineValue(stat, value, locale)}. ${left.name}: ${lineValue(stat, left.value, locale)}. ${capital(gapText(stat, left.value, value, locale))}.`;
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** `People, 2023`, `Einwohner, 2023`. */
export function unitLine(stat: HoLStat, year: number, locale: Locale): string {
  return `${statMeta(stat, locale).unit}, ${year}`;
}
