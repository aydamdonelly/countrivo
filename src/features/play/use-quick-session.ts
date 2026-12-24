"use client";

/*
 * The session of the three quick games (Higher or Lower, Flag Quiz, Stat Guesser): one action on the server
 * for all of them, and one rule for what shows while a "next" is being confirmed. The reveal of a round
 * already carries the next open round (`nextView`, made by src/server/quick-sessions.ts: a playing round of
 * the same game and mode, exactly one further, without an answer). It is put on screen at once, so nobody
 * waits for the network between two rounds; the server's reply then takes its place.
 *
 * Each game has its own host on top of this hook. This file knows no score and no rule.
 */
import { useMemo } from "react";
import { commitQuickSession, startQuickPractice } from "@/app/actions/quick-session";
import type { QuickAction, QuickView } from "@/games/quick-views";
import type { HostProps } from "@/games/types";
import { useGameSession, type GameSession, type SessionReply, type SessionSpec } from "./use-session";

/** The next open round of a reveal, if the server sent one that may be shown before it is confirmed. */
function quickPreview(view: QuickView, action: QuickAction): QuickView | null {
  const next = action.t === "next" && view.phase === "reveal" ? view.nextView : undefined;
  return next && next.phase === "playing" && next.kind === view.kind && next.mode === view.mode && next.round === view.round + 1 ? next : null;
}

interface QuickSessionOptions {
  /** Hears every confirmed move with the view before it. */
  onConfirmed?(reply: SessionReply<QuickView>, action: QuickAction, before: QuickView): void;
}

type QuickSession = GameSession<QuickView, QuickAction>;

export function useQuickSession(host: HostProps, initial: QuickView, options: QuickSessionOptions = {}): QuickSession {
  const { onConfirmed } = options;
  const kind = initial.kind;
  const spec = useMemo((): SessionSpec<QuickView, QuickAction> => ({
    finished: view => view.phase === "finished",
    commit: commitQuickSession,
    again: (token, locale) => startQuickPractice(kind, token, locale),
    preview: quickPreview,
    onConfirmed,
  }), [kind, onConfirmed]);
  return useGameSession(host, initial, spec);
}
