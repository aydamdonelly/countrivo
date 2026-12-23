import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent as ReactMouseEvent, type RefObject } from "react";
import { isGameHelpOpen } from "@/features/play/keys";
import { getStorageItem, setStorageItem } from "@/lib/storage";

/**
 * How long a revealed call stays on screen before the board sends Next by itself.
 * `--qr-auto-advance` in quick-remote.css runs the fill on the Next button for the same time.
 */
export const AUTO_ADVANCE_MS = 1500;
/**
 * After the board has moved on by itself, whatever took the place of Next stays inert this long:
 * the calls of the next pair (shown dealing) or the first controls of the result. A tap that was
 * already on its way to Next lands inside this time and commits nothing. It runs from the moment
 * the new controls are on screen, not from the request, so a fast server cannot shorten it.
 */
export const SWAP_GUARD_MS = 700;
/** A timer this late ran on a suspended page (a sleeping device, a frozen tab): it advances nothing. */
const LATE_MS = 1000;
/** A click follows the release of its own press within this time. */
const CLICK_AFTER_RELEASE_MS = 700;
/** A press older than this is no tap on its way any more; it is judged like a click without a press. */
const STALE_PRESS_MS = 5000;

/**
 * No countdown where its fill cannot be shown: reduced motion, or forced colours, where the
 * browser paints the fill in the button's own colour.
 */
function fillHidden(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active)").matches;
}

// The player's switch -----------------------------------------------------------------------------

const AUTO_NEXT_KEY = "hol_auto_next";
/** null: not read from storage yet. */
let autoNext: boolean | null = null;
const autoNextListeners = new Set<() => void>();

function readAutoNext(): boolean {
  if (autoNext === null) autoNext = getStorageItem<boolean>(AUTO_NEXT_KEY, true) !== false;
  return autoNext;
}

function writeAutoNext(on: boolean): void {
  autoNext = on;
  setStorageItem(AUTO_NEXT_KEY, on);
  autoNextListeners.forEach((listener) => listener());
}

function subscribeAutoNext(listener: () => void): () => void {
  // Another tab that flips the switch updates this one.
  const onStorage = (event: StorageEvent) => { if (event.key === `countrivo_${AUTO_NEXT_KEY}`) { autoNext = null; listener(); } };
  autoNextListeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => { autoNextListeners.delete(listener); window.removeEventListener("storage", onStorage); };
}

/** The first HTML always shows the switch on; a stored "off" arrives with hydration. */
const autoNextOnServer = (): boolean => true;

/**
 * "Auto next", remembered on this device. The countdown is a time limit, so the player can turn it
 * off before ever meeting it, and it stays off.
 */
export function useAutoNextSetting(): readonly [boolean, (on: boolean) => void] {
  return [useSyncExternalStore(subscribeAutoNext, readAutoNext, autoNextOnServer), writeAutoNext];
}

// Presses -----------------------------------------------------------------------------------------

interface Press {
  /** `performance.now()` when the press began. */
  at: number;
  type: string;
  /** A finger, a mouse or a pen put down by a person: not a script, not a screen reader's stand-in. */
  real: boolean;
  target: EventTarget | null;
}

