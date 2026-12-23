"use server";

/*
 * The server actions of the two estimation games. A move is `{ sessionToken, revision, action }`;
 * the reply is the sanitized view at the committed revision (src/games/estimate-views.ts,
 * EstimateResponse). The module is rebuilt from the ticket at every commit, because a practice
 * board is not stored: it is dealt again from the ticket's seed with the same exclude set.
 */
import { getTodayDateKey } from "@/lib/daily-seed";
import type { MixerAction } from "@/games/flag-mixer/codec";
import type { SizeUpAction } from "@/games/size-up/codec";
import { readRunTicket } from "@/server/anonymous-identity";
import { getEdition } from "@/server/edition";
import { flagMixerSessionModule, flagMixerSessionView, sizeUpSessionModule, sizeUpSessionView } from "@/server/estimate-sessions";
import { commitGameSession, prepareGameSession } from "@/server/game-sessions";
import { practiceSeedFor } from "@/server/practice-seeds";
import type { EstimateResponse } from "@/games/estimate-views";
import type { MixerView } from "@/lib/game-logic/flag-mixer/view";
import type { SizeUpView } from "@/lib/game-logic/size-up/view";

/**
 * The test commitGameSession makes before it answers "This daily board has closed.", repeated
 * here so the reply can say so in a field instead of in its wording. Not exported: a
 * "use server" file exports actions only.
 */
async function closedDay(ticket: { mode: string; dateKey: string; edition: string }): Promise<boolean> {
  return ticket.mode === "daily" && (ticket.dateKey !== getTodayDateKey() || ticket.edition !== await getEdition());
}

/**
 * The session layer restarts a practice board whose content changed since its ticket was sealed, and deals the
 * fresh one for the day in that ticket. Practice leaves out the countries of that day's daily board, so a ticket
 * of yesterday would get a board that may hold one of today's. A restart therefore answers with the board
 * "One more" deals: today's date and edition, today's daily countries left out. It stays a restart
 * (`reset`, its line, `success: false`); only the board and its ticket are the fresh ones.
 */
async function restartedToday<V>(reply: EstimateResponse<V>, ticket: { mode: string; archived?: boolean }, start: () => Promise<EstimateResponse<V>>): Promise<EstimateResponse<V>> {
  if (!reply.reset || ticket.mode !== "practice" || ticket.archived) return reply;
  const fresh = await start();
  return { ...reply, view: fresh.view, sessionToken: fresh.sessionToken, revision: fresh.revision };
}

/** A request is typed by the caller, not by the wire: the ticket of a well-formed one, or nothing. */
function ticketOf(input: { sessionToken: string; revision: number } | null | undefined, slug: string) {
  if (!input || typeof input.sessionToken !== "string" || !Number.isSafeInteger(input.revision) || input.revision < 0) return null;
  const ticket = readRunTicket(input.sessionToken);
  return ticket && ticket.slug === slug ? ticket : null;
}

export async function commitFlagMixerSession(input: { sessionToken: string; revision: number; action: MixerAction }): Promise<EstimateResponse<MixerView>> {
  const ticket = ticketOf(input, "flag-mixer");
  if (!ticket) throw new Error("Invalid session");
  const reply = await restartedToday(await commitGameSession(await flagMixerSessionModule(ticket.mode, ticket.dateKey, ticket.edition, ticket.archived), flagMixerSessionView, input), ticket, startFlagMixerPractice);
  return !reply.success && await closedDay(ticket) ? { ...reply, closed: true } : reply;
}

export async function startFlagMixerPractice(): Promise<EstimateResponse<MixerView>> {
  const dateKey = getTodayDateKey(), edition = await getEdition();
  return prepareGameSession(await flagMixerSessionModule("practice", dateKey, edition), flagMixerSessionView,
    { slug: "flag-mixer", mode: "practice", dateKey, edition, seed: await practiceSeedFor("flag-mixer", dateKey, edition), startedAt: new Date().toISOString() });
}

export async function commitSizeUpSession(input: { sessionToken: string; revision: number; action: SizeUpAction }): Promise<EstimateResponse<SizeUpView>> {
  const ticket = ticketOf(input, "size-up");
  if (!ticket) throw new Error("Invalid session");
  const reply = await restartedToday(await commitGameSession(await sizeUpSessionModule(ticket.mode, ticket.dateKey, ticket.edition, ticket.archived), sizeUpSessionView, input), ticket, startSizeUpPractice);
  return !reply.success && await closedDay(ticket) ? { ...reply, closed: true } : reply;
}

export async function startSizeUpPractice(): Promise<EstimateResponse<SizeUpView>> {
  const dateKey = getTodayDateKey(), edition = await getEdition();
  return prepareGameSession(await sizeUpSessionModule("practice", dateKey, edition), sizeUpSessionView,
    { slug: "size-up", mode: "practice", dateKey, edition, seed: await practiceSeedFor("size-up", dateKey, edition), startedAt: new Date().toISOString() });
}
