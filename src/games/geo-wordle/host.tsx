"use client";

/*
 * GeoWordle in the frame of every game. The server owns the board; the session hook sends a guess and shows
 * the sanitized view that comes back, the frame shows everything around it. This file computes no distance
 * and never sees the answer of a running board.
 */
import { useEffect, useState } from "react";
import { commitGeoWordleSession, startGeoWordlePractice } from "@/app/actions/geography-session";
import { PlayShell } from "@/features/play/shell/play-shell";
import { useGameSession, type SessionSpec } from "@/features/play/use-session";
import { useTelling } from "@/features/play/use-telling";
import { MapDefs } from "@/games/_shared/map-defs";
import type { HostProps } from "@/games/types";
import { useLocale, useText } from "@/i18n/context";
import { localePath } from "@/i18n/locale";
import { gameHref } from "@/lib/game-href";
import type { GeoWordleView } from "@/lib/game-logic/geo-wordle/engine";
import { Board } from "./board";
import type { GeoCommitAction } from "./module";
import { geoWordleStory } from "./story";
import { GEO_TEXT, MAX_ROWS } from "./text";

const SPEC: SessionSpec<GeoWordleView, GeoCommitAction> = {
  finished: view => view.phase !== "playing",
  commit: commitGeoWordleSession,
  again: (_token, locale) => startGeoWordlePractice(locale),
};

/** How long the last row stands before the result takes the place of the board. */
const LAST_ROW_MS = 900;

export function GeoWordleHost(p: HostProps) {
  const locale = useLocale(), t = useText(GEO_TEXT);
  if (!p.geoWordleView) return <p className="t-body">{t.closed} <a href={localePath(locale, gameHref(p.slug, p.mode))}>{t.again}</a></p>;
  return <Session host={p} view={p.geoWordleView} />;
}

function Session({ host, view: initial }: { host: HostProps; view: GeoWordleView }) {
  const locale = useLocale(), t = useText(GEO_TEXT);
  const session = useGameSession(host, initial, SPEC);
  const { confirmed, pending, generation } = session;
  const guesses = confirmed.guesses.length, used = guesses + (confirmed.clueAt === null ? 0 : 1);
  const last = confirmed.guesses[guesses - 1];
  // Every guess is a reveal of its own; the outline is none.
  const telling = useTelling({ id: guesses ? `${generation}:${guesses}` : null, live: session.fresh, mark: last?.correct ? "good" : confirmed.phase === "lost" ? "miss" : "near" });

  // The last guess is told on the board like every other one, then the result takes its place.
  const [resultOf, setResultOf] = useState(session.finished ? generation : -1);
  const settled = session.finished && telling.told;
  useEffect(() => {
    if (!settled || resultOf === generation) return;
    const still = !session.fresh || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setResultOf(generation), still ? 0 : LAST_ROW_MS);
    return () => window.clearTimeout(timer);
  }, [settled, resultOf, generation, session.fresh]);
  const over = session.finished && resultOf === generation;

  const told = telling.told ? used : used - 1;
  return <>
    <MapDefs />
    <PlayShell host={host} session={{ ...session, finished: over }} started={used > 0} telling={telling}
      rounds={{ total: MAX_ROWS, done: told, label: t.round(Math.min(told + 1, MAX_ROWS)) }}
      score={{ value: String(Math.min(told + 1, MAX_ROWS)), of: t.of, sort: null }}
      pendingLabel={pending === null ? undefined : pending.t === "clue" ? t.opening : t.checking}
      story={over ? geoWordleStory(confirmed, host, locale, session.run?.day ?? host.day) : null}>
      <Board key={generation} view={session.view} busy={session.waiting || session.closed} pending={pending} act={session.act} />
    </PlayShell>
  </>;
}
