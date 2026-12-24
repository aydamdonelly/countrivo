/*
 * The only shape of a Size Up board that leaves the server. Data-free (the rules and the words), so the
 * board, the review rows and the no-script form can import its types without the areas or
 * the outlines of the pool.
 *
 * Before a round is locked the view holds nothing of the size to find: `truth`, `guess` and
 * `points` are null, and the target is its name, its flag code and its outline in normalised
 * units. Every outline covers OUTLINE_UNITS squared, whatever the country, so the two shapes
 * share no scale: drawn at equal units they have equal area. The target's area, its page slug
 * and the fact line arrive with the lock. No iso3, no `u`, no km box, no seed and no later
 * round are ever in it, and the opening step is the constant START_STEP.
 * scripts/check-estimate-sessions.ts holds every field to this list.
 *
 * A view is made for one reader: the names and the fact line are in that reader's language, with the forms a
 * sentence needs (words.ts, PlaceWords). The state it is made from keeps the English names it was dealt with.
 * A finished board also carries the two outlines of its best pair, for the picture of the result.
 */
import type { Locale } from "@/i18n/locale";
import { ROUND_WEIGHTS, type SizeUpCountry, type SizeUpOutline, type SizeUpPhase, type SizeUpState } from "./rules";
import { factText, placeWords, type PlaceWords } from "./words";

/** The name of a country in the reader's language: `(iso3, the name the board was dealt with) => name`. */
export type NameOf = (iso3: string, dealt: string) => string;

export interface SizeUpReferenceView extends PlaceWords {
  /** Lower case, for the flag. */
  iso2: string;
  /** Official area in km²: printed under the name, the scale the player works from. */
  area: number;
  outline: SizeUpOutline;
}

export interface SizeUpTargetView extends PlaceWords {
  iso2: string;
  /** Normalised: the shape and its proportions, nothing of its size. */
  outline: SizeUpOutline;
}

/** What a lock reveals about the target. */
export interface SizeUpTruthView {
  area: number;
  /** The country page. */
  slug: string;
  fact: string;
}

/** The round on the table, as a renderer may know it. */
export interface SizeUpRoundView {
  index: number;
  /** How many rounds the board has. */
  total: number;
  doubled: boolean;
  reference: SizeUpReferenceView;
  target: SizeUpTargetView;
  /** The locked step; null while sizing. */
  guess: number | null;
  /** Points before doubling; null until the size is locked. */
  points: number | null;
  truth: SizeUpTruthView | null;
}

/** A locked round, for the review rows. */
export interface SizeUpHistoryRow {
  reference: PlaceWords & { iso2: string; area: number };
  target: PlaceWords & { iso2: string; slug: string; area: number };
  /** The locked step. */
  guess: number;
  /** Points before doubling, and the round's weight. */
  points: number;
  weight: number;
  fact: string;
}

export interface SizeUpView {
  phase: SizeUpPhase;
  total: number;
  /** null once the board is done. */
  round: SizeUpRoundView | null;
  /** The locked rounds, in order. During a reveal it already holds the round on screen. */
  history: readonly SizeUpHistoryRow[];
  /** Only on a committed reveal that is not the last: the next pair, unlocked, through this same projector (src/server/estimate-sessions.ts). */
  nextView?: SizeUpView;
  /** Only on a finished board: the outlines of the pair that came closest (the later one of equals), for the picture of the result. */
  picture?: SizeUpPictureView;
}

export interface SizeUpPictureView {
  /** Which row of `history` it draws. */
  row: number;
  reference: SizeUpOutline;
  target: SizeUpOutline;
}

/** The best of the locked rounds: the most points, and of equals the later one. -1 for none. */
export function bestRow(history: readonly { points: number }[]): number {
  return history.reduce((top, row, i) => (top < 0 || row.points >= history[top].points ? i : top), -1);
}

const outlineOf = (shape: SizeUpOutline): SizeUpOutline => ({ d: shape.d, w: shape.w, h: shape.h });

export function sizeUpView(state: SizeUpState, locale: Locale = "en", nameOf: NameOf = (_iso3, dealt) => dealt): SizeUpView {
  const words = (country: SizeUpCountry): PlaceWords => placeWords(locale, country.iso3, nameOf(country.iso3, country.name));
  const fact = (reference: SizeUpCountry, target: SizeUpCountry): string => factText({ ...words(reference), area: reference.area }, { ...words(target), area: target.area }, locale);
  const history: SizeUpHistoryRow[] = [];
  const dealt: { reference: SizeUpCountry; target: SizeUpCountry }[] = [];
  state.rounds.forEach((round, i) => {
    if (round.guess === null || round.points === null) return;
    dealt.push(round);
    history.push({
      reference: { ...words(round.reference), iso2: round.reference.iso2, area: round.reference.area },
      target: { ...words(round.target), iso2: round.target.iso2, slug: round.target.slug, area: round.target.area },
      guess: round.guess,
      points: round.points,
      weight: ROUND_WEIGHTS[i] ?? 1,
      fact: fact(round.reference, round.target),
    });
  });
  const live = state.phase === "results" ? undefined : state.rounds[state.current];
  if (!live) {
    const row = bestRow(history), best = dealt[row];
    return { phase: state.phase, total: state.total, round: null, history, ...(best ? { picture: { row, reference: outlineOf(best.reference.outline), target: outlineOf(best.target.outline) } } : {}) };
  }
  const locked = live.guess !== null && live.points !== null;
  return {
    phase: state.phase,
    total: state.total,
    round: {
      index: state.current,
      total: state.rounds.length,
      doubled: (ROUND_WEIGHTS[state.current] ?? 1) > 1,
      reference: { ...words(live.reference), iso2: live.reference.iso2, area: live.reference.area, outline: outlineOf(live.reference.outline) },
      target: { ...words(live.target), iso2: live.target.iso2, outline: outlineOf(live.target.outline) },
      guess: locked ? live.guess : null,
      points: locked ? live.points : null,
      truth: locked ? { area: live.target.area, slug: live.target.slug, fact: fact(live.reference, live.target) } : null,
    },
    history,
  };
}
