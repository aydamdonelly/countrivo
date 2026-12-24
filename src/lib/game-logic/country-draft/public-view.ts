import { countryAt, figureAt, nextRound, scoreState } from "./engine";
import { bestLine, bonusesOf, bonusTotalOf, fameOf, figureFit, whyLine, whySource } from "./scoring";
import { safeCareerLine, spokenCareerLine } from "./career-ratings";
import { personName, personNote, personRole, whyLineDe } from "./german";
import { draftCountrySlug, draftHomelandTotals } from "@/lib/data/draft";
import { countryName } from "@/i18n/countries";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locale";
import type { DraftBonuses, DraftFigure, DraftPhase, DraftPick, DraftState, SeatIdx } from "./types";
import { seatIndex } from "./types";

/*
 * Everything a browser gets to know of a draft. Texts are in the reader's language: the name in its usual
 * form, the role, the note, the sentence why a seat scored, the country. Region names stay as the data spells
 * them and are looked up by the page, which knows its language.
 */
export interface DraftPersonView {
  /** In the reader's language: `Friedrich der Große`. */
  name: string;
  slug: string;
  portrait: boolean;
  /** What they were in one or two words: `General`, `Sängerin`. Says what somebody did, never which job fits. */
  role: string;
  born: number | null;
  died: number | null;
  activeFrom: number | null;
  activeUntil: number | null;
  era: DraftFigure["era"];
}
export interface DraftCountryView { iso3: string; iso2: string; slug: string; name: string; region: string; }
export interface DraftAppointmentView {
  round: number;
  seat: SeatIdx;
  person: DraftPersonView;
  country: DraftCountryView;
  fit: number;
  fame: number;
  points: number;
  /** What they were, as one sentence without its full stop: only a seated person carries it. */
  note: string;
  why: string;
  source: string;
  /**
   * Only for a committed appointment: the job that was free when this person was seated and
   * fits them better, so a low pick explains itself. Never another person's fit.
   */
  better?: { seat: SeatIdx; fit: number };
}
export interface DraftPassedPerson {
  name: string;
  slug: string;
  portrait: boolean;
  role: string;
  best: { seat: SeatIdx; fit: number; fame: number; points: number; why: string; source: string } | null;
}
export interface DraftReviewRound {
  round: number;
  country: DraftCountryView;
  seatedName: string;
  passedPeople: readonly DraftPassedPerson[];
  unopenedCountries: readonly DraftCountryView[];
}
export interface DraftReview {
  unlocked: boolean;
  rounds: readonly DraftReviewRound[];
  optimal: { score: number; gap: number; seats: readonly DraftAppointmentView[]; bonuses: DraftBonuses; bonusTotal: number } | null;
}
export interface DraftView {
  round: number;
  phase: DraftPhase;
  country: DraftCountryView | null;
  countries: readonly DraftCountryView[];
  people: readonly DraftPersonView[];
  seats: readonly (DraftAppointmentView | null)[];
  score: number;
  fitTotal: number;
  fameTotal: number;
  bonusTotal: number;
  bonuses: DraftBonuses;
  regions: readonly string[];
  early: boolean;
  recent: boolean;
  lastSeat: SeatIdx | null;
  geography: { population: number; area: number; areaPercent: number };
  review: DraftReview | null;
  /** Only the next country's names, never its unopened people or their points. */
  nextView?: DraftView;
  /** The best single seat of yesterday's board, for the line under the first three countries. Added by the page, never by a move. */
  yesterday?: DraftBestSeat | null;
}
/** One seat told as a moment: who, where, how many points. */
export interface DraftBestSeat { name: string; seat: SeatIdx; points: number }

function publicPerson(person: DraftFigure, locale: Locale): DraftPersonView {
  return { name: personName(person, locale), slug: person.slug, portrait: person.portrait, role: personRole(person, locale), born: person.born, died: person.died, activeFrom: person.activeFrom, activeUntil: person.activeUntil, era: person.era };
}

/** Why a seat scored what it scored. English says the sourced career line, worded by its fit, the way a person would; German says what the person was and how that meets the job. */
function why(person: DraftFigure, seat: SeatIdx, fit: number, locale: Locale): string {
  return locale === "de" ? whyLineDe(person, seat, fit) : spokenCareerLine(safeCareerLine(whyLine(person, seat, fit), seat, fit), seat, fit);
}

function appointmentView(state: DraftState, pick: DraftPick, locale: Locale): DraftAppointmentView {
  const selectedCountry = countryAt(state.board, pick);
  const person = figureAt(state.board, pick);
  const view: DraftAppointmentView = { round: pick.round, seat: pick.seat, person: publicPerson(person, locale), country: { iso3: selectedCountry.iso3, iso2: selectedCountry.iso2, slug: draftCountrySlug(selectedCountry.iso3), name: countryName(locale, selectedCountry.iso3, selectedCountry.name), region: selectedCountry.region }, fit: pick.fit, fame: pick.standingPoints, points: pick.points, note: personNote(person, locale), why: why(person, pick.seat, pick.fit, locale), source: whySource(person, pick.seat) };
  const better = betterOpenSeat(state, pick, person);
  if (better) view.better = better;
  return view;
}

