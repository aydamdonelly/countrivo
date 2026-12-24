/* Every sentence of the weekly round, in both languages. Shared by its server and its client components. */
import { DATE_TAG, type Locale, type Localized } from "@/i18n/locale";
import { dateOffset } from "@/lib/daily-activity";
import { onTheSpot, shownKm } from "@/lib/weekly/distance";
import type { GuessRefusal } from "@/lib/weekly/types";
import { boardDate, groupedCount, ordinal } from "@/ui/result-format";
import { WEEK_NOTE_TEXT } from "./note-words";

interface WeekWords {
  title: string;
  guessTitle: string;
  lastTitle: string;
  earlierTitle: string;
  lead: string;
  clue: (n: number) => string;
  clueOf: (n: number) => string;
  waiting: string;
  play: (title: string) => string;
  missed: string;
  ahead: (weekday: string) => string;
  friday: string;
  hunchTitle: string;
  hunch: string;
  held: (n: number) => string;
  once: string;
  closedClue: string;
  guess: string;
  noPin: string;
  measuring: string;
  final: string;
  kept: string;
  guesses: (n: string, one: boolean) => string;
  refusal: Record<GuessRefusal, string>;
  unread: string;
  off: (km: string) => string;
  spot: string;
  rank: (place: string, of: string, last: boolean) => string;
  first: string;
  /** Under the distance of somebody who has played no daily this week. */
  joins: string;
  already: string;
  untilMonday: string;
  nearest: string;
  nearestOne: (n: string, km: string) => string;
  nobody: string;
  guest: string;
  you: string;
  source: string;
  share: string;
  shareText: (km: number, spotKm: number) => string;
  before: (date: string) => string;
  stepsTitle: string;
  /** The three parts of a round: when, what, how. */
  steps: readonly (readonly [when: string, what: string, how: string])[];
  today: string;
  /** The link to the week's standings on the leaderboard. */
  standings: string;
  /** What comes next for somebody who has played all nine of today: before the first round, between two clues, before the map, after the guess, in a week without a place. On a guess day before the guess nothing is said: the guess is what comes next. */
  doneFirst: (date: string) => string;
  doneNextClue: string;
  doneMap: string;
  doneNewPlace: string;
  donePause: string;
  pause: string;
  weekOf: (range: string) => string;
  open: string;
  cardBefore: (date: string) => string;
  cardClues: (held: number) => string;
  cardWaiting: string;
  cardGuess: string;
  cardGuessLine: string;
  cardDone: (km: string) => string;
  cardPause: string;
  cardLink: string;
  cardHow: string;
  cardGuessLink: string;
  cardStory: string;
}

