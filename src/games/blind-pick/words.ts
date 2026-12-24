/* Blind Pick's sentences in both languages, for the board, the result, the run page and the form without JavaScript. */
import { englishCountry } from "@/i18n/english";
import { germanCountry, isPluralCountry } from "@/i18n/german";
import type { Localized } from "@/i18n/locale";

interface BlindWords {
  /** Under the name of the country, so it does not say the name again: one line on every phone. */
  askIt: string;
  /** The question on its own, for the version without scripts. */
  ask: (iso3: string, name: string) => string;
  count: (index: number, total: number) => string;
  /** The dock button: `Put it on Farmland`. */
  put: (label: string) => string;
  hint: string;
  /** A tile for a screen reader. */
  choose: (country: string, label: string, definition: string) => string;
  chosen: (country: string, label: string) => string;
  placed: (country: string, label: string, rank: number, of: number, quality: string) => string;
  open: (label: string, definition: string) => string;
  rankings: string;
  rank: (rank: number) => string;
  of: (of: number) => string;
  sum: (sum: number) => string;
  lower: string;
  undo: string;
  undoLeft: string;
  undoUsed: string;
  undone: (country: string) => string;
  allPlaced: string;
  allPlacedLine: string;
  result: string;
  keys: string;
  placing: string;
  undoing: string;
  opening: string;
}

export const BLIND_WORDS: Localized<BlindWords> = {
  en: {
    askIt: "Where does it rank best?",
    ask: (iso3, name) => `Where does ${englishCountry(iso3, name)} rank best?`,
    count: (index, total) => `Country ${index} of ${total}`,
    put: label => `Put it on ${label}`, hint: "Choose a ranking",
    choose: (country, label, definition) => `Choose ${label} for ${country}. ${definition}.`,
    chosen: (country, label) => `${label}, chosen for ${country}, not locked yet`,
    placed: (country, label, rank, of, quality) => `${label}: ${country}, rank ${rank} of ${of}. ${quality}.`,
    open: (label, definition) => `${label}, free. ${definition}.`,
    rankings: "The rankings", rank: rank => `rank ${rank}`, of: of => `of ${of}`,
    sum: sum => `Ranks so far ${sum}`, lower: "Lower is better.",
    undo: "Undo last pick", undoLeft: "once", undoUsed: "Undo used",
    undone: country => `Taken back: ${country}. Choose a ranking again.`,
    allPlaced: "All placed", allPlacedLine: "Now see how close you came to perfect.",
    result: "See the result", keys: "Keys 1 to 8 choose, Enter locks, U takes it back",
    placing: "Placing…", undoing: "Taking it back…", opening: "Opening your result…",
  },
  de: {
    askIt: "Wo steht das Land am besten?",
    ask: (iso3, name) => `Wo ${isPluralCountry(iso3) ? "stehen" : "steht"} ${germanCountry(iso3, name, "nom")} am besten?`,
    count: (index, total) => `Land ${index} von ${total}`,
    put: label => `Auf ${label} setzen`, hint: "Wähl eine Rangliste",
    choose: (country, label, definition) => `${label} für ${country} wählen. ${definition}.`,
    chosen: (country, label) => `${label}, gewählt für ${country}, noch nicht fest`,
    placed: (country, label, rank, of, quality) => `${label}: ${country}, Platz ${rank} von ${of}. ${quality}.`,
    open: (label, definition) => `${label}, frei. ${definition}.`,
    rankings: "Die Ranglisten", rank: rank => `Platz ${rank}`, of: of => `von ${of}`,
    sum: sum => `Plätze bisher ${sum}`, lower: "Weniger ist besser.",
    undo: "Zug zurücknehmen", undoLeft: "einmal", undoUsed: "Zurücknehmen verbraucht",
    undone: country => `Zurückgenommen: ${country}. Wähl noch einmal eine Rangliste.`,
    allPlaced: "Alle gesetzt", allPlacedLine: "Sieh dir an, wie nah du am Optimum bist.",
    result: "Ergebnis ansehen", keys: "Tasten 1 bis 8 wählen, Enter legt fest, U nimmt zurück",
    placing: "Wird gesetzt…", undoing: "Wird zurückgenommen…", opening: "Dein Ergebnis kommt…",
  },
};
