/* The texts of the page "You", once per language. */
import type { Locale, Localized } from "@/i18n/locale";
import { ordinal } from "@/ui/result-format";
import { TRANSFER_MINUTES } from "@/lib/transfer-code";

interface YouWords {
  title: string;
  guest: string;
  named: string;
  unnamed: string;
  nameLater: string;
  changeLater: string;
  change: string;
  remove: string;
  removeAsk: string;
  removeYes: string;
  removing: string;
  cancel: string;
  failed: string;
  streak: (days: number) => string;
  noStreak: string;
  streakLine: (best: number, played: number) => string;
  keep: string;
  kept: string;
  week: string;
  calendar: string;
  calendarLine: string;
  legend: readonly [string, string];
  dayGames: (done: number, of: number) => string;
  games: string;
  gamesLine: string;
  colDays: string;
  colBest: string;
  colUsual: string;
  days: (count: number) => string;
  notYet: string;
  guesses: (value: string) => string;
  over: (value: string) => string;
  places: string;
  placesLine: string;
  placeOf: (place: number, of: number) => string;
  noPlaces: string;
  settings: string;
  sound: string;
  soundLine: string;
  on: string;
  off: string;
  language: string;
  languageLine: string;
  reminder: string;
  reminderWeb: string;
  move: string;
  moveLine: string;
  show: string;
  have: string;
  codeFor: string;
  codeHow: string;
  codeLeft: (time: string) => string;
  codeOver: string;
  newCode: string;
  making: string;
  enter: string;
  enterLabel: string;
  enterWarn: (results: number) => string;
  take: string;
  taking: string;
  close: string;
  forget: string;
  forgetLine: string;
  forgetAsk: string;
  forgetYes: string;
  forgetting: string;
  forgetFailed: string;
  emptyTitle: string;
  emptyLine: string;
  unread: string;
}

