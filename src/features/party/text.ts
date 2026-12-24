/*
 * Every word of the party rooms, in both languages. One file, because the page (server) and the room
 * (browser) say the same things: the name of a game, why a door is closed, who starts.
 */
import { decimal } from "@/i18n/format";
import type { Locale, Localized } from "@/i18n/locale";
import type { PartyKind } from "@/lib/party/games";
import { secondsOf } from "@/lib/party/standing";
import type { PartyError, PartyMoment } from "@/lib/party/types";
import { ordinal } from "@/ui/result-format";

interface GameWords { name: string; line: string; rule: string; unit: (n: number) => string }

export interface PartyWords {
  title: string;
  lead: string;
  note: string;
  chooser: string;
  games: Readonly<Record<PartyKind, GameWords>>;
  nameLabel: string;
  namePlaceholder: string;
  open: string;
  opening: string;
  haveCode: string;
  codeLabel: string;
  codeHint: string;
  join: string;
  guest: string;
  // the door
  doorTitle: (host: string | null) => string;
  doorLine: (game: string, count: number) => string;
  doorRunning: string;
  comeIn: string;
  comingIn: string;
  ownRoom: string;
  retry: string;
  errors: Readonly<Record<PartyError, { title: string; line: string }>>;
  guestOnly: string;
  // the lobby
  room: string;
  roomCode: string;
  share: string;
  copied: string;
  shareText: (game: string, code: string) => string;
  inRoom: string;
  seats: (n: number, of: number) => string;
  you: string;
  youLane: string;
  host: string;
  away: string;
  nextRound: string;
  change: string;
  chooseGame: string;
  start: (n: number) => string;
  starting: string;
  startHint: string;
  waitForHost: (host: string | null) => string;
  remove: (name: string) => string;
  removeTitle: (name: string) => string;
  removeLine: string;
  removeYes: string;
  removeNo: string;
  leave: string;
  leaveTitle: string;
  leaveLine: string;
  leaveYes: string;
  leaveNo: string;
  // the race
  round: (n: number) => string;
  ready: string;
  lanes: string;
  more: (n: number) => string;
  flagAlt: string;
  wait: string;
  watching: string;
  through: string;
  timeUp: string;
  counting: string;
  reconnecting: string;
  left: string;
  versus: string;
  // the podium
  wins: (name: string, points: string) => string;
  youWin: (points: string) => string;
  nobody: string;
  place: (place: number, gap: number, ahead: string) => string;
  lead1: (gap: number, behind: string) => string;
  alone: string;
  tie: (points: number, first: string) => string;
  moment: (moment: PartyMoment) => string;
  sofar: string;
  roundWins: string;
  again: string;
  another: string;
  play: (game: string) => string;
  today: string;
  todayLine: string;
  waitForNext: (host: string | null) => string;
  watched: string;
}

const flags = (n: number, one: string, other: string) => `${n} ${n === 1 ? one : other}`;
const TOGETHER = ["", "Allein", "Zu zweit", "Zu dritt", "Zu viert", "Zu fünft", "Zu sechst", "Zu siebt", "Zu acht", "Zu neunt", "Zu zehnt", "Zu elft", "Zu zwölft"];

