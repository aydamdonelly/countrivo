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
 *
 * A view is made for one reader: the name of the flag's country, the words that lead to it in a
 * sentence (`owner`), the verdict and the sentence on the difference are in that reader's language
 * (words.ts). The state it is made from keeps the English name it was dealt with.
 */
import type { Locale } from "@/i18n/locale";
import { hslToRgb, packRgb, type Hsl, type MixFamily } from "./colour";
import { ROUND_WEIGHTS, differenceParts, targetOf, totalOf, type FlagMixerState, type MixerPhase, type MixerRound } from "./rules";
import { differenceText, flagOwner, verdictText, type FlagOwner } from "./words";

/** The name of a country in the reader's language: `(iso3, the name the board was dealt with) => name`. */
export type NameOf = (iso3: string, dealt: string) => string;

/** The round on the table, as a renderer may know it. */
export interface MixerRoundView {
  index: number;
  /** How many rounds the board has. */
  total: number;
  doubled: boolean;
  name: string;
  /** The country after "the flag": `of France`, `der Schweiz`. */
  owner: FlagOwner;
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
  /** The largest difference in colour words, `A touch too orange`; null until the mix is locked. */
  verdict: string | null;
  difference: string | null;
}

/** A locked round, for the review rows. */
export interface MixerHistoryRow {
  iso2: string;
  name: string;
  owner: FlagOwner;
  family: MixFamily;
  /** The locked mix as the sliders held it. */
  guess: Hsl;
  /** The shade in our flag set, packed. */
  target: number;
  /** Points before doubling, and the round's weight. */
  points: number;
  weight: number;
  verdict: string;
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

export function mixerView(state: FlagMixerState, locale: Locale = "en", nameOf: NameOf = (_iso3, dealt) => dealt): MixerView {
  const named = (round: MixerRound) => { const name = nameOf(round.iso3, round.name); return { name, owner: flagOwner(locale, round.iso3, name) }; };
  const history: MixerHistoryRow[] = [];
  state.rounds.forEach((round, i) => {
    const guess = state.guesses[i];
    const points = state.points[i];
    if (!guess || points === null || points === undefined) return;
    const target = targetOf(round);
    const difference = differenceParts(hslToRgb(guess), target, round.family, points);
    history.push({
      iso2: round.iso2,
      ...named(round),
      family: round.family,
      guess: { h: guess.h, s: guess.s, l: guess.l },
      target: packRgb(target),
      points,
      weight: ROUND_WEIGHTS[i] ?? 1,
      verdict: verdictText(difference, locale),
      difference: differenceText(difference, locale),
    });
  });
  const total = totalOf(state.points);
  const live = state.phase === "results" ? undefined : state.rounds[state.current];
  if (!live) return { phase: state.phase, total, round: null, history };
  const guess = state.guesses[state.current] ?? null;
  const points = state.points[state.current] ?? null;
  const locked = guess !== null && points !== null;
  const target = locked ? targetOf(live) : null;
  const difference = locked && target ? differenceParts(hslToRgb(guess), target, live.family, points) : null;
  return {
    phase: state.phase,
    total,
    round: {
      index: state.current,
      total: state.rounds.length,
      doubled: (ROUND_WEIGHTS[state.current] ?? 1) > 1,
      ...named(live),
      family: live.family,
      art: live.art,
      palette: live.palette.map((colour, i) => (i === live.slot ? -1 : colour)),
      mixSlot: live.slot,
      start: { h: live.start.h, s: live.start.s, l: live.start.l },
      iso2: locked ? live.iso2 : null,
      guess: locked ? { h: guess.h, s: guess.s, l: guess.l } : null,
      target: target ? packRgb(target) : null,
      points: locked ? points : null,
      verdict: difference ? verdictText(difference, locale) : null,
      difference: difference ? differenceText(difference, locale) : null,
    },
    history,
  };
}
