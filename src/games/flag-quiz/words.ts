/* Everything Flag Quiz says, in English and German. Pure: the board, the result and the page without scripts share it. */
import type { Locale, Localized } from "@/i18n/locale";

interface FlagWords {
  seconds: string;
  rule: string;
  facts: (penalty: number, target: number, daily: boolean) => string[];
  factsLabel: string;
  start: string;
  starting: string;
  result: string;
  flags: (count: number) => string;
  unit: (count: number) => string;
  left: (seconds: number) => string;
  which: string;
  flagAlt: string;
  right: (name: string) => string;
  penalty: (seconds: number) => string;
  timeUp: string;
  next: string;
  seeResult: string;
  double: string;
  correct: string;
  answerIs: (name: string) => string;
  picked: (guess: string, name: string) => string;
  source: string;
  round: (index: number, total: number) => string;
  of: (max: number) => string;
  checking: string;
  opening: string;
  closed: string;
  again: string;
}

const TEXT: Localized<FlagWords> = {
  en: {
    seconds: "seconds", rule: "Name as many flags as you can.",
    facts: (penalty, target, daily) => [`A wrong answer costs ${penalty} seconds.`, daily ? "Everyone gets the same flags today, once." : "New flags every run.", `Target: ${target} flags.`],
    factsLabel: "Rules", start: "Start", starting: "Starting the clock…", result: "Opening your result…",
    flags: count => `${count} ${count === 1 ? "flag" : "flags"}`, unit: count => count === 1 ? "flag" : "flags",
    left: seconds => `${seconds} seconds left`, which: "Which country has this flag?", flagAlt: "Flag to identify",
    right: name => `Right: ${name}`, penalty: seconds => `−${seconds} s`, timeUp: "Time’s up",
    next: "Next", seeResult: "See result", double: "Counts double", correct: "Correct.", answerIs: name => `The answer is ${name}.`,
    picked: (guess, name) => `You picked ${guess}. It is ${name}.`, source: "Source",
    round: (index, total) => `Flag ${index} of ${total}`, of: max => `of ${max}`, checking: "Checking your answer…", opening: "Opening the next flag…",
    closed: "This game could not be opened.", again: "Try again",
  },
  de: {
    seconds: "Sekunden", rule: "Benenne so viele Flaggen, wie du schaffst.",
    facts: (penalty, target, daily) => [`Ein Fehler kostet ${penalty} Sekunden.`, daily ? "Alle bekommen heute dieselben Flaggen, einmal." : "Jede Runde neue Flaggen.", `Ziel: ${target} Flaggen.`],
    factsLabel: "Regeln", start: "Start", starting: "Die Uhr startet…", result: "Dein Ergebnis kommt…",
    flags: count => `${count} ${count === 1 ? "Flagge" : "Flaggen"}`, unit: count => count === 1 ? "Flagge" : "Flaggen",
    left: seconds => `Noch ${seconds} Sekunden`, which: "Zu welchem Land gehört diese Flagge?", flagAlt: "Gesuchte Flagge",
    right: name => `Richtig: ${name}`, penalty: seconds => `−${seconds} s`, timeUp: "Zeit um",
    next: "Weiter", seeResult: "Zum Ergebnis", double: "Zählt doppelt", correct: "Richtig.", answerIs: name => `Die Antwort ist ${name}.`,
    picked: (guess, name) => `Deine Antwort: ${guess}. Richtig: ${name}.`, source: "Quelle",
    round: (index, total) => `Flagge ${index} von ${total}`, of: max => `von ${max}`, checking: "Deine Antwort wird geprüft…", opening: "Die nächste Flagge kommt…",
    closed: "Dieses Spiel ließ sich nicht öffnen.", again: "Noch einmal versuchen",
  },
};

export function flagWords(locale: Locale): FlagWords {
  return TEXT[locale];
}

/** A name that needs the smaller step in an answer button: long as a whole, or with one word no phone holds on a line. */
export function longName(name: string): boolean {
  return name.length > 24 || name.split(/[\s-]+/).some(word => word.length > 15);
}