export const WEEK_TEXT: Localized<WeekWords> = {
  en: {
    title: WEEK_NOTE_TEXT.en.title, guessTitle: "Where is this place?", lastTitle: "Last week’s place", earlierTitle: "Earlier places",
    lead: "Somewhere on Earth. One clue a day until Thursday, each opened by a daily game. On Friday you guess where it is.",
    clue: n => `Clue ${n}`, clueOf: n => `Clue ${n} of 4`,
    waiting: "Opens with your next daily today.", play: title => `Play ${title}`,
    missed: "No game that day. This clue stays closed.", ahead: weekday => `Opens on ${weekday} with a daily game.`,
    friday: "On Friday the map opens. You get one guess and see right away how far off you were.",
    hunchTitle: "Your hunch", hunch: "Put a pin where you think it is. Only you see it, and it waits for you on Friday.",
    held: n => n >= 4 ? "You hold all four clues." : n > 0 ? `You hold ${n} of 4 clues.` : "You hold no clue this week. Guess anyway.",
    once: "One guess, open until Sunday night.", closedClue: "Closed. No game that day.",
    guess: "This is my guess", noPin: "Tap the map to place your pin", measuring: "Measuring…", final: "It cannot be changed afterwards.",
    kept: "Your pin from earlier this week is where you left it.",
    guesses: (n, one) => one ? "1 guess so far" : `${n} guesses so far`,
    refusal: {
      early: "The map opens on Friday.", closed: "This round is over. A new place has begun.",
      invalid: "That pin is off the map. Place it again.", busy: "Many guesses came from this network today. Try again tomorrow or on another connection.", unavailable: "Your guess could not be saved. Nothing was counted. Try again.",
    },
    unread: "Your clues could not be read just now. Reload in a moment.",
    off: km => `${km} km off`, spot: "On the spot",
    rank: (place, of, last) => `${place} of ${of} ${last ? "last week" : "this week"}`, first: "The first guess of this week",
    joins: "Finish any daily game this week and your guess joins the board.",
    already: "You had already guessed. Your first guess counts.",
    untilMonday: "Keep it to yourself until Monday. Then the place is open for everybody.",
    nearest: "Nearest guesses", nearestOne: (n, km) => `${n} guesses. The nearest was ${km} km off.`, nobody: "Nobody guessed this one.",
    guest: "Guest", you: "You", source: "Source", share: "Share your distance",
    shareText: (km, spotKm) => `${onTheSpot(km, spotKm) ? "I found this week’s place on Countrivo." : `I was ${groupedCount(shownKm(km), "en")} km off this week’s place on Countrivo.`} Where would you put your pin?`,
    before: date => `The first round starts on ${date}.`,
    stepsTitle: "How a week runs",
    steps: [
      ["Monday to Thursday", "One clue a day", "Play any daily game and the clue of the day opens."],
      ["Friday to Sunday", "One guess", "Put your pin on the world map. You see at once how far off you were."],
      ["The Monday after", "The place", "Where it was, its story, and who came nearest."],
    ],
    today: "Play today’s games", standings: "Points this week",
    doneFirst: date => `Today’s nine are played. The first clue opens on ${date}.`,
    doneNextClue: "Today’s nine are played. The next clue opens tomorrow with a daily game.",
    doneMap: "Today’s nine are played. Tomorrow the map opens for your guess.",
    doneNewPlace: "Today’s nine are played. A new place begins on Monday.",
    donePause: "Today’s nine are played.",
    pause: "No place this week. The next one is being written.",
    weekOf: range => `Week of ${range}`, open: "Read the story",
    cardBefore: date => `Begins on ${date}. One clue a day, one guess on Friday.`,
    cardClues: held => held === 1 ? "You hold 1 of 4 clues. Friday you guess." : `You hold ${held} of 4 clues. Friday you guess.`,
    cardWaiting: "Today’s clue opens with a daily game.",
    cardGuess: "Where is it?", cardGuessLine: "One guess on the map, until Sunday.", cardDone: km => `Your guess was ${km} km off.`,
    cardPause: "No place this week. Last week’s is open.", cardLink: "See the clues", cardHow: "How it works", cardGuessLink: WEEK_NOTE_TEXT.en.guess, cardStory: "Read the story",
  },
  de: {
    title: WEEK_NOTE_TEXT.de.title, guessTitle: "Wo liegt dieser Ort?", lastTitle: "Der Ort der letzten Woche", earlierTitle: "Frühere Orte",
    lead: "Ein Ort irgendwo auf der Erde. Bis Donnerstag gibt es jeden Tag einen Hinweis, sobald du ein Tagesspiel gespielt hast. Am Freitag rätst du, wo er liegt.",
    clue: n => `Hinweis ${n}`, clueOf: n => `Hinweis ${n} von 4`,
    waiting: "Kommt mit deinem nächsten Tagesspiel heute.", play: title => `${title} spielen`,
    missed: "Kein Spiel an dem Tag. Dieser Hinweis bleibt zu.", ahead: weekday => `Kommt am ${weekday} mit einem Tagesspiel.`,
    friday: "Am Freitag geht die Karte auf. Du hast einen Tipp und siehst sofort, wie weit du daneben lagst.",
    hunchTitle: "Deine Vermutung", hunch: "Setz einen Pin, wo du den Ort vermutest. Nur du siehst ihn, und am Freitag wartet er auf dich.",
    held: n => n >= 4 ? "Du hast alle vier Hinweise." : n > 0 ? `Du hast ${n} von 4 Hinweisen.` : "Du hast diese Woche keinen Hinweis. Rate trotzdem.",
    once: "Ein Tipp, offen bis Sonntagnacht.", closedClue: "Zu. Kein Spiel an dem Tag.",
    guess: "Das ist mein Tipp", noPin: "Setz deinen Pin auf die Karte", measuring: "Wird gemessen…", final: "Danach lässt er sich nicht mehr ändern.",
    kept: "Dein Pin von dieser Woche steckt, wo du ihn gelassen hast.",
    guesses: (n, one) => one ? "1 Tipp bisher" : `${n} Tipps bisher`,
    refusal: {
      early: "Die Karte geht am Freitag auf.", closed: "Diese Runde ist vorbei. Ein neuer Ort hat begonnen.",
      invalid: "Der Pin liegt neben der Karte. Setz ihn noch einmal.", busy: "Aus diesem Netz kamen heute schon viele Tipps. Versuch es morgen oder über eine andere Verbindung.", unavailable: "Dein Tipp konnte nicht gespeichert werden. Es wurde nichts gezählt. Versuch es noch einmal.",
    },
    unread: "Deine Hinweise ließen sich gerade nicht lesen. Lade die Seite gleich noch einmal.",
    off: km => `${km} km daneben`, spot: "Volltreffer",
    rank: (place, of, last) => `${place} von ${of} ${last ? "letzte Woche" : "diese Woche"}`, first: "Der erste Tipp dieser Woche",
    joins: "Beende diese Woche ein Tagesspiel, dann steht dein Tipp mit auf der Liste.",
    already: "Du hattest schon getippt. Dein erster Tipp zählt.",
    untilMonday: "Behalt ihn bis Montag für dich. Dann ist der Ort für alle offen.",
    nearest: "Die nächsten Tipps", nearestOne: (n, km) => `${n} Tipps. Der nächste lag ${km} km daneben.`, nobody: "Hier hat niemand getippt.",
    guest: "Gast", you: "Du", source: "Quelle", share: "Deine Entfernung teilen",
    shareText: (km, spotKm) => `${onTheSpot(km, spotKm) ? "Ich habe den Ort der Woche bei Countrivo gefunden." : `Ich lag ${groupedCount(shownKm(km), "de")} km neben dem Ort der Woche bei Countrivo.`} Wo würdest du den Pin setzen?`,
    before: date => `Am ${date} geht es los.`,
    stepsTitle: "So läuft eine Woche",
    steps: [
      ["Montag bis Donnerstag", "Jeden Tag ein Hinweis", "Spiel irgendein Tagesspiel, und du bekommst den Hinweis des Tages."],
      ["Freitag bis Sonntag", "Ein Tipp", "Setz deinen Pin auf die Weltkarte. Du siehst sofort, wie weit du daneben lagst."],
      ["Am Montag darauf", "Der Ort", "Wo er liegt, seine Geschichte und wer am nächsten dran war."],
    ],
    today: "Die Spiele von heute", standings: "Punkte diese Woche",
    doneFirst: date => `Die neun von heute sind gespielt. Der erste Hinweis kommt am ${date}.`,
    doneNextClue: "Die neun von heute sind gespielt. Der nächste Hinweis kommt morgen mit einem Tagesspiel.",
    doneMap: "Die neun von heute sind gespielt. Morgen öffnet die Karte für deinen Tipp.",
    doneNewPlace: "Die neun von heute sind gespielt. Am Montag beginnt ein neuer Ort.",
    donePause: "Die neun von heute sind gespielt.",
    pause: "Diese Woche gibt es keinen Ort. Der nächste wird gerade geschrieben.",
    weekOf: range => `Woche vom ${range}`, open: "Geschichte lesen",
    cardBefore: date => `Beginnt am ${date}. Jeden Tag ein Hinweis, am Freitag ein Tipp.`,
    cardClues: held => `Du hast ${held} von 4 Hinweisen. Am Freitag rätst du.`,
    cardWaiting: "Den Hinweis von heute bekommst du mit einem Tagesspiel.",
    cardGuess: "Wo liegt er?", cardGuessLine: "Ein Tipp auf der Karte, bis Sonntag.", cardDone: km => `Dein Tipp lag ${km} km daneben.`,
    cardPause: "Diese Woche gibt es keinen Ort. Der der letzten Woche ist offen.", cardLink: "Zu den Hinweisen", cardHow: "So geht es", cardGuessLink: WEEK_NOTE_TEXT.de.guess, cardStory: "Geschichte lesen",
  },
};

/** A date inside a sentence, held together: a line breaks before or after it, never in it. */
export function wholeDate(dateKey: string, locale: Locale): string {
  return boardDate(dateKey, locale).replace(/ /g, "\u00a0");
}

export function weekday(dateKey: string, locale: Locale): string {
  return new Intl.DateTimeFormat(DATE_TAG[locale], { weekday: "long", timeZone: "UTC" }).format(new Date(`${dateKey}T12:00:00Z`));
}

/** `28 December to 3 January`, `28. Dezember bis 3. Januar`. */
export function weekRange(weekKey: string, locale: Locale): string {
  const day = (key: string) => new Intl.DateTimeFormat(DATE_TAG[locale], { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${key}T12:00:00Z`));
  return `${day(weekKey)} ${locale === "de" ? "bis" : "to"} ${day(dateOffset(weekKey, 6))}`;
}

/** `9th of 24 this week`, or what stands in its place for a lone guess. */
export function rankLine(t: WeekWords, locale: Locale, rank: number, count: number, last: boolean): string {
  return count <= 1 ? (last ? t.rank(ordinal(1, locale), "1", true) : t.first) : t.rank(ordinal(rank, locale), groupedCount(count, locale), last);
}
