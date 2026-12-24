import "server-only";

/*
 * The server side the two estimation games (Flag Mixer, Size Up) add to the generic session
 * layer: per game one function that picks the module for a ticket and one projector, the only
 * shape of a board that leaves the server. Everything else (the encrypted ticket, the
 * compare-and-swap on the revision, the stale answer, the frozen daily snapshot, the closed
 * day, the archive) is prepareGameSession and commitGameSession of ./game-sessions, unchanged.
 */
import type { GameModule } from "@/games/types";
import { countryName } from "@/i18n/countries";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locale";
import type { Mode } from "@/ui/types";
import { mulberry32 } from "@/lib/seeded-random";
import { gameModule as flagMixer } from "@/games/flag-mixer/module";
import type { MixerAction } from "@/games/flag-mixer/codec";
import { createFlagMixer } from "@/lib/game-logic/flag-mixer/engine";
import { nextRound, type FlagMixerState } from "@/lib/game-logic/flag-mixer/rules";
import { mixerView, type MixerView } from "@/lib/game-logic/flag-mixer/view";
import { gameModule as sizeUp } from "@/games/size-up/module";
import type { SizeUpAction } from "@/games/size-up/codec";
import { createSizeUp } from "@/lib/game-logic/size-up/engine";
import { next as nextPair, type SizeUpState } from "@/lib/game-logic/size-up/rules";
import { sizeUpView, type SizeUpView } from "@/lib/game-logic/size-up/view";
import { dailyBoardSeed } from "./anonymous-identity";
import { frozenBoardState } from "./board-snapshots";

/**
 * True for a practice ticket of either game that was sealed for other content than this build deals. The session
 * layer answers such a ticket with a fresh board, dealt for the day it is asked for. A caller that would ask for
 * the day in the ticket (the play page, when it resumes a run of the form without JavaScript) asks for today
 * instead, so the fresh board leaves out today's daily countries and not those of the ticket's day.
 */
export function outdatedEstimatePractice(ticket: { slug: string; mode: Mode; archived?: boolean; contentVersion?: number }): boolean {
  const version = ticket.slug === "flag-mixer" ? flagMixer.contentVersion : ticket.slug === "size-up" ? sizeUp.contentVersion : undefined;
  return ticket.mode === "practice" && !ticket.archived && version !== undefined && ticket.contentVersion !== version;
}

// --- Flag Mixer ------------------------------------------------------------------------

function roundCodes(value: unknown): string[] | null {
  if (!value || typeof value !== "object" || !("rounds" in value) || !Array.isArray(value.rounds)) return null;
  return value.rounds.flatMap((round: unknown) => (round && typeof round === "object" && "iso3" in round && typeof round.iso3 === "string" ? [round.iso3] : []));
}

/**
 * Today's daily flags, so practice can leave them out. Reads the frozen board; before anyone
 * opened the daily it deals the same board from the day's secret seed and writes nothing.
 */
async function dailyMixerCountries(dateKey: string, edition: string): Promise<ReadonlySet<string>> {
  const frozen = roundCodes(await frozenBoardState<unknown>("flag-mixer", dateKey, edition));
  return new Set(frozen ?? flagMixer.create(dailyBoardSeed("flag-mixer", dateKey, edition), "daily", dateKey).rounds.map((round) => round.iso3));
}

/**
 * The module a Flag Mixer ticket is played with. A daily or an archived board is the base
 * module (the session layer puts the frozen board in place of `create` itself). Practice state
 * is not stored: every commit deals the board again from the ticket's seed, so the practice
 * dealer must be the same function at prepare time and at every commit. Its exclude set is a
 * function of the day and edition in the ticket, which is why callers pass those and nothing
 * of the moment.
 */
export async function flagMixerSessionModule(mode: Mode, dateKey: string, edition: string, archived?: boolean): Promise<GameModule<FlagMixerState, MixerAction>> {
  if (mode === "daily" || archived) return flagMixer;
  const exclude = await dailyMixerCountries(dateKey, edition);
  return { ...flagMixer, create(seed: number) { return createFlagMixer(mulberry32(seed), exclude); } };
}

/** The only shape of a Flag Mixer board that leaves the server, in the language of the reader it is made for. */
export function flagMixerSessionView(state: FlagMixerState, locale: Locale = DEFAULT_LOCALE): MixerView {
  const project = (board: FlagMixerState) => mixerView(board, locale, (iso3, dealt) => countryName(locale, iso3, dealt));
  const view = project(state);
  // A committed reveal also carries the next round, unlocked, through the same projector, so "Next" can show it at once.
  return state.phase === "reveal" && state.current + 1 < state.rounds.length ? { ...view, nextView: project(nextRound(state)) } : view;
}

// --- Size Up ---------------------------------------------------------------------------

function pairCodes(value: unknown): string[] | null {
  if (!value || typeof value !== "object" || !("rounds" in value) || !Array.isArray(value.rounds)) return null;
  const code = (country: unknown): string[] => (country && typeof country === "object" && "iso3" in country && typeof country.iso3 === "string" ? [country.iso3] : []);
  return value.rounds.flatMap((round: unknown) => (round && typeof round === "object" && "reference" in round && "target" in round ? [...code(round.reference), ...code(round.target)] : []));
}

/**
 * The ten countries of today's daily board, the five to size and the five beside them, so
 * practice can leave them out. Frozen board first, else dealt from the day's secret seed
 * without writing.
 */
async function dailySizeUpCountries(dateKey: string, edition: string): Promise<string[]> {
  const frozen = pairCodes(await frozenBoardState<unknown>("size-up", dateKey, edition));
  return frozen ?? sizeUp.create(dailyBoardSeed("size-up", dateKey, edition), "daily", dateKey).rounds.flatMap((round) => [round.reference.iso3, round.target.iso3]);
}

/**
 * The module a Size Up ticket is played with: the base module for a daily or an archived
 * board, and for practice the same dealer with today's ten countries left out. As for Flag
 * Mixer, the practice dealer is a function of the day and edition in the ticket only, because
 * every commit deals the practice board again.
 */
export async function sizeUpSessionModule(mode: Mode, dateKey: string, edition: string, archived?: boolean): Promise<GameModule<SizeUpState, SizeUpAction>> {
  if (mode === "daily" || archived) return sizeUp;
  const exclude = await dailySizeUpCountries(dateKey, edition);
  return { ...sizeUp, create(seed: number) { return createSizeUp(mulberry32(seed), { exclude }); } };
}

/** The only shape of a Size Up board that leaves the server, in the language of the reader it is made for. */
export function sizeUpSessionView(state: SizeUpState, locale: Locale = DEFAULT_LOCALE): SizeUpView {
  const project = (board: SizeUpState) => sizeUpView(board, locale, (iso3, dealt) => countryName(locale, iso3, dealt));
  const view = project(state);
  // A committed reveal also carries the next pair, unlocked, through the same projector: its truth is null and its target has no area.
  return state.phase === "reveal" && state.current + 1 < state.rounds.length ? { ...view, nextView: project(nextPair(state)) } : view;
}
