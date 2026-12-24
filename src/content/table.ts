import { getAllGames } from '@/lib/data/registry';
import type { Locale, Localized } from '@/i18n/locale';

/** What a game is, the same in every language. */
interface GameFacts {
  slug: string;
  /** The game's name is its name: it stays the same in German. */
  title: string;
  /**
   * How long one game really takes, in seconds: the median of finished dailies from 25 November to
   * 22 December 2026, rounded to what a tile can say (Country Draft 86 s, GeoWordle 47, Pinpoint 56,
   * Blind Pick 52, Stat Guesser 50, Higher or Lower 41, Size Up 61, Flag Mixer 65). Print it with `playTime()`.
   */
  seconds: number;
  clay: string;
  idle: string;
  done: string;
  rounds: number;
  /** Berlin date key until which the home marks the game New (inclusive). */
  newUntil?: string;
}

/** What a game says about itself, per language. */
interface GameWords {
  promise: string;
  action: string;
  steps: readonly [string, string, string];
  par: string;
  /** The size of one game: `5 rounds`, `10 calls`. */
  length: string;
}

export interface GamePresentation extends GameFacts, GameWords {}

const GAME_FACTS: readonly GameFacts[] = [
  { slug: "country-draft", title: "Country Draft", seconds: 90, clay: "cl-01", idle: "out", done: "coins", rounds: 5 },
  { slug: "geo-wordle", title: "GeoWordle", seconds: 60, clay: "cl-02", idle: "tilt", done: "pressed", rounds: 6 },
  { slug: "pinpoint", title: "Pinpoint", seconds: 60, clay: "cl-03", idle: "lean", done: "deep", rounds: 5 },
  { slug: "blind-pick", title: "Blind Pick", seconds: 60, clay: "cl-07", idle: "lift", done: "flip", rounds: 8 },
  { slug: "higher-or-lower", title: "Higher or Lower", seconds: 45, clay: "cl-04", idle: "lean", done: "level", rounds: 10 },
  { slug: "stat-guesser", title: "Stat Guesser", seconds: 60, clay: "cl-06", idle: "slide", done: "slide", rounds: 5 },
  { slug: "flag-quiz", title: "Flag Quiz", seconds: 20, clay: "cl-05", idle: "wave1", done: "rosette", rounds: 0, newUntil: "2026-12-09" },
  { slug: "size-up", title: "Size Up", seconds: 60, clay: "stat-area-km2", idle: "rest", done: "rest", rounds: 5, newUntil: "2027-01-18" },
  { slug: "capital-quiz", title: "Capital Quiz", seconds: 60, clay: "cl-24", idle: "afreu", done: "asia", rounds: 10 },
  { slug: "flag-mixer", title: "Flag Mixer", seconds: 60, clay: "cl-05", idle: "wave1", done: "wave2", rounds: 5, newUntil: "2027-01-18" },
  { slug: "speed-flags", title: "Speed Flags", seconds: 30, clay: "cl-08", idle: "t2", done: "empty", rounds: 0 },
];

