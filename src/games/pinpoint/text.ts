/* The words of Pinpoint in both languages. */
import { englishCountry } from "@/i18n/english";
import { formatPlain } from "@/i18n/format";
import { germanCountry, sentenceStart } from "@/i18n/german";
import type { Locale, Localized } from "@/i18n/locale";
import type { PinpointReveal } from "@/lib/game-logic/pinpoint/engine";

export const ROUNDS = 5;
export const MAX = 1200;

export function km(value: number, locale: Locale): string {
  return `${formatPlain(Math.max(0, Math.round(value)), locale)} km`;
}

export interface PinWords {
  find: (iso3: string, name: string) => string;
  double: string; doubleShort: string;
  hint: string; keys: string; drop: string; next: string; result: string;
  dropping: string; opening: string; openingResult: string;
  round: (n: number) => string; of: string;
  inside: (iso3: string, name: string) => string; close: string; away: (distance: string) => string;
  nearer: (n: number, cost: number) => string;
  doubled: (base: number) => string;
  world: string; mapView: string; zoomIn: string; zoomOut: string;
  mapLabel: (iso3: string, name: string) => string;
  pinAt: (lat: string, lng: string) => string;
  noPin: string;
  heard: (r: PinpointReveal, points: number) => string;
  yourPin: string; border: string;
  closed: string; again: string;
}

export const PIN_TEXT: Localized<PinWords> = {
  en: {
    find: (iso3, name) => `Find ${englishCountry(iso3, name)}`,
    double: "Last pin, counts double", doubleShort: "×2",
    hint: "Set your pin on the map", keys: "Arrow keys move the pin, Enter sets it, plus and minus zoom", drop: "Drop pin", next: "Next country", result: "See result",
    dropping: "Measuring your pin…", opening: "Opening the next country…", openingResult: "Opening your result…",
    round: n => `Pin ${n} of ${ROUNDS}`, of: `of ${formatPlain(MAX, "en")}`,
    inside: (iso3, name) => `Inside ${englishCountry(iso3, name)}`, close: "Right on the border", away: distance => `${distance} away`,
    nearer: (n, cost) => `${n} ${n === 1 ? "country was" : "countries were"} nearer your pin: ${cost} points less.`,
    doubled: base => `${base} × 2 for the last pin`,
    world: "Whole world", mapView: "Map view", zoomIn: "Zoom in", zoomOut: "Zoom out",
    mapLabel: (iso3, name) => `World map without borders or names. Set your pin where ${englishCountry(iso3, name)} is, drag the pin to move it. Arrow keys move it too, Enter sets and drops it, plus and minus zoom.`,
    pinAt: (lat, lng) => `Pin at ${lat}, ${lng}. Drag to adjust, then drop it.`,
    noPin: "No pin yet.",
    heard: (r, points) => `Your pin is ${r.inside ? "inside" : `${km(r.distanceKm, "en")} from`} ${englishCountry(r.iso3, r.name)}. ${points} points.`,
    yourPin: "Your pin", border: "Nearest border",
    closed: "This board could not be opened.", again: "Try again",
  },
  de: {
    find: (iso3, name) => `Finde ${germanCountry(iso3, name, "acc")}`,
    double: "Letzter Pin, zählt doppelt", doubleShort: "×2",
    hint: "Setz deinen Pin auf die Karte", keys: "Pfeiltasten bewegen den Pin, Enter setzt ihn, Plus und Minus zoomen", drop: "Pin setzen", next: "Nächstes Land", result: "Zum Ergebnis",
    dropping: "Dein Pin wird gemessen…", opening: "Das nächste Land kommt…", openingResult: "Dein Ergebnis kommt…",
    round: n => `Pin ${n} von ${ROUNDS}`, of: `von ${formatPlain(MAX, "de")}`,
    inside: (iso3, name) => sentenceStart(germanCountry(iso3, name, "in")), close: "Genau an der Grenze", away: distance => `${distance} daneben`,
    nearer: (n, cost) => `${n === 1 ? "1 Land lag" : `${n} Länder lagen`} näher an deinem Pin: ${cost} Punkte weniger.`,
    doubled: base => `${base} × 2 für den letzten Pin`,
    world: "Ganze Welt", mapView: "Kartenansicht", zoomIn: "Näher ran", zoomOut: "Weiter weg",
    mapLabel: (iso3, name) => `Weltkarte ohne Grenzen und Namen. Setz deinen Pin dorthin, wo du ${germanCountry(iso3, name, "acc")} vermutest, und zieh ihn zurecht. Die Pfeiltasten bewegen ihn auch, Enter setzt ihn, Plus und Minus zoomen.`,
    pinAt: (lat, lng) => `Pin bei ${lat}, ${lng}. Zieh ihn zurecht und setz ihn dann.`,
    noPin: "Noch kein Pin.",
    heard: (r, points) => `${r.inside ? `Dein Pin liegt ${germanCountry(r.iso3, r.name, "in")}.` : `Dein Pin liegt ${km(r.distanceKm, "de")} neben ${germanCountry(r.iso3, r.name, "dat")}.`} ${points} Punkte.`,
    yourPin: "Dein Pin", border: "Nächste Grenze",
    closed: "Dieses Spiel ließ sich nicht öffnen.", again: "Noch einmal versuchen",
  },
};

/** The word of a reveal: inside, on the border, or how far. */
export function verdictWord(r: PinpointReveal, t: PinWords, locale: Locale): string {
  return r.inside ? t.inside(r.iso3, r.name) : r.distanceKm <= 25 ? t.close : t.away(km(r.distanceKm, locale));
}

/** How a round reads in the bar: inside or as good as, off the map, or something between. */
export function pinMark(basePoints: number): "good" | "near" | "miss" {
  return basePoints >= 140 ? "good" : basePoints === 0 ? "miss" : "near";
}
