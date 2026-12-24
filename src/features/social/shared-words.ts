/* The texts of a shared run and of a challenge: the first page a friend sees. */
import type { Locale, Localized } from "@/i18n/locale";

interface SharedWords {
  guest: string;
  you: string;
  yours: (game: string) => string;
  theirs: (name: string, game: string) => string;
  today: string;
  placed: (place: string, of: number) => string;
  field: (of: number) => string;
  playSame: string;
  beat: string;
  playGame: (game: string) => string;
  opening: string;
  compare: string;
  yourResult: string;
  theirResult: (name: string) => string;
  won: string;
  tied: string;
  lost: string;
  board: string;
  how: (name: string) => string;
  hidden: string;
  hiddenPlayed: string;
  sameToday: string;
  samePast: string;
  about: (game: string) => string;
  challengeKicker: string;
  challengeLine: (game: string) => string;
  challenger: string;
  gone: string;
  playToday: string;
  seeResult: string;
  notFound: string;
}

const SHARED_WORDS: Localized<SharedWords> = {
  en: {
    guest: "A guest", you: "You", yours: game => `Your ${game}`, theirs: (name, game) => `${name} played ${game}`, today: "today",
    placed: (place, of) => `${place} of ${of}`, field: of => of === 1 ? "the only result so far" : `${of} players`,
    playSame: "Play the same game", beat: "Beat it", playGame: game => `Play ${game}`, opening: "Opening the game…",
    compare: "Side by side", yourResult: "You", theirResult: name => name, won: "You were better.", tied: "Dead level.", lost: "They were better this time.",
    board: "Leaderboard of that day", how: name => `How ${name} played`,
    hidden: "The moves stay hidden until this day is over, so nothing is given away. Play it first.",
    hiddenPlayed: "The moves stay hidden until this day is over.",
    sameToday: "Everyone gets the same game today. No account needed.", samePast: "A past day, played as it was. Free, never ranked.",
    about: game => `What is ${game}?`,
    challengeKicker: "A challenge for you", challengeLine: game => `Somebody played today’s ${game} and sent you the result. Same game, your turn.`,
    challenger: "Them", gone: "This game has been replaced since. Today’s is waiting.", playToday: "Play today’s game", seeResult: "See your result",
    notFound: "Run not found",
  },
  de: {
    guest: "Ein Gast", you: "Du", yours: game => `Dein ${game}`, theirs: (name, game) => `${name} hat ${game} gespielt`, today: "heute",
    placed: (place, of) => `Platz ${place.replace(".", "")} von ${of}`, field: of => of === 1 ? "bisher das einzige Ergebnis" : `${of} Leute`,
    playSame: "Dasselbe Spiel spielen", beat: "Schlag das", playGame: game => `${game} spielen`, opening: "Spiel wird geöffnet…",
    compare: "Nebeneinander", yourResult: "Du", theirResult: name => name, won: "Du warst besser.", tied: "Genau gleichauf.", lost: "Diesmal war dein Gegenüber besser.",
    board: "Bestenliste dieses Tages", how: name => `So hat ${name} gespielt`,
    hidden: "Die Züge bleiben verdeckt, bis der Tag vorbei ist, damit nichts verraten wird. Spiel erst selbst.",
    hiddenPlayed: "Die Züge bleiben verdeckt, bis der Tag vorbei ist.",
    sameToday: "Heute bekommen alle dasselbe Spiel. Ohne Konto.", samePast: "Ein vergangener Tag, so wie er war. Kostenlos und ohne Wertung.",
    about: game => `Was ist ${game}?`,
    challengeKicker: "Eine Herausforderung für dich", challengeLine: game => `Jemand hat das ${game} von heute gespielt und dir das Ergebnis geschickt. Dasselbe Spiel, du bist dran.`,
    challenger: "Dein Gegenüber", gone: "Dieses Spiel wurde inzwischen ersetzt. Das von heute wartet.", playToday: "Das Spiel von heute spielen", seeResult: "Dein Ergebnis ansehen",
    notFound: "Ergebnis nicht gefunden",
  },
};

export function sharedWords(locale: Locale): SharedWords {
  return SHARED_WORDS[locale];
}
