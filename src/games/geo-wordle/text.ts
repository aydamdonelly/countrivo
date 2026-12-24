/* The words of GeoWordle in both languages: the board, the result, the page for browsers without scripts. */
import { formatPlain } from "@/i18n/format";
import type { Locale, Localized } from "@/i18n/locale";
import type { GeoBand, GeoGuess } from "@/lib/game-logic/geo-wordle/engine";

export const MAX_ROWS = 6;

/** `7,290 km` and `7.290 km`. */
export function km(value: number, locale: Locale): string {
  return `${formatPlain(Math.max(0, Math.round(value)), locale)} km`;
}

export interface GeoWords {
  tip: string; placeholder: string; field: string; guess: (name: string) => string;
  cols: readonly [string, string, string];
  first: string; next: string;
  bands: Readonly<Record<Exclude<GeoBand, "hit">, string>>;
  neighbour: string; found: string; veryClose: string;
  /** Eight directions, north first, clockwise: the word a screen reader hears for the arrow. */
  towards: readonly string[];
  already: string; unknown: string; water: string;
  offer: string; stuck: string; cost: string; confirm: string; show: string; notNow: string;
  outline: string; outlineCost: string; outlineAlt: string;
  mapView: string; zoomIn: string; zoomOut: string; world: string;
  mapLabel: (count: number) => string;
  round: (n: number) => string; of: string;
  checking: string; opening: string;
  won: string; lost: string;
  heard: (guess: GeoGuess) => string;
  ask: (left: number) => string;
  closed: string; again: string;
}

const towardsEn = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"] as const;
const towardsDe = ["Norden", "Nordosten", "Osten", "Südosten", "Süden", "Südwesten", "Westen", "Nordwesten"] as const;

/** Arrows and words snap to the same eight directions, so an arrow never says more or less than its word. */
export function compass(bearing: number): number {
  return Math.round(bearing / 45) % 8;
}

export const GEO_TEXT: Localized<GeoWords> = {
  en: {
    tip: "Choose a country, or type its name", placeholder: "Type a country", field: "Country", guess: name => `Guess ${name}`,
    cols: ["Guess", "Distance", "Direction"],
    first: "Find the hidden country in six guesses. Each guess shows how far and which way.", next: "Your next guess",
    bands: { cold: "cold", cool: "cool", warm: "warm", hot: "hot", burning: "burning" },
    neighbour: "neighbour", found: "Found it", veryClose: "under 1 km",
    towards: towardsEn,
    already: "Already guessed. Try another country.", unknown: "No country by that name. Try another spelling.", water: "Only water there. Choose a country, or type its name.",
    offer: "Show its outline", stuck: "Stuck? Show its outline", cost: "costs 1 guess", confirm: "Costs 1 guess.", show: "Show it", notNow: "Not now",
    outline: "Outline", outlineCost: "1 guess", outlineAlt: "Outline of the hidden country",
    mapView: "Map view", zoomIn: "Zoom in", zoomOut: "Zoom out", world: "Whole world",
    mapLabel: count => count ? `World map with your ${count} ${count === 1 ? "guess" : "guesses"} in the colour of their distance. Choose a country on it, or type its name.` : "World map. Choose a country on it, or type its name.",
    round: n => `Guess ${n} of ${MAX_ROWS}`, of: `of ${MAX_ROWS}`,
    checking: "Checking your guess…", opening: "Opening the outline…",
    won: "Found it", lost: "Out of guesses",
    heard: g => g.correct ? `${g.name}. Found it.` : g.sharedBorder ? `${g.name}: a neighbour of the hidden country, towards the ${towardsEn[compass(g.bearingDeg)]}.`
      : `${g.name}: ${km(g.distanceKm, "en")} away, towards the ${towardsEn[compass(g.bearingDeg)]}.`,
    ask: left => `${left} ${left === 1 ? "guess" : "guesses"} left.`,
    closed: "This board could not be opened.", again: "Try again",
  },
  de: {
    tip: "Wähl ein Land oder schreib seinen Namen", placeholder: "Land eingeben", field: "Land", guess: name => `${name} raten`,
    cols: ["Versuch", "Entfernung", "Richtung"],
    first: "Finde das versteckte Land in sechs Versuchen. Jeder Versuch zeigt, wie weit und in welche Richtung.", next: "Dein nächster Versuch",
    bands: { cold: "kalt", cool: "kühl", warm: "warm", hot: "heiß", burning: "glühend" },
    neighbour: "Nachbar", found: "Gefunden", veryClose: "unter 1 km",
    towards: towardsDe,
    already: "Schon geraten. Nimm ein anderes Land.", unknown: "Kein Land mit diesem Namen. Versuch eine andere Schreibweise.", water: "Da ist nur Wasser. Wähl ein Land oder schreib seinen Namen.",
    offer: "Umriss zeigen", stuck: "Ratlos? Umriss zeigen", cost: "kostet 1 Versuch", confirm: "Kostet 1 Versuch.", show: "Zeigen", notNow: "Lieber nicht",
    outline: "Umriss", outlineCost: "1 Versuch", outlineAlt: "Umriss des gesuchten Landes",
    mapView: "Kartenansicht", zoomIn: "Näher ran", zoomOut: "Weiter weg", world: "Ganze Welt",
    mapLabel: count => count ? `Weltkarte mit ${count === 1 ? "deinem Versuch" : `deinen ${count} Versuchen`} in der Farbe der Entfernung. Wähl ein Land darauf oder schreib seinen Namen.` : "Weltkarte. Wähl ein Land darauf oder schreib seinen Namen.",
    round: n => `Versuch ${n} von ${MAX_ROWS}`, of: `von ${MAX_ROWS}`,
    checking: "Dein Versuch wird geprüft…", opening: "Der Umriss kommt…",
    won: "Gefunden", lost: "Keine Versuche mehr",
    heard: g => g.correct ? `${g.name}. Gefunden.` : g.sharedBorder ? `${g.name}: ein Nachbar des gesuchten Landes, Richtung ${towardsDe[compass(g.bearingDeg)]}.`
      : `${g.name}: ${km(g.distanceKm, "de")} entfernt, Richtung ${towardsDe[compass(g.bearingDeg)]}.`,
    ask: left => left === 1 ? "Noch 1 Versuch." : `Noch ${left} Versuche.`,
    closed: "Dieses Spiel ließ sich nicht öffnen.", again: "Noch einmal versuchen",
  },
};

/** The word of a row's last column. */
export function bandWord(guess: GeoGuess, t: GeoWords): string {
  return guess.correct ? t.found : guess.sharedBorder ? t.neighbour : guess.band === "hit" ? t.found : t.bands[guess.band];
}

/** The guess that came closest: the smallest distance, a neighbour before another country at 0 km. */
export function closestGuess(guesses: readonly GeoGuess[]): GeoGuess | null {
  const misses = guesses.filter(g => !g.correct);
  if (!misses.length) return null;
  return misses.reduce((best, g) => g.distanceKm < best.distanceKm || (g.distanceKm === best.distanceKm && g.sharedBorder && !best.sharedBorder) ? g : best);
}

/** True once a guess is close enough to work from: hot, burning or a neighbour. */
export function anyClose(guesses: readonly GeoGuess[]): boolean {
  return guesses.some(g => g.correct || g.sharedBorder || g.band === "hot" || g.band === "burning");
}
