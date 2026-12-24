"use server";

import { randomInt } from "node:crypto";
import type { BlindPickAction } from "@/games/blind-pick/module";
import { blindRemote, blindView, blindSessionModule } from "@/server/blind-session";
import { commitGameSession, prepareGameSession } from "@/server/game-sessions";
import { getTodayDateKey } from "@/lib/daily-seed";
import { getEdition } from "@/server/edition";
import type { Locale } from "@/i18n/locale";

export async function commitBlindSession(input:{sessionToken:string;revision:number;action:BlindPickAction;locale?:Locale}) {
  return commitGameSession(blindSessionModule(input.sessionToken),(state,locale)=>blindView(state,locale),input);
}

export async function startBlindPractice(locale?:Locale) {
  return prepareGameSession(blindRemote,(state,language)=>blindView(state,language),{slug:'blind-pick',mode:'practice',locale,dateKey:getTodayDateKey(),edition:await getEdition(),seed:randomInt(0,2147483647),startedAt:new Date().toISOString()});
}
