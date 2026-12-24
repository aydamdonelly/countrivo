/*
 * What a result did to the day, in one sentence: the points before and after, who fell behind, the place
 * across all nine games. Points and places move until midnight, so the sentence tells what is, never what
 * will be. Pure; scripts/check-day-table.ts reads it in both languages.
 */
import { joinAnd } from "@/i18n/format";
import type { Locale, Localized } from "@/i18n/locale";
import { placeTells } from "@/lib/day-table";
import type { DayGoal, DayView } from "@/types/day";
import { numberWord, ordinal } from "@/ui/result-format";

interface Words {
  /** After the first figure of the day: `68 points for the day, by your place on each board.` */
  points: (points: number) => string;
  /** Where the points come from; the words are the way to the explanation on the leaderboard page. */
  source: string;
  /** The same after `14 → 68`, where two figures leave less room: unit and source in one. */
  sum: string;
  /** A game that brought nothing: no source to tell. */
  none: (points: number) => string;
  first: (place: string, of: number) => string;
  left: (games: number) => string;
  passed: (names: string, place: string, of: number) => string;
  passedOnly: (names: string) => string;
  still: (place: string, of: number) => string;
  lead: (of: number) => string;
  alone: string;
  guests: (count: number) => string;
  others: (count: number) => string;
  more: (count: number) => string;
  to: (points: number, rank: number) => string;
  behind: (points: number, name: string) => string;
}

const TEXT: Localized<Words> = {
  en: {
    points: points => points === 1 ? "point for the day" : "points for the day", source: "by your place on each board", sum: "points by place",
    none: points => points ? `${points === 1 ? "point" : "points"} for the day, none from this game.` : "points from this game.",
    first: (place, of) => `You are ${place} of ${of} overall so far.`,
    left: games => games === 1 ? "One game left to climb." : `${capital(numberWord(games, "en") ?? String(games))} games left to climb.`,
    passed: (names, place, of) => `You passed ${names}: ${place} of ${of} overall.`, passedOnly: names => `You passed ${names}.`,
    still: (place, of) => `Still ${place} of ${of} overall.`,
    lead: of => `You lead all ${of} players today.`,
    alone: "You are the first on today’s table.",
    guests: count => count === 1 ? "one guest" : `${count} guests`,
    others: count => count === 1 ? "one player" : `${count} players`,
    more: count => count === 1 ? "one more" : `${count} more`,
    to: (points, rank) => `${points} ${points === 1 ? "point" : "points"} to ${ordinal(rank, "en")} place`,
    behind: (points, name) => `${points} ${points === 1 ? "point" : "points"} behind ${name}`,
  },
  de: {
    points: points => points === 1 ? "Punkt für den Tag" : "Punkte für den Tag", source: "je nach Platz in jedem Spiel", sum: "Punkte nach Platz",
    none: points => points ? `${points === 1 ? "Punkt" : "Punkte"} für den Tag, keiner aus diesem Spiel.` : "Punkte aus diesem Spiel.",
    first: (place, of) => `Insgesamt bist du bisher ${place} von ${of}.`,
    left: games => games === 1 ? "Noch ein Spiel zum Aufholen." : `Noch ${numberWord(games, "de") ?? String(games)} Spiele zum Aufholen.`,
    passed: (names, place, of) => `Du hast ${names} überholt: insgesamt ${place} von ${of}.`, passedOnly: names => `Du hast ${names} überholt.`,
    still: (place, of) => `Insgesamt weiter ${place} von ${of}.`,
    lead: of => `Du führst heute vor allen ${of}.`,
    alone: "Du bist heute zuerst auf der Liste.",
    guests: count => count === 1 ? "einen Gast" : `${count} Gäste`,
    others: count => count === 1 ? "eine Person" : `${count} Leute`,
    more: count => count === 1 ? "noch jemanden" : `${count} weitere`,
    to: (points, rank) => `Noch ${points} bis Platz ${rank}`,
    behind: (points, name) => `${points} ${points === 1 ? "Punkt" : "Punkte"} hinter ${name}`,
  },
};