/** The free job at the time of this appointment that fits this person best, when it beats the job chosen. */
function betterOpenSeat(state: DraftState, pick: DraftPick, person: DraftFigure): { seat: SeatIdx; fit: number } | undefined {
  const taken = new Set(state.seats.flatMap((other) => other && other.round < pick.round ? [other.seat] : []));
  let best: { seat: SeatIdx; fit: number } | undefined;
  for (let index = 0; index < 5; index += 1) {
    const seat = seatIndex(index);
    if (seat === null || taken.has(seat) || seat === pick.seat) continue;
    const fit = figureFit(person, seat);
    if (fit > pick.fit && (!best || fit > best.fit)) best = { seat, fit };
  }
  return best;
}

function reviewOf(state: DraftState, unlocked: boolean, locale: Locale): DraftReview | null {
  if (state.phase !== "done") return null;
  const rounds = state.seats.flatMap((pick) => {
    if (!pick) return [];
    const round = state.board.rounds[pick.round];
    const country = round.countries[pick.countryIdx];
    const countryView = (item: typeof country): DraftCountryView => ({ iso3: item.iso3, iso2: item.iso2, slug: draftCountrySlug(item.iso3), name: countryName(locale, item.iso3, item.name), region: item.region });
    return [{ round: pick.round, country: countryView(country), seatedName: personName(country.pool[pick.poolIdx], locale),
      unopenedCountries: round.countries.filter((_, index) => index !== pick.countryIdx).map(countryView),
      passedPeople: country.pool.filter((_, index) => index !== pick.poolIdx).map((person): DraftPassedPerson => {
        let best: DraftPassedPerson["best"] = null;
        if (unlocked) for (let index = 0; index < 5; index += 1) {
          const seat = seatIndex(index);
          if (seat === null) continue;
          const fit = figureFit(person, seat), fame = fameOf(person);
          if (!best || fit + fame > best.points) best = { seat, fit, fame, points: fit + fame, why: why(person, seat, fit, locale), source: whySource(person, seat) };
        }
        return { name: personName(person, locale), slug: person.slug, portrait: person.portrait, role: personRole(person, locale), best };
      }) }];
  }).sort((left, right) => left.round - right.round);
  const best = unlocked ? bestLine(state.board.rounds) : null;
  const bonuses = best ? bonusesOf(best.picks) : null;
  return { unlocked, rounds, optimal: best && bonuses ? { score: best.score, gap: best.score - scoreState(state).score,
    seats: best.picks.map((pick) => appointmentView(state, pick, locale)), bonuses, bonusTotal: bonusTotalOf(bonuses) } : null };
}

/** Context is supplied by the server, never an action argument or browser-controlled flag. */
export function draftReviewView(state: DraftState, context: { mode: "daily" | "practice"; dateKey: string; today: string }, locale: Locale = DEFAULT_LOCALE): DraftView {
  return draftView(state, context.mode === "practice" || context.dateKey < context.today, true, locale);
}

/** Whitelist instead of deleting fields: unopened people and uncommitted values never cross RSC. */
export function draftView(state: DraftState, reviewUnlocked = false, preview = true, locale: Locale = DEFAULT_LOCALE): DraftView {
  const round = state.board.rounds[state.round];
  const country = state.country === null ? null : round?.countries[state.country];
  const scored = scoreState(state);
  const seats = state.seats.map((pick) => pick ? appointmentView(state, pick, locale) : null);
  const view: DraftView = {
    round: state.round, phase: state.phase,
    country: country ? { iso3: country.iso3, iso2: country.iso2, slug: draftCountrySlug(country.iso3), name: countryName(locale, country.iso3, country.name), region: country.region } : null,
    countries: state.phase === "country" ? round.countries.map((c) => ({ iso3: c.iso3, iso2: c.iso2, slug: draftCountrySlug(c.iso3), name: countryName(locale, c.iso3, c.name), region: c.region })) : [],
    people: country && state.phase !== "done" ? country.pool.map((person) => publicPerson(person, locale)) : [],
    seats, score: scored.score, fitTotal: scored.fitTotal, fameTotal: scored.standingTotal, bonusTotal: scored.bonusTotal, bonuses: scored.bonuses,
    regions: [...new Set(seats.flatMap((seat) => seat ? [seat.country.region] : []))],
    early: seats.some((seat) => seat?.person.era === "early"), recent: seats.some((seat) => seat?.person.era === "recent"), lastSeat: state.lastSeat,
    geography: draftHomelandTotals(seats.flatMap((seat) => seat ? [seat.country.iso3] : [])),
    review: reviewOf(state, reviewUnlocked, locale),
  };
  if (preview && state.phase === "seated" && state.round < 4) {
    view.nextView = draftView(nextRound(state), reviewUnlocked, false, locale);
  }
  return view;
}
