import type { ResultStory } from "@/features/play/shell/types";
import { PlaceStory } from "@/games/_shared/map-defs";
import type { HostProps } from "@/games/types";
import { englishCountry } from "@/i18n/english";
import { percent } from "@/i18n/format";
import { germanCountry, isPluralCountry } from "@/i18n/german";
import type { Locale, Localized } from "@/i18n/locale";
import type { GeoGuess, GeoWordleView } from "@/lib/game-logic/geo-wordle/engine";
import { buildGeoWordleShareText } from "@/lib/share/geo-wordle";
import type { DayView } from "@/types/day";
import { Flag } from "@/ui/flag";
import { AnswerMap } from "./map";
import { GeoBonus, GeoReview, HeatKey } from "./result";
import { MAX_ROWS, closestGuess, km } from "./text";

interface Words {
  inN: (name: string, n: number) => string;
  short: (distance: string) => string; border: string;
  first: string; outline: string;
  before: (closest: GeoGuess) => string;
  itWas: (iso3: string, name: string) => string;
  closest: (name: string) => string;
  found: (solved: number, players: number) => string;
  title: string; count: (used: number) => string;
  map: (name: string, guesses: number) => string;
  source: string;
}

const TEXT: Localized<Words> = {
  en: {
    inN: (name, n) => n === 1 ? `${name} in one` : `${name} in ${n}`,
    short: distance => `${distance} short`, border: "One border short",
    first: "The first guess. It does not get better than that.", outline: "With the outline, which took one of the six.",
    before: g => g.sharedBorder ? `Before that you were next door, in ${englishCountry(g.iso3, g.name)}.` : `Before that your closest was ${englishCountry(g.iso3, g.name)}, ${km(g.distanceKm, "en")} away.`,
    itWas: (iso3, name) => `It was ${englishCountry(iso3, name)}.`, closest: name => `Closest: ${name}.`,
    found: (solved, players) => solved === 0 ? "Nobody has found it yet today." : players < 20 ? `${solved} of ${players} found it today.` : `${percent((solved / players) * 100, "en")} found it today.`,
    title: "Your guesses", count: used => `${used} of ${MAX_ROWS}`,
    map: (name, guesses) => `Map: ${name} in ink, your ${guesses === 1 ? "guess" : `${guesses} guesses`} in the colour of their distance, a line from each to ${name}.`,
    source: "Source",
  },
  de: {
    inN: (name, n) => n === 1 ? `${name} beim ersten Versuch` : `${name} in ${n}`,
    short: distance => `${distance} daneben`, border: "Eine Grenze daneben",
    first: "Der erste Versuch. Besser geht es nicht.", outline: "Mit dem Umriss, der einen der sechs Versuche gekostet hat.",
    before: g => g.sharedBorder ? `Davor warst du schon nebenan, ${germanCountry(g.iso3, g.name, "in")}.` : `Davor warst du mit ${g.name} am nächsten dran, ${km(g.distanceKm, "de")}.`,
    itWas: (iso3, name) => `${isPluralCountry(iso3) ? "Es waren" : "Es war"} ${germanCountry(iso3, name, "nom")}.`, closest: name => `Am nächsten: ${name}.`,
    found: (solved, players) => solved === 0 ? "Heute hat es noch niemand gefunden." : players < 20 ? `${solved} von ${players} haben es heute gefunden.` : `${percent((solved / players) * 100, "de")} haben es heute gefunden.`,
    title: "Deine Versuche", count: used => `${used} von ${MAX_ROWS}`,
    map: (name, guesses) => `Karte: ${name} in Schwarz, ${guesses === 1 ? "dein Versuch" : `deine ${guesses} Versuche`} in der Farbe der Entfernung, von jedem eine Linie zum Ziel.`,
    source: "Quelle",
  },
};

/** How many of today's players found the country, from the board every page already carries. Null until three have played. */
function solvers(day: DayView | null | undefined): { solved: number; players: number } | null {
  const board = day?.board;
  if (!day?.available || !board || board.slug !== "geo-wordle" || board.players < 3) return null;
  const sorts = board.sorts ?? board.rows.map(row => row.sort);
  // Without every result the count would be a guess.
  if (sorts.length !== board.players) return null;
  return { solved: sorts.filter(sort => sort > 0).length, players: board.players };
}

/**
 * A found country is told as the guess it took ("Paraguay in 4"); a lost day as the distance of the closest
 * guess ("403 km short"), with the country it was and how the day went for everybody: a hard day is not a
 * bad player.
 */
export function geoWordleStory(view: GeoWordleView, host: HostProps, locale: Locale, day: DayView | null | undefined): ResultStory {
  const t = TEXT[locale], answer = view.answer, won = view.phase === "won";
  const used = view.guesses.length + (view.clueAt === null ? 0 : 1);
  const closest = closestGuess(view.guesses);
  const name = answer?.name ?? "";
  const today = host.mode === "daily" ? solvers(day) : null;
  const headline = won ? t.inN(name, used) : !closest ? name : closest.sharedBorder || closest.distanceKm === 0 ? t.border : t.short(km(closest.distanceKm, locale));
  const line = won
    ? used === 1 ? t.first : [view.clueAt !== null ? t.outline : null, closest ? t.before(closest) : null].filter(Boolean).join(" ")
    : [answer ? t.itWas(answer.iso3, name) : null, closest ? t.closest(closest.name) : null, today ? t.found(today.solved, today.players) : null].filter(Boolean).join(" ");
  return {
    headline, line, won, full: won && used === 1,
    mark: answer ? <Flag iso2={answer.iso2} size="s" alt="" eager /> : undefined,
    picture: <figure className="gw-picture"><AnswerMap view={view} label={t.map(name, view.guesses.length)} /><HeatKey /></figure>,
    story: answer?.story ? <PlaceStory kicker={name} text={answer.story.text} source={{ label: answer.story.label, url: answer.story.url }} sourceWord={t.source} /> : undefined,
    review: { title: t.title, count: t.count(won ? used : MAX_ROWS), body: <GeoReview view={view} /> },
    more: <GeoBonus key={answer?.iso3} view={view} />,
    share: buildGeoWordleShareText({ won, guesses: view.guesses, clueAt: view.clueAt, practice: host.mode === "practice" }, host.dateKey, locale),
  };
}
