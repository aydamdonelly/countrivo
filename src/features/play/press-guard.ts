import { useEffect, useMemo, useRef, type MouseEvent as ReactMouseEvent, type RefObject } from "react";

/*
 * A press belongs to what stood under the finger when it began. Two screens of this site take each other's place
 * under one button: the last reveal and the result, Next and the next pair of Higher or Lower. A second tap on
 * its way to the first of the two must not land on the second: on a result it would open the next game before
 * the player has read the first line of this one (review of 24 December 2026).
 */

/**
 * After one screen has taken the place of another, its controls stay inert this long. It runs from the moment the
 * new controls are on screen, not from the request, so a fast server cannot shorten it.
 */
export const SWAP_GUARD_MS = 700;
/** A click follows the release of its own press within this time. */
export const CLICK_AFTER_RELEASE_MS = 700;
/** A press older than this is no tap on its way any more; it is judged like a click without a press. */
const STALE_PRESS_MS = 5000;

interface Press {
  /** `performance.now()` when the press began. */
  at: number;
  type: string;
  /** A finger, a mouse or a pen put down by a person: not a script, not a screen reader's stand-in. */
  real: boolean;
  target: EventTarget | null;
}

export interface Tap extends Press {
  endedAt: number;
  endTarget: EventTarget | null;
}

interface PressLog {
  /** The pointers that are down now. */
  down: Map<number, Press>;
  /** When the latest press began; 0 while the page has reported none. */
  lastDownAt: number;
  /** The press that ended last. */
  tap: Tap | null;
}

/**
 * A screen reader activates with a stand-in pointer: one without a size, and on Android (TalkBack)
 * a mouse without pressure. The same two tests React Aria uses to tell a virtual pointer.
 */
function realPointer(event: PointerEvent): boolean {
  if (!event.isTrusted || !(event.pointerType === "touch" || event.pointerType === "mouse" || event.pointerType === "pen")) return false;
  if (/android/i.test(navigator.userAgent)) return !(event.pointerType === "mouse" && event.pressure === 0);
  return event.width > 0 || event.height > 0;
}

/**
 * What the pointers on this page are doing, for as long as the caller is mounted. It is kept all
 * the time, not only during a countdown: a press that began before the reveal still counts as held,
 * and a click can be traced back to the moment its press began.
 */
export function usePressLog(): RefObject<PressLog> {
  const log = useRef<PressLog>({ down: new Map(), lastDownAt: 0, tap: null });
  useEffect(() => {
    const entry = log.current;
    const onDown = (event: PointerEvent) => {
      const at = performance.now();
      // A release this page never saw (over another window, on a control that went away) is
      // forgotten with the next first press of its kind, so it cannot block the board for good.
      if (event.isPrimary) for (const [id, press] of entry.down) if (press.type === event.pointerType) entry.down.delete(id);
      entry.down.set(event.pointerId, { at, type: event.pointerType, real: realPointer(event), target: event.target });
      entry.lastDownAt = at;
    };
    const onUp = (event: PointerEvent) => {
      const press = entry.down.get(event.pointerId);
      entry.down.delete(event.pointerId);
      entry.tap = press ? { ...press, real: press.real && event.isTrusted, endedAt: performance.now(), endTarget: event.target } : null;
    };
    // The browser took the press over (a scroll, a pinch): it is no hold and no tap.
    const onCancel = (event: PointerEvent) => { entry.down.delete(event.pointerId); };
    const forget = () => entry.down.clear();
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("pointerup", onUp, true);
    document.addEventListener("pointercancel", onCancel, true);
    document.addEventListener("visibilitychange", forget);
    window.addEventListener("blur", forget);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("pointerup", onUp, true);
      document.removeEventListener("pointercancel", onCancel, true);
      document.removeEventListener("visibilitychange", forget);
      window.removeEventListener("blur", forget);
    };
  }, []);
  return log;
}

/**
 * A pointer click (or the mouse press in front of it) whose press began before `liveAt`, the moment
 * the control under it could first be meant: the press was aimed at what stood in its place before.
 * The event must belong to a press, one that is down now or was released a moment ago. A click
 * without one (a key, a script, assistive technology that sends no pointer) is never stale, so this
 * can drop a stray tap but never lock a control.
 */
export function stalePress(event: ReactMouseEvent<HTMLElement>, log: PressLog, liveAt: number): boolean {
  const begun = log.lastDownAt;
  if (event.detail === 0 || begun === 0 || begun >= liveAt) return false;
  const now = performance.now();
  const pressed = log.down.size > 0 || (log.tap !== null && now - log.tap.endedAt < CLICK_AFTER_RELEASE_MS);
  return pressed && now - begun < STALE_PRESS_MS;
}

interface SwapGuard {
  /** Call when the new screen is there, before it is painted. */
  start: () => void;
  /** For a click or a mouse press: it comes from a press that began before the new controls could be meant. */
  stale: (event: ReactMouseEvent<HTMLElement>) => boolean;
}

/** The guard for a screen that takes the place of another: the frame uses it for every result (play-shell.tsx). */
export function useSwapGuard(): SwapGuard {
  const presses = usePressLog();
  const liveAt = useRef(0);
  return useMemo(() => ({
    start: () => { liveAt.current = performance.now() + SWAP_GUARD_MS; },
    stale: (event: ReactMouseEvent<HTMLElement>) => stalePress(event, presses.current, liveAt.current),
  }), [presses]);
}
