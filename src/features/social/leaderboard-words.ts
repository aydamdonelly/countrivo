/* The texts of the leaderboard pages, written once per language. Server components pick by `locale`. */
import type { Locale, Localized } from "@/i18n/locale";

export interface BoardWords {
  title: string;
  allNine: string;
  allNineLong: string;
  all: string;
  pick: string;
  today: string;
  yesterday: string;
  pickDay: string;
  before: string;
  after: string;
  toToday: string;
  playersToday: (count: number) => string;
  playersThatDay: (count: number) => string;
  youAre: (place: string, points: string | null) => string;
  /** The own result stands on the board and brought nothing. */
  noPlace: string;
  seat: string;
  seatLine: string;
  you: string;
  review: string;
  note: string;
  change: string;
  ofNine: (done: number) => string;
  points: string;
  more: (count: number) => string;
  missed: (count: number, more: boolean) => string;
  top: (shown: number, of: number) => string;
  emptyToday: string;
  emptyGame: string;
  emptyPast: string;
  noBoard: (game: string) => string;
  unread: string;
  retry: string;
  closed: string;
  target: string;
  /** The accessible name of a board's list of rows. */
  list: string;
  /** Blind Pick is the one game where less is better. */
  fewerWins: string;
  howLine: string;
  how: string;
  howText: string;
  week: string;
  weekLine: string;
  weekPlayers: (count: number) => string;
  weekEmpty: string;
  weekYou: (place: string, of: number) => string;
  weekDays: (count: number) => string;
  next: (position: number, total: number) => string;
  first: string;
  play: string;
  playGame: (game: string) => string;
  lead: string;
  done: string;
  doneLine: (place: string, of: number) => string;
  replay: string;
  yourResult: string;
  placeOf: (place: string, of: number) => string;
  players: (count: number) => string;
  hidden: string;
}

