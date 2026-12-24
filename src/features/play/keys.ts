"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

/** Unsupported selectors throw in older iOS WebViews. */
export function isGameHelpOpen(): boolean {
  return !!document.querySelector('[data-game-help-open="true"]') ||
    typeof HTMLElement.prototype.showPopover === 'function' && !!document.querySelector(':popover-open');
}

/**
 * A page holds more than the game now: an article, today's board, a form for a name. A key pressed anywhere on it
 * belongs to the board only while the board is where the player is: the focus is inside the game (or nowhere), and
 * the game is on the screen. Every listener on `window` asks this first.
 */
export function boardOwnsKeys(board: HTMLElement | null): boolean {
  if (!board) return false;
  const active = document.activeElement;
  const play = board.closest(".play") ?? board;
  if (active && active !== document.body && !play.contains(active)) return false;
  if (active instanceof HTMLElement && active.closest(".play-board, .play-chain, dialog")) return false;
  const box = board.getBoundingClientRect();
  return box.bottom > 80 && box.top < window.innerHeight - 80;
}

/** A field a player types in keeps every key: no board reads a letter, a digit or an arrow out of it. */
export function typingIn(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || /^(TEXTAREA|SELECT)$/.test(target.tagName) || target instanceof HTMLInputElement && target.type !== "range");
}

/*
 * Whether the player's last move was a key or a pointer. Not a state of any game: it is what a browser keeps for
 * :focus-visible, kept here once because a board that is drawn anew for the next round cannot remember it. A board
 * asks it before it puts the focus on the control that comes next, so a finger or a mouse never sees a focus move.
 */
let keyed = false;
if (typeof window !== "undefined") {
  window.addEventListener("keydown", event => { if (!event.metaKey && !event.ctrlKey && !event.altKey) keyed = true; }, true);
  window.addEventListener("pointerdown", () => { keyed = false; }, true);
}
export function playedByKeys(): boolean {
  return keyed;
}

/** Puts the focus on the control that comes next. The page never moves for it. */
export function standOn(node: HTMLElement | SVGElement | null | undefined): void {
  node?.focus({ preventScroll: true });
}

/** A key held down presses a button again and again. On a button the focus was just put on, one press is one step. */
export function oncePerPress(event: { repeat: boolean; key: string; preventDefault(): void }): void {
  if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault();
}

/**
 * A key pressed anywhere on the page, answered by the board that stands on the screen. The handler is renewed together
 * with the picture, not in an effect after the paint: an Enter in the moment a button wakes up would otherwise still
 * meet the board from before, which was waiting, and be lost.
 */
export function useWindowKey(onKey: (event: KeyboardEvent) => void): void {
  const now = useRef(onKey);
  useLayoutEffect(() => { now.current = onKey; });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => now.current(event);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);
}
