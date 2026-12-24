/*
 * The few lines of the weekly round that stand on a result and at the end of a day. They are a file of their own because
 * every game carries them; the sentences of the round's own page (words.ts) travel only with that page.
 */
import type { Locale, Localized } from "@/i18n/locale";
import { shownKm } from "@/lib/weekly/distance";
import { groupedCount } from "@/ui/result-format";

interface WeekNoteWords {
  title: string;
  /** The link to the map. */
  guess: string;
  noteClue: (n: number) => string;
  noteGuess: string;
  noteGuessLine: (held: number) => string;
  noteDone: (km: string) => string;
}

export const WEEK_NOTE_TEXT: Localized<WeekNoteWords> = {
  en: {
    title: "This week’s place", guess: "Make your guess",
    noteClue: n => `Clue ${n} of 4 for this week’s place`, noteGuess: "Guess this week’s place",
    noteGuessLine: held => held >= 4 ? "You hold all four clues. One guess, until Sunday." : held > 0 ? `You hold ${held} of 4 clues. One guess, until Sunday.` : "One guess on the map, until Sunday.",
    noteDone: km => `Your guess this week was ${km} km off`,
  },
  de: {
    title: "Der Ort der Woche", guess: "Jetzt tippen",
    noteClue: n => `Hinweis ${n} von 4 zum Ort der Woche`, noteGuess: "Rate den Ort der Woche",
    noteGuessLine: held => held >= 4 ? "Du hast alle vier Hinweise. Ein Tipp, bis Sonntag." : held > 0 ? `Du hast ${held} von 4 Hinweisen. Ein Tipp, bis Sonntag.` : "Ein Tipp auf der Karte, bis Sonntag.",
    noteDone: km => `Dein Tipp diese Woche lag ${km} km daneben`,
  },
};

/** `312` as it is printed: whole km, grouped. */
export function km(value: number, locale: Locale): string {
  return groupedCount(shownKm(value), locale);
}
