"use client";

/*
 * One rhythm for every reveal. A locked round is told in four beats, the same in every game:
 *
 *   0 to 140 ms    the pressed control sinks, nothing else moves
 *   until 400      a breath: the guess stays where the player left it
 *   400 to 760     the truth arrives (the true pin, outline, number, colour)
 *   760 to 1260    the gap: one line or one travel connects guess and truth
 *   1260           the verdict: one word, the points, the marks and the place in the frame, one haptic
 *
 * The lengths never depend on how good the answer was. The first tap of an impatient player ends the telling,
 * the next one goes on; a tap meant for the lock (within the breath) does neither. With reduced motion a
 * round is told at once. The beats of the style sheets are the custom properties in shell/play-shell.css, and
 * every motion rule hangs on `[data-telling="run"]`: what stands without it is the settled picture, which is
 * also what the server draws, what a skip jumps to and what a reload shows.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { juice } from "@/hooks/use-juice";
import type { RoundMark } from "./shell/types";

/** Until here a tap belongs to the lock. */
export const BREATH_MS = 400;
/** When the verdict stands. */
const VERDICT_MS = 1260;
/** After the verdict the way on opens this much later, so an impatient second tap cannot skip a round. */
const ARM_MS = 350;

export interface Telling {
  /** The verdict is out: points, marks and places may show this round. True whenever nothing is being told. */
  told: boolean;
  /** The reveal on screen was made here and now, so its figures may count up. */
  live: boolean;
  /** The button that goes on may be pressed. */
  armed(): boolean;
  /** Ends the telling at once. */
  skip(): void;
}

/** A frame in which nothing is told: a page as it opened, a finished game. */
export const TOLD: Telling = { told: true, live: false, armed: () => true, skip: () => undefined };

const HAPTIC = { good: "success", near: "medium", miss: "warning" } as const;

interface TellingInput {
  /** What is being revealed, one name per reveal (`2:4`), or null while a round is open. */
  id: string | null;
  /** The last move was made here, not before the page was loaded (`session.fresh`). */
  live: boolean;
  /** How the round went, for the one haptic of the verdict. */
  mark?: RoundMark;
  /** A fast game tells faster. */
  ms?: number;
}

export function useTelling({ id, live, mark, ms = VERDICT_MS }: TellingInput): Telling {
  // The reveal a page opens with is an old one: it stands settled.
  const [toldId, setToldId] = useState(id);
  const began = useRef(0), ended = useRef(0);
  const running = id !== null && live && toldId !== id;

  const end = useCallback(() => {
    ended.current = performance.now();
    setToldId(id);
    if (mark) juice.haptic(HAPTIC[mark]);
  }, [id, mark]);

  useEffect(() => {
    if (!running) return;
    began.current = performance.now();
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(end, still ? 0 : ms);
    return () => window.clearTimeout(timer);
  }, [running, end, ms]);

  const armed = useCallback(() => !running && performance.now() - ended.current >= ARM_MS, [running]);
  const skip = useCallback(() => { if (running && performance.now() - began.current >= Math.min(BREATH_MS, ms)) end(); }, [running, end, ms]);
  return useMemo(() => ({ told: !running, live: live && id !== null, armed, skip }), [running, live, id, armed, skip]);
}
