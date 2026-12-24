"use server";

/*
 * Party rooms: every call of a browser. Each is one database function (src/server/party.ts); the device
 * cookie says who is asking, never an argument. A poll and an answer give the same thing back, the room
 * as this player may see it, so no second call follows an answer.
 */
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/i18n/locale";
import type { PartyEntry, PartyReply } from "@/lib/party/types";
import { answerParty, choosePartyGame, joinParty, leaveParty, openParty, startParty, syncParty } from "@/server/party";

const localeOf = (value: unknown): Locale => (isLocale(value) ? value : DEFAULT_LOCALE);

export async function openPartyRoom(game: string, name: string, place: string | null): Promise<PartyEntry> {
  return openParty(game, name, place);
}

export async function joinPartyRoom(code: string, name: string, place: string | null): Promise<PartyEntry> {
  return joinParty(code, name, place);
}

export async function syncPartyRoom(code: string, locale: Locale): Promise<PartyReply> {
  return syncParty(code, localeOf(locale));
}

export async function startPartyRound(code: string, round: number, game: string, locale: Locale): Promise<PartyReply> {
  return startParty(code, round, game, localeOf(locale));
}

export async function answerPartyQuestion(code: string, round: number, position: number, choice: number, locale: Locale): Promise<PartyReply> {
  return answerParty(code, round, position, choice, localeOf(locale));
}

export async function choosePartyRoomGame(code: string, game: string, locale: Locale): Promise<PartyReply> {
  return choosePartyGame(code, game, localeOf(locale));
}

export async function leavePartyRoom(code: string, member: number | null, locale: Locale): Promise<PartyReply | { ok: true; left: true }> {
  return leaveParty(code, member, localeOf(locale));
}