const capital = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

/** Where the leaderboard page explains how the points of a day are made. */
export const POINTS_HREF = "/leaderboard#points";

export interface DayRise {
  /** The points before this game; null when it was the first one today. */
  before: number | null;
  after: number;
  /**
   * Goes on from the figure on its left: "68 points for the day, by your place on each board. Eight games left to
   * climb." or "14 → 68 points by place. You passed Kofi: 5th of 17 overall." `source` is the part that links to the
   * explanation; a game that brought nothing has none.
   */
  lead: string;
  source: string | null;
  tail: string;
  /** The whole sentence after the figures, for a reader of plain text. */
  text: string;
}

/** Letters the line has with its figures: two lines of a 360 px phone. Who was passed is told as far as that reaches. */
const LINE_ROOM = 88;

/** Who was passed: up to `most` names, the rest as a number. */
function passedNames(climb: NonNullable<DayView["climb"]>, most: number, t: Words, locale: Locale): string {
  const named = climb.passed.flatMap(player => player.name ? [player.name] : []), kept = named.slice(0, most);
  const rest = climb.passedCount - kept.length;
  if (!kept.length) return named.length ? t.others(rest) : t.guests(rest);
  return joinAnd(rest ? [...kept, t.more(rest)] : kept, locale);
}

export function dayRise(day: DayView | null | undefined, locale: Locale): DayRise | null {
  const climb = day?.climb;
  if (!day?.available || !climb || climb.rank === null) return null;
  const t = TEXT[locale], of = day.you.of, place = ordinal(climb.rank, locale);
  const before = climb.from === null ? null : climb.before;
  const left = Object.keys(day.games).length - day.you.games.length;
  const said = (lead: string, source: string | null, tail: string): string => `${lead}${source ? `${lead ? ", " : ""}${source}.` : ""} ${tail}`.trim();
  const told = (shown: number | null, lead: string, source: string | null, tail: string): DayRise =>
    ({ before: shown, after: climb.after, lead, source, tail, text: said(lead, source, tail) });
  // One or two games against other people's nine: the points and what is open, not a place at the bottom.
  const tells = placeTells(day.you) || left <= 0 && climb.after > 0;
  // A game that brought nothing says so, and what is still open; the place moves with the next one.
  if (!climb.gained) return told(null, t.none(climb.after), null, left > 0 ? t.left(left) : tells ? t.still(place, of) : "");
  // The first figure of the day has the room to say it in full; after two figures unit and source are one.
  const [lead, source] = before === null ? [t.points(climb.after), t.source] : ["", t.sum];
  if (of <= 1) return told(before, lead, source, t.alone);
  if (climb.rank === 1 && before !== null) return told(before, lead, source, t.lead(of));
  if (before === null) return told(before, lead, source, tells ? t.first(place, of) : t.left(left));
  if (!climb.passedCount) return told(before, lead, source, tells ? t.still(place, of) : t.left(left));
  // Whoever was passed is the news; what is open stands on the next game right below.
  const tail = (most: number): string => { const names = passedNames(climb, most, t, locale); return tells ? t.passed(names, place, of) : t.passedOnly(names); };
  const figures = `${before} → ${climb.after} `.length;
  const most = [3, 2, 1].find(count => figures + said(lead, source, tail(count)).length <= LINE_ROOM) ?? 0;
  return told(before, lead, source, tail(most));
}

/** The distance to the next one ahead on the day's table, as it stands. */
export function gapAhead(goal: DayGoal | undefined, locale: Locale): string | null {
  if (!goal) return null;
  const t = TEXT[locale], points = goal.gain - 1;
  // So many points make you level with that place; one more and it is yours alone.
  return goal.name ? t.behind(points, goal.name) : t.to(points, goal.rank);
}