const GAME_WORDS: Localized<Readonly<Record<string, GameWords>>> = {
  en: {
    "country-draft": { action: "Build a cabinet", promise: "Draft five famous people. Conquer the world.", steps: ["Tap one of three countries and it is yours. You see three of its people.", "Tap a person, then one of the five jobs. The button below seats them.", "Up to 25 points for how well the job fits, up to 10 for fame. Five rounds."], par: "140", length: "5 rounds" },
    "geo-wordle": { action: "Find the country", promise: "Find the hidden country in six guesses.", steps: ["Tap a country on the map or type its name. That is your guess.", "Each guess shows how far away the hidden country is, and in which direction.", "The map marks every guess with its arrow. Find the country in six guesses."], par: "4 guesses", length: "6 guesses" },
    pinpoint: { action: "Place a country", promise: "You know the name. Where in the world is it?", steps: ["A country is named. Find it on the blank map.", "Tap the map to place your pin, then drop it with the button below.", "Inside the country scores 200. Every country that is nearer to your pin costs points."], par: "720", length: "5 places" },
    "blind-pick": { action: "Rank countries", promise: "Eight countries. Eight categories. Find their best fit.", steps: ["Eight countries come one at a time. Where does this one rank best?", "Tap a ranking, then the button below. Each ranking takes one country.", "You see its world rank. The lowest sum of all eight wins. One undo."], par: "+10", length: "8 countries" },
    "higher-or-lower": { action: "Compare countries", promise: "Ten calls on one number.", steps: ["One country shows its number. Does the other one have more or less?", "Make your call. The number shows, and the next pair comes by itself.", "Ten calls a day, the last three count double. Practice runs until your first miss."], par: "9", length: "10 calls" },
    "stat-guesser": { action: "Guess a number", promise: "Guess five numbers about the world.", steps: ["A question about one country. The answer is a number.", "Slide the pin to your number. Two other countries show the scale.", "Lock in. The closer you are, the more of 100 points. The fifth round counts double."], par: "300", length: "5 numbers" },
    "flag-quiz": { action: "Name flags fast", promise: "Twenty seconds. Name as many flags as you can.", steps: ["Press Start. You have twenty seconds.", "A flag and four names. Tap the right one and the next flag comes at once.", "A wrong name costs two seconds. The most flags win."], par: "8 flags", length: "One sprint" },
    "size-up": { action: "Size a country", promise: "Five countries. Size each one by eye.", steps: ["The dark country stands at its true size. The red one is yours.", "Slide until the red one is as big as it really is, then lock in.", "You see the true outline and get up to 100 points. The fifth pair counts double."], par: "420", length: "5 countries" },
    "capital-quiz": { action: "Name the capital", promise: "Ten countries. Pick each capital from four cities.", steps: ["A country is named. Pick its capital from four cities.", "The right answer shows after every pick.", "Play the whole world or one continent."], par: "7 of 10", length: "10 capitals" },
    "flag-mixer": { action: "Mix a flag colour", promise: "One colour is off. Mix it back by eye.", steps: ["One colour of the flag is off. Stripes show where.", "Mix it with three sliders. Start with the hue, then lock in.", "Your mix stands beside the real colour. Up to 100 points, the fifth flag double."], par: "400", length: "5 flags" },
    "speed-flags": { action: "30-second sprint", promise: "Thirty seconds. How many flags do you know?", steps: ["A flag and two names. Tap the right one.", "A wrong answer costs three seconds.", "Thirty seconds. Go again and beat your own best."], par: "10 flags", length: "One sprint" },
  },
  de: {
    "country-draft": { action: "Kabinett besetzen", promise: "Wähl fünf berühmte Menschen. Erobere die Welt.", steps: ["Nimm dir eins von drei Ländern. Dann siehst du drei Menschen von dort.", "Wähl eine Person und eins der fünf Ämter. Der Knopf unten setzt sie ein.", "Bis zu 25 Punkte dafür, wie gut das Amt passt, bis zu 10 für Bekanntheit. Fünf Runden."], par: "140", length: "5 Runden" },
    "geo-wordle": { action: "Land erraten", promise: "Finde das gesuchte Land in sechs Versuchen.", steps: ["Wähl ein Land auf der Karte oder schreib seinen Namen. Das ist dein Versuch.", "Jeder Versuch zeigt, wie weit das gesuchte Land entfernt ist und in welcher Richtung.", "Die Karte zeigt jeden Versuch mit seinem Pfeil. Du hast sechs Versuche."], par: "4 Versuche", length: "6 Versuche" },
    pinpoint: { action: "Länder finden", promise: "Den Namen kennst du. Aber wo liegt das Land?", steps: ["Ein Land wird genannt. Finde es auf der leeren Karte.", "Wähl eine Stelle auf der Karte und setz deinen Pin mit dem Knopf unten.", "Im Land gibt es 200 Punkte. Jedes Land, das näher an deinem Pin liegt, kostet Punkte."], par: "720", length: "5 Orte" },
    "blind-pick": { action: "Länder einordnen", promise: "Acht Länder, acht Ranglisten. Wer passt wohin?", steps: ["Acht Länder kommen nacheinander. Wo steht dieses am besten?", "Wähl eine Rangliste, dann den Knopf unten. Jede Rangliste nimmt nur ein Land.", "Du siehst seinen Platz in der Welt. Die kleinste Summe aller acht gewinnt. Ein Zug zurück."], par: "+10", length: "8 Länder" },
    "higher-or-lower": { action: "Länder vergleichen", promise: "Zehnmal schätzen: mehr oder weniger?", steps: ["Ein Land zeigt seine Zahl. Hat das andere mehr oder weniger?", "Entscheide dich. Die Zahl erscheint, und das nächste Paar kommt von selbst.", "Zehn Vergleiche am Tag, die letzten drei doppelt. Die Übung läuft bis zum ersten Fehler."], par: "9", length: "10 Vergleiche" },
    "stat-guesser": { action: "Zahl schätzen", promise: "Schätz fünf Zahlen über die Welt.", steps: ["Eine Frage zu einem Land. Die Antwort ist eine Zahl.", "Zieh den Regler auf deine Zahl. Zwei andere Länder zeigen dir die Größenordnung.", "Leg dich fest. Je näher, desto mehr von 100 Punkten. Die fünfte Runde zählt doppelt."], par: "300", length: "5 Zahlen" },
    "flag-quiz": { action: "Flaggen im Sprint", promise: "Zwanzig Sekunden. Wie viele Flaggen schaffst du?", steps: ["Drück auf Start. Du hast zwanzig Sekunden.", "Eine Flagge, vier Namen. Wähl den richtigen, sofort kommt die nächste.", "Ein falscher Name kostet zwei Sekunden. Die meisten Flaggen gewinnen."], par: "8 Flaggen", length: "Ein Sprint" },
    "size-up": { action: "Größe schätzen", promise: "Fünf Länder. Zieh jedes auf seine wahre Größe.", steps: ["Das dunkle Land hat seine wahre Größe. Das rote gehört dir.", "Zieh, bis das rote so groß ist wie in Wirklichkeit, und leg dich fest.", "Du siehst den echten Umriss und bekommst bis zu 100 Punkte. Das fünfte Paar zählt doppelt."], par: "420", length: "5 Länder" },
    "capital-quiz": { action: "Hauptstadt nennen", promise: "Zehn Länder. Finde die Hauptstadt unter vier Städten.", steps: ["Ein Land wird genannt. Wähl seine Hauptstadt aus vier Städten.", "Nach jeder Antwort siehst du die richtige.", "Spiel die ganze Welt oder einen Kontinent."], par: "7 von 10", length: "10 Hauptstädte" },
    "flag-mixer": { action: "Farbe mischen", promise: "Eine Farbe stimmt nicht. Misch sie zurück.", steps: ["Eine Farbe der Flagge stimmt nicht. Streifen zeigen, wo.", "Misch sie mit drei Reglern. Fang mit dem Farbton an und leg dich fest.", "Deine Mischung steht neben der echten Farbe. Bis zu 100 Punkte, die fünfte Flagge doppelt."], par: "400", length: "5 Flaggen" },
    "speed-flags": { action: "Sprint über 30 Sekunden", promise: "Dreißig Sekunden. Wie viele Flaggen kennst du?", steps: ["Eine Flagge, zwei Namen. Wähl den richtigen.", "Ein Fehler kostet drei Sekunden.", "Dreißig Sekunden. Spiel noch einmal und schlag dein bestes Ergebnis."], par: "10 Flaggen", length: "Ein Sprint" },
  },
};

