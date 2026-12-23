import { useRef, type PointerEvent as ReactPointerEvent } from "react";

/*
 * How a slider of Size Up and Flag Mixer follows a finger, a mouse or a pen. Both games are won by the last few pixels,
 * so the thumb never jumps under the hand that holds it. The native range input inside a slider keeps the keyboard and
 * the screen reader; the element around it takes the pointer through `useSlide`.
 *
 * - A finger may be on its way down the page. Nothing is taken from it until it has moved sideways (a drag) or left
 *   again where it landed (a tap); a finger that goes up or down scrolls the page and changes nothing. A mouse and a
 *   pen have no other business there and slide from the press on.
 * - A press on the thumb takes hold of it: the thumb starts where it stands and moves with the hand, so the smallest
 *   correction is one pixel, and a tap on it changes nothing.
 * - A press on the free track brings the thumb to the hand, and from there it follows.
 *
 * The arithmetic is plain functions of numbers (scripts/check-estimate-slide.ts); a place on the track is a number from
 * 0 to 1, whatever the slider stands for.
 */

/** A finger has chosen its way once it has travelled this far, in pixels: sideways it slides, up or down it scrolls. */
export const PAN_SLOP = 8;
/** Browsers hold back the first moves of a finger, up to about this many pixels. A held thumb does not make them up. */
const SLOP_MOST = 16;
/** A press this close to the thumb's centre is a press on the thumb: it is 28 px wide, and a fingertip is not as exact as a mouse. */
export const RIM = 14;
export const GRIP = 20;
/** A fingertip on a phone has its middle this far from the edge of the glass at best. */
export const EDGE = 4;

/** The way of the thumb's centre on the page. */
export interface Track {
  left: number;
  width: number;
}
/** The same with the width of the screen, which is as far as a hand can go. */
export interface Reach extends Track {
  screen: number;
}

export interface Hold {
  id: number;
  /** Where the press landed. */
  x: number;
  y: number;
  way: "open" | "slide" | "scroll";
  /** Where the thumb stood when the press took hold of it; null when the press landed on the free track. */
  from: number | null;
  /** Where the hand was when the held thumb began to move. */
  start: number;
}

const within = (at: number): number => Math.max(0, Math.min(1, at));
const placeOf = (x: number, track: Track): number => (track.width > 0 ? within((x - track.left) / track.width) : 0);

/** A press landed while the thumb stood at `at`. */
export function land(id: number, x: number, y: number, at: number, track: Track, touch: boolean): Hold {
  const onThumb = Math.abs(x - (track.left + at * track.width)) <= (touch ? GRIP : RIM);
  return { id, x, y, way: touch ? "open" : "slide", from: onThumb ? at : null, start: x };
}

/** Where the thumb belongs while the hand is at `x`. */
export function placeAt(hold: Hold, x: number, track: Reach): number {
  if (hold.from === null) return placeOf(x, track);
  if (!(track.width > 0)) return hold.from;
  // At the edge of the screen the thumb is at its end, whatever the hand holds it by.
  if (x <= EDGE) return 0;
  if (x >= track.screen - EDGE) return 1;
  const way = x >= hold.start ? 1 : -1;
  const moved = Math.abs(x - hold.start);
  /** What is left for the hand to that edge, and for the thumb to its end. */
  const hand = way > 0 ? track.screen - EDGE - hold.start : hold.start - EDGE;
  const thumb = (way > 0 ? 1 - hold.from : hold.from) * track.width;
  // Pixel for pixel. Only on a phone, where the track runs close to the edge, a hand that holds the thumb by its rim is
  // at the edge a few pixels too soon: over the last stretch the thumb makes them up, two for one.
  const behind = Math.max(0, thumb - hand);
  const last = Math.min(hand, behind);
  const extra = last > 0 ? Math.max(0, moved - (hand - last)) * (behind / last) : 0;
  return within(hold.from + (way * Math.min(thumb, moved + extra)) / track.width);
}

/** The hand moved: what is known of its way now, and where the thumb goes, or null while it stays. */
export function follow(hold: Hold, x: number, y: number, track: Reach): { hold: Hold; at: number | null } {
  if (hold.way === "scroll") return { hold, at: null };
  if (hold.way === "slide") return { hold, at: placeAt(hold, x, track) };
  const across = Math.abs(x - hold.x), along = Math.abs(y - hold.y);
  if (Math.max(across, along) < PAN_SLOP) return { hold, at: null };
  if (along > across) return { hold: { ...hold, way: "scroll" }, at: null };
  const slides: Hold = { ...hold, way: "slide", start: hold.x + Math.sign(x - hold.x) * Math.min(across, SLOP_MOST) };
  return { hold: slides, at: placeAt(slides, x, track) };
}

/** The hand let go: the place a tap on the free track chose, or null. */
export function tapped(hold: Hold, x: number, track: Track): number | null {
  return hold.way === "open" && hold.from === null ? placeOf(x, track) : null;
}

interface SlideOptions {
  disabled: boolean;
  /** Where the thumb stands, 0 to 1. */
  at: number;
  /** The way of the thumb's centre inside the element that takes the pointer. */
  track(element: HTMLElement): Track;
  /** Whether a press counts at this place of the element; everywhere when left out. */
  takes?(event: ReactPointerEvent<HTMLElement>): boolean;
  onSlide(at: number): void;
}

/** The pointer handlers for the element around a native range input that takes no pointer itself. */
export function useSlide({ disabled, at, track, takes, onSlide }: SlideOptions) {
  const held = useRef<Hold | null>(null);
  const reachOf = (element: HTMLElement): Reach => ({ ...track(element), screen: document.documentElement.clientWidth });

  /** The element follows the pointer from here on, and the keyboard stands on this slider. */
  function take(event: ReactPointerEvent<HTMLElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.querySelector("input")?.focus({ preventScroll: true });
  }
  function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (disabled || (event.pointerType === "mouse" && event.button !== 0) || (takes && !takes(event))) return;
    // No text selection, and no mouse events made up after a tap that would take the focus away again. The page still scrolls: that is touch-action's.
    event.preventDefault();
    const way = reachOf(event.currentTarget);
    const hold = land(event.pointerId, event.clientX, event.clientY, at, way, event.pointerType === "touch");
    held.current = hold;
    if (hold.way === "open") return;
    take(event);
    if (hold.from === null) onSlide(placeAt(hold, event.clientX, way));
  }
  function onPointerMove(event: ReactPointerEvent<HTMLElement>) {
    const before = held.current;
    if (!before || before.id !== event.pointerId || disabled) return;
    const next = follow(before, event.clientX, event.clientY, reachOf(event.currentTarget));
    held.current = next.hold;
    if (next.hold.way === "slide" && before.way === "open") take(event);
    if (next.at !== null) onSlide(next.at);
  }
  function onPointerUp(event: ReactPointerEvent<HTMLElement>) {
    const hold = held.current;
    if (hold?.id === event.pointerId) {
      held.current = null;
      const to = event.type === "pointerup" && !disabled ? tapped(hold, event.clientX, track(event.currentTarget)) : null;
      if (hold.way === "open" && event.type === "pointerup" && !disabled) event.currentTarget.querySelector("input")?.focus({ preventScroll: true });
      if (to !== null) onSlide(to);
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }
  // A touch the browser took for a scroll ends as a cancel and leaves nothing.
  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp };
}