export const YOU_WORDS: Localized<YouWords> = {
  en: {
    title: "You", guest: "Guest",
    named: "This name and flag stand on the boards, and on every new result.",
    unnamed: "Without a name you are on the boards as Guest. Nobody sees more than that.",
    nameLater: "A name goes on with a result. Play today’s next game and add it there or here.",
    changeLater: "You can change both after your next game.",
    change: "Change name or flag", remove: "Remove my name", removeAsk: "Take your name off all your results? They stay and count as a guest’s.", removeYes: "Yes, remove it", removing: "Removing…",
    cancel: "Cancel", failed: "That did not work. Try again.",
    streak: days => days === 1 ? "day in a row" : "days in a row", noStreak: "No streak yet. One game starts it.",
    streakLine: (best, played) => `Longest ${best} · ${played} ${played === 1 ? "day" : "days"} played`,
    keep: "Play one game today to keep it.", kept: "Today counts already.", week: "This week",
    calendar: "Your days", calendarLine: "The darker a day, the more of its games you played. A day opens its games.", legend: ["None", "all nine"],
    dayGames: (done, of) => done ? `${done} of ${of} games played` : "nothing played",
    games: "Your games", gamesLine: "Best and usual result of each game.", colDays: "Days", colBest: "Best", colUsual: "Usual",
    days: count => count === 1 ? "1 day" : `${count} days`, notYet: "not played yet", guesses: value => `${value} guesses`, over: value => `${value} over`,
    places: "Your places", placesLine: "Your best place in each game.", placeOf: (place, of) => `${ordinal(place, "en")} of ${of}`, noPlaces: "Places appear once a board had three players or more.",
    settings: "Settings", sound: "Sound in the games", soundLine: "Short tones for right and wrong. Off unless you turn it on.", on: "On", off: "Off",
    language: "Language", languageLine: "English", reminder: "Daily reminder", reminderWeb: "One notification at 8:00 when the new games are up. Only in the iPhone app.",
    move: "Another device", moveLine: "Take your name, streak and results along with a one-time code. No account, no email.",
    show: "Show my code", have: "I have a code", codeFor: "Your code",
    codeHow: `Open Countrivo on the other device, go to You and choose “I have a code”. The code works once and for ${TRANSFER_MINUTES} minutes. Whoever types it becomes you on Countrivo, so show it to nobody else.`,
    codeLeft: time => `Valid for ${time}`, codeOver: "This code has run out.", newCode: "Show a new code", making: "One moment…",
    enter: "Enter the code of your other device", enterLabel: "Code, twelve letters and digits",
    enterWarn: results => results
      ? `This device then shows the name, streak and results of the other one. The ${results === 1 ? "one result" : `${results} results`} played here ${results === 1 ? "stays" : "stay"} on the boards as a guest’s and can no longer be reached from this device. To remove them, use “Delete my name and results” below first.`
      : "This device then shows the name, streak and results of the other one.",
    take: "Take over", taking: "Checking…", close: "Close",
    forget: "Delete my name and results", forgetLine: "Removes everything this device has stored on Countrivo: results, name, streak and feedback.",
    forgetAsk: "Delete every result, your name and your streak? This cannot be undone.", forgetYes: "Yes, delete everything", forgetting: "Deleting…", forgetFailed: "Could not delete. Try again.",
    emptyTitle: "Nothing here yet", emptyLine: "After your first game this page keeps your streak, your days and your best results. No account needed.",
    unread: "Your results cannot be read right now. They are safe; try again in a moment.",
  },
  de: {
    title: "Du", guest: "Gast",
    named: "Dieser Name und diese Flagge stehen auf den Bestenlisten, auch bei jedem neuen Ergebnis.",
    unnamed: "Ohne Namen stehst du als Gast auf den Bestenlisten. Mehr sieht niemand.",
    nameLater: "Ein Name kommt mit einem Ergebnis. Spiel das nächste Spiel von heute und trag ihn dort oder hier ein.",
    changeLater: "Ändern kannst du beides nach deinem nächsten Spiel.",
    change: "Namen oder Flagge ändern", remove: "Meinen Namen entfernen", removeAsk: "Deinen Namen von allen Ergebnissen nehmen? Sie bleiben und zählen als die eines Gasts.", removeYes: "Ja, entfernen", removing: "Wird entfernt…",
    cancel: "Abbrechen", failed: "Das hat nicht geklappt. Versuch es noch einmal.",
    streak: days => days === 1 ? "Tag in Folge" : "Tage in Folge", noStreak: "Noch keine Serie. Ein Spiel startet sie.",
    streakLine: (best, played) => `Längste ${best} · an ${played} ${played === 1 ? "Tag" : "Tagen"} gespielt`,
    keep: "Spiel heute ein Spiel, dann bleibt sie.", kept: "Heute zählt schon.", week: "Diese Woche",
    calendar: "Deine Tage", calendarLine: "Je dunkler ein Tag, desto mehr seiner Spiele hast du gespielt. Wähl einen Tag und du siehst seine Spiele.", legend: ["Keins", "alle neun"],
    dayGames: (done, of) => done ? `${done} von ${of} Spielen gespielt` : "nichts gespielt",
    games: "Deine Spiele", gamesLine: "Bestes und übliches Ergebnis in jedem Spiel.", colDays: "Tage", colBest: "Bestes", colUsual: "Üblich",
    days: count => count === 1 ? "1 Tag" : `${count} Tage`, notYet: "noch nicht gespielt", guesses: value => `${value} Versuche`, over: value => `${value} drüber`,
    places: "Deine Plätze", placesLine: "Dein bester Platz in jedem Spiel.", placeOf: (place, of) => `Platz ${place} von ${of}`, noPlaces: "Plätze erscheinen, sobald eine Liste drei oder mehr Leute hatte.",
    settings: "Einstellungen", sound: "Ton in den Spielen", soundLine: "Kurze Töne für richtig und falsch. Aus, bis du ihn einschaltest.", on: "An", off: "Aus",
    language: "Sprache", languageLine: "Deutsch", reminder: "Tägliche Erinnerung", reminderWeb: "Eine Mitteilung um 8 Uhr, wenn die neuen Spiele da sind. Nur in der iPhone-App.",
    move: "Anderes Gerät", moveLine: "Nimm Namen, Serie und Ergebnisse mit einem Einmal-Code mit. Ohne Konto, ohne E-Mail.",
    show: "Meinen Code zeigen", have: "Ich habe einen Code", codeFor: "Dein Code",
    codeHow: `Öffne Countrivo auf dem anderen Gerät, geh auf Du und wähl „Ich habe einen Code“. Der Code gilt einmal und ${TRANSFER_MINUTES} Minuten lang. Wer ihn eintippt, ist auf Countrivo du, also zeig ihn sonst niemandem.`,
    codeLeft: time => `Gilt noch ${time}`, codeOver: "Dieser Code ist abgelaufen.", newCode: "Neuen Code zeigen", making: "Einen Moment…",
    enter: "Gib den Code deines anderen Geräts ein", enterLabel: "Code, zwölf Buchstaben und Ziffern",
    enterWarn: results => results
      ? `Dieses Gerät zeigt danach Namen, Serie und Ergebnisse des anderen. ${results === 1 ? "Das eine Ergebnis, das hier gespielt wurde, bleibt" : `Die ${results} Ergebnisse, die hier gespielt wurden, bleiben`} als Gast auf den Bestenlisten und ${results === 1 ? "ist" : "sind"} von diesem Gerät aus nicht mehr erreichbar. Wenn du sie entfernen willst, nimm vorher unten „Meinen Namen und meine Ergebnisse löschen“.`
      : "Dieses Gerät zeigt danach Namen, Serie und Ergebnisse des anderen.",
    take: "Übernehmen", taking: "Wird geprüft…", close: "Schließen",
    forget: "Meinen Namen und meine Ergebnisse löschen", forgetLine: "Entfernt alles, was dieses Gerät bei Countrivo gespeichert hat: Ergebnisse, Namen, Serie und Feedback.",
    forgetAsk: "Alle Ergebnisse, deinen Namen und deine Serie löschen? Das lässt sich nicht rückgängig machen.", forgetYes: "Ja, alles löschen", forgetting: "Wird gelöscht…", forgetFailed: "Das Löschen hat nicht geklappt. Versuch es noch einmal.",
    emptyTitle: "Hier ist noch nichts", emptyLine: "Nach deinem ersten Spiel stehen hier deine Serie, deine Tage und deine besten Ergebnisse. Ganz ohne Konto.",
    unread: "Deine Ergebnisse sind gerade nicht lesbar. Sie sind sicher; versuch es gleich noch einmal.",
  },
};

export function youWords(locale: Locale): YouWords {
  return YOU_WORDS[locale];
}