const BOARD_WORDS: Localized<BoardWords> = {
  en: {
    title: "Leaderboard", allNine: "All nine", allNineLong: "All nine games", all: "All", pick: "Pick a board", today: "Today", yesterday: "Yesterday", pickDay: "Pick a day",
    before: "The day before", after: "The day after", toToday: "Back to today",
    playersToday: count => count === 1 ? "1 player today so far" : `${count} players today so far`,
    playersThatDay: count => count === 1 ? "1 player" : `${count} players`,
    youAre: (place, points) => points ? `You are ${place} with ${points} points.` : `You are ${place}.`, noPlace: "Your result has no place on this board.",
    seat: "Your seat is free.", seatLine: "Play one game and you are on the board. A name is optional.",
    you: "You", review: "name under review", note: "No account. Only your name and flag are shown.", change: "Change my name",
    ofNine: done => `${done} of 9 games`, points: "points", more: count => `${count} more`,
    missed: (count, more) => `${count}${more ? " more" : ""} did not find it`,
    top: (shown, of) => `The first ${shown} of ${of}. Equal results share a place.`,
    emptyToday: "Nobody has played today yet. Any game puts you on top.", emptyGame: "Nobody has finished this one today. Your result opens the board.", emptyPast: "Nobody finished a game that day.",
    noBoard: game => `${game} had no daily game that day.`, unread: "The board cannot be opened right now. Your results are safe.", retry: "Try again", closed: "This day is over. Its places stay as they are.", target: "Daily target", list: "Player results", fewerWins: "Fewer extra rank points wins. Equal scores share a place.",
    howLine: "Up to 100 points per game, by your place on its board.", how: "How points work",
    howText: "Each of the nine games gives up to 100 points. Its best result gets 100, everyone else a share by their place: ahead of half the players is about 50. Equal results share a place. Until midnight everything still moves, because more people play.",
    week: "Points this week", weekLine: "Everybody’s day points from Monday to today, added up.", weekPlayers: count => count === 1 ? "1 player" : `${count} players`, weekEmpty: "Nobody has played this week yet.",
    weekYou: (place, of) => `You are ${place} of ${of} this week so far.`, weekDays: count => count === 1 ? "played on 1 day" : `played on ${count} days`,
    next: (position, total) => `Next · ${position} of ${total}`, first: "Today’s first game", play: "Play", playGame: game => `Play ${game}`,
    lead: "You lead today so far", done: "All nine played", doneLine: (place, of) => `${place} of ${of} today so far`,
    replay: "Play this board", yourResult: "Your result", placeOf: (place, of) => `${place} of ${of}`, players: count => count === 1 ? "1 player" : `${count} players`,
    hidden: "These players are hidden on your browser.",
  },
  de: {
    title: "Bestenliste", allNine: "Alle neun", allNineLong: "Alle neun Spiele", all: "Alle", pick: "Liste wählen", today: "Heute", yesterday: "Gestern", pickDay: "Tag wählen",
    before: "Der Tag davor", after: "Der Tag danach", toToday: "Zurück zu heute",
    playersToday: count => count === 1 ? "Heute bisher 1 Person" : `Heute bisher ${count} Leute`,
    playersThatDay: count => count === 1 ? "1 Person" : `${count} Leute`,
    youAre: (place, points) => points ? `Du bist auf Platz ${place.replace(".", "")} mit ${points} Punkten.` : `Du bist auf Platz ${place.replace(".", "")}.`, noPlace: "Dein Ergebnis hat auf dieser Liste keinen Platz.",
    seat: "Dein Platz ist frei.", seatLine: "Ein Spiel, und du stehst auf der Liste. Ein Name muss nicht sein.",
    you: "Du", review: "Name wird geprüft", note: "Kein Konto. Zu sehen sind nur dein Name und deine Flagge.", change: "Namen ändern",
    ofNine: done => `${done} von 9 Spielen`, points: "Punkte", more: count => `${count} weitere`,
    missed: (count, more) => `${count}${more ? " weitere" : ""} nicht gefunden`,
    top: (shown, of) => `Die ersten ${shown} von ${of}. Gleiche Ergebnisse teilen sich einen Platz.`,
    emptyToday: "Heute hat noch niemand gespielt. Mit jedem Spiel stehst du ganz oben.", emptyGame: "Heute ist hier noch niemand fertig. Dein Ergebnis eröffnet die Liste.", emptyPast: "An dem Tag hat niemand ein Spiel beendet.",
    noBoard: game => `An dem Tag gab es kein ${game}.`, unread: "Die Bestenliste ist gerade nicht erreichbar. Deine Ergebnisse sind sicher.", retry: "Noch einmal versuchen", closed: "Dieser Tag ist vorbei. Die Plätze bleiben, wie sie sind.", target: "Tagesziel", list: "Ergebnisse der Spieler", fewerWins: "Je weniger Plätze über dem Optimum, desto besser. Gleiche Ergebnisse teilen sich einen Platz.",
    howLine: "Bis zu 100 Punkte pro Spiel, je nach deinem Platz.", how: "So zählen die Punkte",
    howText: "Jedes der neun Spiele bringt bis zu 100 Punkte. Das beste Ergebnis bekommt 100, alle anderen einen Anteil nach ihrem Platz: Wer besser ist als die Hälfte, bekommt etwa 50. Gleiche Ergebnisse teilen sich einen Platz. Bis Mitternacht bewegt sich alles noch, weil weitere Leute spielen.",
    week: "Punkte diese Woche", weekLine: "Die Tagespunkte von Montag bis heute, zusammengezählt.", weekPlayers: count => count === 1 ? "1 Person" : `${count} Leute`, weekEmpty: "Diese Woche hat noch niemand gespielt.",
    weekYou: (place, of) => `Diese Woche bist du bisher auf Platz ${place.replace(".", "")} von ${of}.`, weekDays: count => count === 1 ? "an 1 Tag gespielt" : `an ${count} Tagen gespielt`,
    next: (position, total) => `Weiter · ${position} von ${total}`, first: "Erstes Spiel heute", play: "Spielen", playGame: game => `${game} spielen`,
    lead: "Du führst heute bisher", done: "Alle neun gespielt", doneLine: (place, of) => `Heute bisher Platz ${place.replace(".", "")} von ${of}`,
    replay: "Dieses Spiel nachspielen", yourResult: "Dein Ergebnis", placeOf: (place, of) => `${place} von ${of}`, players: count => count === 1 ? "1 Person" : `${count} Leute`,
    hidden: "Diese Namen sind in deinem Browser ausgeblendet.",
  },
};

export function boardWords(locale: Locale): BoardWords {
  return BOARD_WORDS[locale];
}