interface Tap extends Press {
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
function usePressLog(): RefObject<PressLog> {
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
 * The click was made with a real pointer: it is trusted, it is the first click of its gesture, and
 * a finger, a mouse or a pen went down and came up on the clicked control just before it. Anything
 * else (a key, a script, a screen reader, a click that only claims `detail: 1`) is no evidence, and
 * without evidence the board keeps the explicit Next.
 */
function pointerClick(click: ReactMouseEvent<HTMLElement>, tap: Tap | null): boolean {
  if (!click.isTrusted || click.detail !== 1 || !tap?.real) return false;
  // TalkBack's click reports a pressed button; the click of a real tap never does.
  if (click.buttons === 1 && /android/i.test(navigator.userAgent)) return false;
  const control = click.currentTarget;
  const onControl = (target: EventTarget | null) => target instanceof Node && control.contains(target);
  return performance.now() - tap.endedAt < CLICK_AFTER_RELEASE_MS && onControl(tap.target) && onControl(tap.endTarget);
}

/**
 * A pointer click (or the mouse press in front of it) whose press began before `liveAt`, the moment
 * the control under it could first be meant: the press was aimed at what stood in its place before.
 * The event must belong to a press, one that is down now or was released a moment ago. A click
 * without one (a key, a script, assistive technology that sends no pointer) is never stale, so this
 * can drop a stray tap but never lock a control.
 */
function stalePress(event: ReactMouseEvent<HTMLElement>, log: PressLog, liveAt: number): boolean {
  const begun = log.lastDownAt;
  if (event.detail === 0 || begun === 0 || begun >= liveAt) return false;
  const now = performance.now();
  const pressed = log.down.size > 0 || (log.tap !== null && now - log.tap.endedAt < CLICK_AFTER_RELEASE_MS);
  return pressed && now - begun < STALE_PRESS_MS;
}

export interface SwapGuard {
  /** Call when the screen was replaced without the player asking for it. */
  start: () => void;
  /** For a click or a mouse press: it comes from a press that began before the new controls could be meant. */
  stale: (event: ReactMouseEvent<HTMLElement>) => boolean;
}

/**
 * The guard for a screen the timer opened: the host uses it for the result that takes the place of
 * the last reveal, where the tap aimed at the button would otherwise land on the result's first
 * control.
 */
export function useSwapGuard(): SwapGuard {
  const presses = usePressLog();
  const liveAt = useRef(0);
  return useMemo(() => ({
    start: () => { liveAt.current = performance.now() + SWAP_GUARD_MS; },
    stale: (event: ReactMouseEvent<HTMLElement>) => stalePress(event, presses.current, liveAt.current),
  }), [presses]);
}

// The machine -------------------------------------------------------------------------------------

export interface AutoAdvanceInput {
  /** The call of the round on screen is revealed. */
  reveal: boolean;
  /** The round on screen. */
  round: number;
  /** A request is in flight. */
  busy: boolean;
  /** An error notice is showing under the board. */
  failed: boolean;
  /** The player's switch: the board may move on by itself. */
  enabled: boolean;
  /** The row that holds the calls or Next. A press that ends anywhere else holds the reveal. */
  controls: RefObject<HTMLElement | null>;
  /** Sends Next. The host drops it while another request is in flight. */
  advance: () => void;
}

export interface AutoAdvance {
  /** The countdown is running for the round on screen. */
  armed: boolean;
  /** The timer dealt the pair on screen a moment ago: its calls are not live yet. */
  dealing: boolean;
  /** For the click on a call or on Next. False: the press began on what stood there before, drop the click. */
  live: (click: ReactMouseEvent<HTMLElement>) => boolean;
  /** Call from the click on Higher or Lower: only a call made with a real pointer arms the round. */
  arm: (round: number, click: ReactMouseEvent<HTMLElement>) => void;
  /** Spends the round: Next was pressed or Source was opened. */
  cancel: () => void;
}

/**
 * One tap per round (21 December 2026). After a call made with a pointer or a finger, the reveal
 * moves on by itself. The call click arms its round; the round is spent by whatever comes first:
 * the timer, Next, a key press, a tap anywhere but on Next (the pair, the verdict, Source, help,
 * the switch), a hidden page. A spent round is never armed again, so a refused or lost Next is
 * retried by the player, never by a timer.
 *
 * Next and the calls take turns in one place, so two rules keep a tap from landing on the wrong
 * one. A press counts only for the control it began on (`live`). And a pair the timer dealt, which
 * nobody asked for at that moment, stays inert for SWAP_GUARD_MS (`dealing`).
 */
export function useAutoAdvance({ reveal, round, busy, failed, enabled, controls, advance }: AutoAdvanceInput): AutoAdvance {
  const [autoRound, setAutoRound] = useState<number | null>(null);
  const [dealtRound, setDealtRound] = useState<number | null>(null);
  // A failed automatic Next brings the reveal back: the pair it meant to deal is not on its way any more.
  if (dealtRound !== null && failed) setDealtRound(null);
  const waiting = autoRound !== null;
  const armed = enabled && reveal && !busy && !failed && autoRound === round;
  const dealing = !reveal && dealtRound === round;
  const fire = useEffectEvent(advance);
  const presses = usePressLog();
  const liveAt = useRef(0);

  const arm = useCallback((callRound: number, click: ReactMouseEvent<HTMLElement>) => {
    const pointer = enabled && pointerClick(click, presses.current.tap) && !fillHidden() && document.visibilityState === "visible";
    setAutoRound(pointer ? callRound : null);
  }, [enabled, presses]);
  const cancel = useCallback(() => { setAutoRound(null); setDealtRound(null); }, []);
  const live = useCallback((click: ReactMouseEvent<HTMLElement>) => !stalePress(click, presses.current, liveAt.current), [presses]);

  // From when a press can be meant for what is on screen now: at once, or after the guard for a
  // pair the timer dealt. A layout effect, so the mark is set before the new controls are painted.
  useLayoutEffect(() => {
    liveAt.current = performance.now() + (dealing ? SWAP_GUARD_MS : 0);
    if (!dealing) return;
    const id = window.setTimeout(() => setDealtRound(null), SWAP_GUARD_MS);
    return () => window.clearTimeout(id);
  }, [reveal, round, dealing]);

  // From the call until the round is spent: the keyboard, a tap anywhere else or a hidden page hands Next back to the player.
  useEffect(() => {
    if (!waiting) return;
    const spend = () => setAutoRound(null);
    const onVisibility = () => { if (document.visibilityState !== "visible") spend(); };
    // A finished press, so a scroll (which the browser cancels) does not hold. The click covers what activates without a pointer.
    const elsewhere = (event: Event) => { if (!(event.target instanceof Node && controls.current?.contains(event.target))) spend(); };
    document.addEventListener("keydown", spend, true);
    document.addEventListener("pointerup", elsewhere, true);
    document.addEventListener("click", elsewhere, true);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("keydown", spend, true);
      document.removeEventListener("pointerup", elsewhere, true);
      document.removeEventListener("click", elsewhere, true);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [waiting, controls]);

  // A layout effect: the timer exists exactly while the committed board shows the countdown.
  useLayoutEffect(() => {
    if (!armed) return;
    const armedAt = Date.now();
    const id = window.setTimeout(() => {
      setAutoRound(null);
      const late = Date.now() - armedAt > AUTO_ADVANCE_MS + LATE_MS;
      // A finger or a button that is down when the time is up, whenever it went down: the board must not change under it.
      if (late || presses.current.down.size > 0 || document.visibilityState !== "visible" || fillHidden() || isGameHelpOpen()) return;
      setDealtRound(round + 1);
      fire();
    }, AUTO_ADVANCE_MS);
    return () => window.clearTimeout(id);
  }, [armed, round, presses]);

  return { armed, dealing, live, arm, cancel };
}
