/*
 * The only shape of a Flag Mixer board that leaves the server. Data-free (rules and colour
 * maths only), so the board, the result rows and the no-script form can import its types and
 * the projector without the flag data.
 *
 * Before a round is locked the view holds nothing of the shade to mix: the palette carries -1
 * at the mix slot in every phase, `target`, `guess`, `points`, `difference` and `iso2` are
 * null, and the opening colour is a function of public inputs (rules.ts, startFor). The
 * country code that addresses the real flag picture arrives with the lock. No iso3, no tier,
 * no seed and no later round are ever in it. scripts/check-estimate-sessions.ts holds every
 * field to this list.
 */
import { hslToRgb, packRgb, type Hsl, type MixFamily } from "./colour";
import { ROUND_WEIGHTS, differenceOf, targetOf, totalOf, type FlagMixerState, type MixerPhase } from "./rules";

/** The round on the table, as a renderer may know it. */
export interface MixerRoundView {
  index: number;
  /** How many rounds the board has. */
  total: number;
  doubled: boolean;
  name: string;
  family: MixFamily;
  /** The flag template; see src/lib/game-logic/flag-mixer/art.ts. */
  art: string;
  /** Packed colours per paint slot; the colour to mix is -1 in every phase. */
  palette: readonly number[];
  mixSlot: number;
  start: Hsl;
  /** Lower case; null until the mix is locked, so no response addresses the real flag picture before. */
  iso2: string | null;
  /** The locked mix; null while mixing. */
  guess: Hsl | null;
  /** The target, packed; null until the mix is locked. */
  target: number | null;
  /** Points before doubling; null until the mix is locked. */
  points: number | null;
  difference: string | null;
}

/** A locked round, for the review rows. */
export interface MixerHistoryRow {
  iso2: string;
  name: string;
  family: MixFamily;
  /** The locked mix as the sliders held it. */
  guess: Hsl;
  /** The shade in our flag set, packed. */
  target: number;
  /** Points before doubling, and the round's weight. */
  points: number;
  weight: number;
  difference: string;
}

export interface MixerView {
  phase: MixerPhase;
  total: number;
  /** null once the board is done. */
  round: MixerRoundView | null;
  /** The locked rounds, in order. During a reveal it already holds the round on screen. */
  history: readonly MixerHistoryRow[];
  /** Only on a committed reveal that is not the last: the next round, unlocked, through this same projector (src/server/estimate-sessions.ts). */
  nextView?: MixerView;
}

export function mixerView(state: FlagMixerState): MixerView {
  const history: MixerHistoryRow[] = [];
  state.rounds.forEach((round, i) => {
    const guess = state.guesses[i];
    const points = state.points[i];
    if (!guess || points === null || points === undefined) return;
    const target = targetOf(round);
    history.push({
      iso2: round.iso2,
      name: round.name,
      family: round.family,
      guess: { h: guess.h, s: guess.s, l: guess.l },
      target: packRgb(target),
      points,
      weight: ROUND_WEIGHTS[i] ?? 1,
      difference: differenceOf(hslToRgb(guess), target, round.family, points),
    });
  });
  const total = totalOf(state.points);
  const live = state.phase === "results" ? undefined : state.rounds[state.current];
  if (!live) return { phase: state.phase, total, round: null, history };
  const guess = state.guesses[state.current] ?? null;
  const points = state.points[state.current] ?? null;
  const locked = guess !== null && points !== null;
  const target = locked ? targetOf(live) : null;
  return {
    phase: state.phase,
    total,
    round: {
      index: state.current,
      total: state.rounds.length,
      doubled: (ROUND_WEIGHTS[state.current] ?? 1) > 1,
      name: live.name,
      family: live.family,
      art: live.art,
      palette: live.palette.map((colour, i) => (i === live.slot ? -1 : colour)),
      mixSlot: live.slot,
      start: { h: live.start.h, s: live.start.s, l: live.start.l },
      iso2: locked ? live.iso2 : null,
      guess: locked ? { h: guess.h, s: guess.s, l: guess.l } : null,
      target: target ? packRgb(target) : null,
      points: locked ? points : null,
      difference: locked && target ? differenceOf(hslToRgb(guess), target, live.family, points) : null,
    },
    history,
  };
}
