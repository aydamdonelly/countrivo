/*
 * What a browser may know about a party room. Everything here is made by the server for one player:
 * no seed, no answer key, no question beyond the one on that player's screen, no device id.
 */
import type { PartyKind } from "./games";

/** The question on screen, in the reader's language. Which option is right is not in it. */
export type PartyQuestionView =
  | { kind: "flags"; src: string; options: readonly string[] }
  | { kind: "higher"; stat: string; left: { name: string; iso2: string; value: string }; right: { name: string; iso2: string }; options: readonly string[] }
  | { kind: "capitals"; country: string; iso2: string; options: readonly string[] };

/** The question a player just got wrong, shown while they wait: now the right option may be told. */
export interface PartyRevealView {
  question: PartyQuestionView;
  picked: number;
  correct: number;
  /** `That is Peru`, `Chile: 19.5 million`. */
  line: string;
  /** Higher or Lower: the number that was asked for. */
  value?: string;
}

/** The best thing a player did in a round. */
export type PartyMoment =
  | { kind: "clean"; n: number }
  | { kind: "streak"; n: number }
  | { kind: "fast"; ms: number; what: string | null };

export interface PartyPlayerView {
  id: number;
  /** Null is a guest without a name. */
  name: string | null;
  iso2: string | null;
  host: boolean;
  /** False for somebody who came in during the race and plays from the next round. */
  playing: boolean;
  /** Questions answered in this round, right or wrong. */
  position: number;
  correct: number;
  wrong: number;
  /** Server time of the last right answer: among equals the earlier one is ahead. */
  reachedAt: number | null;
  wins: number;
  points: number;
  rounds: number;
  /** Not heard from for a while (closed laptop, locked phone). */
  away: boolean;
  /** Only once the round is over. */
  moment: PartyMoment | null;
}

export interface PartyView {
  code: string;
  game: PartyKind;
  status: "lobby" | "running" | "finished";
  round: number;
  seconds: number;
  lockMs: number;
  total: number;
  /** Server time of this answer, epoch ms. The browser sets its clock by it. */
  now: number;
  startsAt: number | null;
  endsAt: number | null;
  expiresAt: number;
  meId: number;
  lockedUntil: number | null;
  players: readonly PartyPlayerView[];
  winnerId: number | null;
  question: PartyQuestionView | null;
  reveal: PartyRevealView | null;
}

/** A room seen from outside: enough to decide to come in. */
interface PartyDoor {
  code: string;
  game: PartyKind;
  status: "lobby" | "running" | "finished";
  count: number;
  host: string | null;
}

export type PartyError =
  | "not_found" | "over" | "removed" | "left" | "full" | "rate_limited" | "name_letters" | "name_other"
  | "not_host" | "stale" | "code" | "offline";

export type PartyReply = { ok: true; view: PartyView } | { ok: false; error: PartyError };
export type PartyEntry = { ok: true; code: string; guest: boolean } | { ok: false; error: PartyError };
export type PartyLook = { kind: "room"; view: PartyView } | { kind: "door"; door: PartyDoor } | { kind: "error"; error: PartyError };
