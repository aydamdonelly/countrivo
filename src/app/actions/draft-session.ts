"use server";

import { randomInt } from "node:crypto";
import { readRunTicket } from "@/server/anonymous-identity";
import { draftSessionModule } from "@/server/draft-module";
import { type DraftCommitAction } from "@/games/country-draft/module";
import { draftReviewView } from "@/lib/game-logic/country-draft/public-view";
import { getTodayDateKey } from "@/lib/daily-seed";
import { getEdition } from "@/server/edition";
import type { Locale } from "@/i18n/locale";
import { commitGameSession, prepareGameSession } from "@/server/game-sessions";

/** One move of a draft. The view that comes back is in the language of the page that sent it; a move that cannot be taken answers in that language too (game-sessions.ts). */
export async function commitDraftSession(input: { sessionToken: string; revision: number; action: DraftCommitAction; locale?: Locale }) {
  const ticket = readRunTicket(input.sessionToken);
  if (!ticket) throw new Error("Invalid session");
  return commitGameSession(await draftSessionModule(ticket.mode, ticket.dateKey, ticket.edition, ticket.practiceCountry),
    (state, locale) => draftReviewView(state, { mode: ticket.mode, dateKey: ticket.dateKey, today: getTodayDateKey() }, locale), input);
}

export async function startDraftPractice(locale?: Locale) {
  const dateKey = getTodayDateKey(), edition = await getEdition();
  return prepareGameSession(await draftSessionModule("practice", dateKey, edition), (state, language) => draftReviewView(state, { mode: "practice", dateKey, today: dateKey }, language),
    { slug: "country-draft", mode: "practice", dateKey, locale, edition, seed: randomInt(0, 2147483647), startedAt: new Date().toISOString() });
}
