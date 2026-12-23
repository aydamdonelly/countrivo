/*
 * The only shape of a Size Up board that leaves the server. Data-free (rules only), so the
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
 */
import { ROUND_WEIGHTS, factLine, type SizeUpOutline, type SizeUpPhase, type SizeUpState } from "./rules";

export interface SizeUpReferenceView {
  name: string;
  called: string;
  /** Lower case, for the flag. */
  iso2: string;
  /** Official area in km²: printed under the name, the scale the player works from. */
  area: number;
  outline: SizeUpOutline;
}

export interface SizeUpTargetView {
  name: string;
  called: string;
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
  reference: { name: string; called: string; iso2: string; area: number };
  target: { name: string; called: string; iso2: string; slug: string; area: number };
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
}

export function sizeUpView(state: SizeUpState): SizeUpView {
  const history: SizeUpHistoryRow[] = [];
  state.rounds.forEach((round, i) => {
    if (round.guess === null || round.points === null) return;
    history.push({
      reference: { name: round.reference.name, called: round.reference.called, iso2: round.reference.iso2, area: round.reference.area },
      target: { name: round.target.name, called: round.target.called, iso2: round.target.iso2, slug: round.target.slug, area: round.target.area },
      guess: round.guess,
      points: round.points,
      weight: ROUND_WEIGHTS[i] ?? 1,
      fact: factLine(round.reference, round.target),
    });
  });
  const live = state.phase === "results" ? undefined : state.rounds[state.current];
  if (!live) return { phase: state.phase, total: state.total, round: null, history };
  const locked = live.guess !== null && live.points !== null;
  return {
    phase: state.phase,
    total: state.total,
    round: {
      index: state.current,
      total: state.rounds.length,
      doubled: (ROUND_WEIGHTS[state.current] ?? 1) > 1,
      reference: {
        name: live.reference.name,
        called: live.reference.called,
        iso2: live.reference.iso2,
        area: live.reference.area,
        outline: { d: live.reference.outline.d, w: live.reference.outline.w, h: live.reference.outline.h },
      },
      target: {
        name: live.target.name,
        called: live.target.called,
        iso2: live.target.iso2,
        outline: { d: live.target.outline.d, w: live.target.outline.w, h: live.target.outline.h },
      },
      guess: locked ? live.guess : null,
      points: locked ? live.points : null,
      truth: locked ? { area: live.target.area, slug: live.target.slug, fact: factLine(live.reference, live.target) } : null,
    },
    history,
  };
}