function present(facts: GameFacts, locale: Locale): GamePresentation {
  const words = GAME_WORDS[locale][facts.slug];
  if (!words) throw new Error(`No ${locale} words for ${facts.slug}`);
  return { ...facts, ...words };
}

/** Every live game in table order, in one language. */
export function tableGames(locale: Locale): readonly GamePresentation[] {
  return PRESENTED[locale];
}

const inTableOrder = (locale: Locale): readonly GamePresentation[] => getAllGames().flatMap(({ slug }) => {
  const game = GAME_FACTS.find(item => item.slug === slug);
  return game ? [present(game, locale)] : [];
});
const PRESENTED: Localized<readonly GamePresentation[]> = { en: inTableOrder("en"), de: inTableOrder("de") };

export const TABLE_GAMES: readonly GamePresentation[] = PRESENTED.en;

export function gamePresentation(slug: string, locale: Locale = "en"): GamePresentation | undefined {
  return PRESENTED[locale].find((game) => game.slug === slug);
}

/**
 * The three steps of a board that borrows a game's frame and is not that game: the ten-flag quiz of one continent
 * runs under Flag Quiz, whose own steps describe the twenty-second sprint.
 */
const HELP_TOPICS: Localized<Readonly<Record<string, readonly [string, string, string]>>> = {
  en: { "flag-ten": ["A flag and four names. Tap the right one.", "The right name shows after every pick. Next brings the next flag.", "Ten flags. The last three count double, so 13 is perfect."] },
  de: { "flag-ten": ["Eine Flagge, vier Namen. Wähl den richtigen.", "Nach jeder Antwort siehst du den richtigen Namen. Weiter bringt die nächste Flagge.", "Zehn Flaggen. Die letzten drei zählen doppelt, 13 Punkte sind also perfekt."] },
};

/** The three steps of "How to play": those of a game, or of a help topic of its own. */
export function helpSteps(topic: string, locale: Locale): readonly [string, string, string] | null {
  return HELP_TOPICS[locale][topic] ?? gamePresentation(topic, locale)?.steps ?? null;
}

/**
 * Step pictures for "How to play": one cut of the real phone screen per step, 600 x 450, made by
 * scripts/build-howto-images.mjs (it plays every game in practice on a local server; a redesign is one command).
 * English under public/howto/{topic}-{n}.webp, German under public/howto/de/. A picture without a word in it is
 * one file for both languages: SHARED_STEP_PICTURES, the same list as SHARED in the script.
 * scripts/check-howto.mjs holds files, sizes, sentences and these lists together.
 */
export const STEP_PICTURE_TOPICS: readonly string[] = [...GAME_FACTS.map(game => game.slug), "flag-ten"];
export const SHARED_STEP_PICTURES: readonly string[] = ["geo-wordle-3"];

export function stepPicture(topic: string, index: number, locale: Locale = "en"): string | null {
  if (!STEP_PICTURE_TOPICS.includes(topic) || index < 0 || index > 2) return null;
  const name = `${topic}-${index + 1}`;
  return `/howto/${locale === "en" || SHARED_STEP_PICTURES.includes(name) ? "" : `${locale}/`}${name}.webp`;
}