export const PARTY_TEXT: Localized<PartyWords> = {
  en: {
    title: "Play with friends",
    lead: "Open a room and send the code. Everybody plays the same sprint at the same time, on one sofa or in twelve cities.",
    note: "No account. Up to 12 players.",
    chooser: "The game",
    games: {
      flags: { name: "Flag sprint", line: "60 seconds. Name the flag.", rule: "Name the flag. A wrong answer costs 2 seconds.", unit: n => flags(n, "flag", "flags") },
      higher: { name: "Higher or Lower", line: "75 seconds. One number, two countries.", rule: "Higher or lower than the country on the left? A wrong call costs 4 seconds.", unit: n => flags(n, "call", "calls") },
      capitals: { name: "Capital cities", line: "90 seconds. Find the capital.", rule: "Pick the capital. A wrong answer costs 2 seconds.", unit: n => flags(n, "capital", "capitals") },
    },
    nameLabel: "Your name in the room",
    namePlaceholder: "Name",
    open: "Open a room",
    opening: "Opening",
    haveCode: "Have a code?",
    codeLabel: "Room code",
    codeHint: "Four letters",
    join: "Join",
    guest: "Guest",
    doorTitle: host => (host ? `${host} is waiting for you` : "A room is waiting for you"),
    doorLine: (game, count) => `${game} ${count === 1 ? "One player is in the room." : `${count} players are in the room.`}`,
    doorRunning: "A round is running. You watch it and play from the next one.",
    comeIn: "Come in",
    comingIn: "Coming in",
    ownRoom: "Open a room of your own",
    retry: "Try again",
    errors: {
      not_found: { title: "No open room with this code", line: "Check the four letters, or open a room of your own." },
      over: { title: "This room is over", line: "A room stays open for two hours. Open a new one and send the code again." },
      removed: { title: "You were taken out of this room", line: "The host decides who plays. You can open a room of your own." },
      left: { title: "You left this room", line: "The room is still open. Come back in whenever you like." },
      full: { title: "This room is full", line: "Twelve players are in. Open a room of your own." },
      rate_limited: { title: "Too many tries", line: "Try again a little later." },
      name_letters: { title: "Use 2 to 20 letters, numbers or spaces.", line: "" },
      name_other: { title: "Choose a different name.", line: "" },
      not_host: { title: "Only the host can do that.", line: "" },
      stale: { title: "The room has moved on.", line: "" },
      code: { title: "A code has four letters.", line: "" },
      offline: { title: "Connection lost", line: "Check your connection and try again." },
    },
    guestOnly: "This browser cannot use a name, so you play as Guest.",
    room: "Room",
    roomCode: "Room code",
    share: "Share the link",
    copied: "Link copied",
    shareText: (game, code) => `Play ${game} with me on Countrivo. Room code ${code}`,
    inRoom: "In the room",
    seats: (n, of) => `${n} of ${of}`,
    you: "you",
    youLane: "You",
    host: "host",
    away: "away",
    nextRound: "plays the next round",
    change: "Change",
    chooseGame: "Which game?",
    start: n => (n < 2 ? "Start alone" : `Start for ${n}`),
    starting: "Starting",
    startHint: "Friends can come in at any time.",
    waitForHost: host => (host ? `${host} starts the round.` : "The round starts in a moment."),
    remove: name => `Take ${name} out of the room`,
    removeTitle: name => `Take ${name} out of the room?`,
    removeLine: "They cannot come back into this room.",
    removeYes: "Take out",
    removeNo: "Keep",
    leave: "Leave the room",
    leaveTitle: "Leave the room?",
    leaveLine: "The room stays open for the others.",
    leaveYes: "Leave",
    leaveNo: "Stay",
    round: n => `Round ${n}`,
    ready: "Get ready",
    lanes: "The race",
    more: n => `and ${n} more`,
    flagAlt: "Flag to name",
    wait: "Wait",
    watching: "This round is running. You play from the next one.",
    through: "All answered. The clock is still running.",
    timeUp: "Time",
    counting: "Counting",
    reconnecting: "Connection lost. Trying again.",
    left: "left",
    versus: "or",
    wins: (name, points) => `${name} wins with ${points}`,
    youWin: points => `You win with ${points}`,
    nobody: "Nobody scored this round",
    place: (place, gap, ahead) => (gap > 0 ? `You came ${ordinal(place, "en")}, ${gap} behind ${ahead}.` : `You came ${ordinal(place, "en")}, level with ${ahead}.`),
    lead1: (gap, behind) => (gap > 0 ? `${gap} ahead of ${behind}.` : `Level with ${behind}, but you got there first.`),
    alone: "Nobody else played this round.",
    tie: (points, first) => `Level on ${points}. ${first} got there first.`,
    moment: moment => (moment.kind === "clean" ? "no miss" : moment.kind === "streak" ? `${moment.n} in a row` : moment.what ? `${moment.what} in ${secondsOf(moment.ms)} s` : `fastest in ${secondsOf(moment.ms)} s`),
    sofar: "The room so far",
    roundWins: "Round wins",
    again: "Again, same room",
    another: "Another game",
    play: game => `Play ${game}`,
    today: "Today’s nine games",
    todayLine: "Nine short geography games, new every day",
    waitForNext: host => (host ? `${host} starts the next round.` : "The next round starts in a moment."),
    watched: "You came in during this round. The next one is yours.",
  },
  de: {
    title: "Mit Freunden spielen",
    lead: "Mach einen Raum auf und schick den Code herum. Alle spielen gleichzeitig denselben Sprint, auf einem Sofa oder in zwölf Städten.",
    note: "Kein Konto. Bis zu 12 Leute.",
    chooser: "Das Spiel",
    games: {
      flags: { name: "Flaggen-Sprint", line: "60 Sekunden. Welche Flagge ist das?", rule: "Welche Flagge ist das? Ein Fehler kostet 2 Sekunden.", unit: n => flags(n, "Flagge", "Flaggen") },
      higher: { name: "Higher or Lower", line: "75 Sekunden. Eine Zahl, zwei Länder.", rule: "Höher oder niedriger als das Land links? Ein Fehler kostet 4 Sekunden.", unit: n => flags(n, "Treffer", "Treffer") },
      capitals: { name: "Hauptstädte", line: "90 Sekunden. Finde die Hauptstadt.", rule: "Welche Stadt ist die Hauptstadt? Ein Fehler kostet 2 Sekunden.", unit: n => flags(n, "Hauptstadt", "Hauptstädte") },
    },
    nameLabel: "Dein Name im Raum",
    namePlaceholder: "Name",
    open: "Raum aufmachen",
    opening: "Moment",
    haveCode: "Hast du einen Code?",
    codeLabel: "Raumcode",
    codeHint: "Vier Buchstaben",
    join: "Mitspielen",
    guest: "Gast",
    doorTitle: host => (host ? `${host} wartet auf dich` : "Ein Raum wartet auf dich"),
    doorLine: (game, count) => `${game} ${count === 1 ? "Eine Person ist im Raum." : `${count} Leute sind im Raum.`}`,
    doorRunning: "Gerade läuft eine Runde. Du schaust zu und spielst ab der nächsten mit.",
    comeIn: "Reinkommen",
    comingIn: "Moment",
    ownRoom: "Selbst einen Raum aufmachen",
    retry: "Noch einmal versuchen",
    errors: {
      not_found: { title: "Kein offener Raum mit diesem Code", line: "Prüf die vier Buchstaben oder mach selbst einen Raum auf." },
      over: { title: "Dieser Raum ist vorbei", line: "Ein Raum bleibt zwei Stunden offen. Mach einen neuen auf und schick den Code noch einmal." },
      removed: { title: "Du wurdest aus dem Raum genommen", line: "Wer den Raum leitet, entscheidet, wer mitspielt. Du kannst selbst einen aufmachen." },
      left: { title: "Du hast den Raum verlassen", line: "Der Raum ist noch offen. Komm einfach wieder rein." },
      full: { title: "Der Raum ist voll", line: "Zwölf Leute sind schon drin. Mach selbst einen Raum auf." },
      rate_limited: { title: "Zu viele Versuche", line: "Versuch es etwas später noch einmal." },
      name_letters: { title: "Nimm 2 bis 20 Buchstaben, Zahlen oder Leerzeichen.", line: "" },
      name_other: { title: "Nimm bitte einen anderen Namen.", line: "" },
      not_host: { title: "Das kann nur, wer den Raum leitet.", line: "" },
      stale: { title: "Der Raum ist schon weiter.", line: "" },
      code: { title: "Ein Code hat vier Buchstaben.", line: "" },
      offline: { title: "Verbindung weg", line: "Prüf deine Verbindung und versuch es noch einmal." },
    },
    guestOnly: "Dieser Browser darf keinen Namen eintragen. Du spielst als Gast.",
    room: "Raum",
    roomCode: "Raumcode",
    share: "Link teilen",
    copied: "Link kopiert",
    shareText: (game, code) => `Spiel mit mir ${game} auf Countrivo. Raumcode ${code}`,
    inRoom: "Im Raum",
    seats: (n, of) => `${n} von ${of}`,
    you: "du",
    youLane: "Du",
    host: "leitet den Raum",
    away: "weg",
    nextRound: "spielt ab der nächsten Runde",
    change: "Ändern",
    chooseGame: "Welches Spiel?",
    start: n => `${TOGETHER[n] ?? `Zu ${n}.`} starten`,
    starting: "Moment",
    startHint: "Freunde können jederzeit dazukommen.",
    waitForHost: host => (host ? `${host} startet die Runde.` : "Gleich geht die Runde los."),
    remove: name => `${name} aus dem Raum nehmen`,
    removeTitle: name => `${name} aus dem Raum nehmen?`,
    removeLine: "In diesen Raum führt dann kein Weg zurück.",
    removeYes: "Rausnehmen",
    removeNo: "Lassen",
    leave: "Raum verlassen",
    leaveTitle: "Raum verlassen?",
    leaveLine: "Für die anderen bleibt der Raum offen.",
    leaveYes: "Verlassen",
    leaveNo: "Bleiben",
    round: n => `Runde ${n}`,
    ready: "Gleich geht es los",
    lanes: "Das Rennen",
    more: n => `und ${n} weitere`,
    flagAlt: "Gesuchte Flagge",
    wait: "Warte",
    watching: "Diese Runde läuft schon. Ab der nächsten spielst du mit.",
    through: "Alles beantwortet. Die Uhr läuft noch.",
    timeUp: "Zeit ist um",
    counting: "Es wird gezählt",
    reconnecting: "Verbindung weg. Wir versuchen es weiter.",
    left: "übrig",
    versus: "oder",
    wins: (name, points) => `${name} gewinnt: ${points}`,
    youWin: points => `Du gewinnst: ${points}`,
    nobody: "In dieser Runde hat niemand gepunktet",
    place: (place, gap, ahead) => (gap > 0 ? `Du bist auf Platz ${place}, ${gap} hinter ${ahead}.` : `Du bist auf Platz ${place}, gleichauf mit ${ahead}.`),
    lead1: (gap, behind) => (gap > 0 ? `${gap} vor ${behind}.` : `Gleichauf mit ${behind}, aber du warst zuerst da.`),
    alone: "Sonst hat in dieser Runde niemand gespielt.",
    tie: (points, first) => `Gleichstand bei ${points}. ${first} war zuerst da.`,
    moment: moment => (moment.kind === "clean" ? "kein Fehler" : moment.kind === "streak" ? `${moment.n} in Folge` : moment.what ? `${moment.what} in ${decimal(secondsOf(moment.ms), "de")} s` : `schnellste Antwort ${decimal(secondsOf(moment.ms), "de")} s`),
    sofar: "Der Raum bisher",
    roundWins: "Rundensiege",
    again: "Noch mal, gleicher Raum",
    another: "Anderes Spiel",
    play: game => `${game} spielen`,
    today: "Die neun Spiele von heute",
    todayLine: "Neun kurze Geografie-Spiele, jeden Tag neu",
    waitForNext: host => (host ? `${host} startet die nächste Runde.` : "Gleich geht die nächste Runde los."),
    watched: "Du bist während dieser Runde gekommen. Die nächste gehört dir.",
  },
};

export function partyText(locale: Locale): PartyWords {
  return PARTY_TEXT[locale];
}

/** An error under a form field: one or two sentences, each with its full stop. */
export function partyFormError(t: PartyWords, error: PartyError): string {
  const words = t.errors[error];
  const title = /[.?]$/.test(words.title) ? words.title : `${words.title}.`;
  return words.line ? `${title} ${words.line}` : title;
}
