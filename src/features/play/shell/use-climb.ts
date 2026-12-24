"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";

/** How long your row needs to its new place; the rows it passes move in the same time. */
const CLIMB_MS = 420;

/**
 * A point lifts you past somebody: your row slides to its new place in today's list and the rows it passes make way.
 * Every line of the list says who it is (`data-key`), so a line that was there before slides from where it stood and
 * one that comes into a short list fades in. Lines that are in the document but not on screen are left alone.
 * `own` is the position of your row, -1 without one; `view` is anything else that changes which lines are drawn.
 */
export function useClimb(list: RefObject<HTMLOListElement | null>, own: number, count: number, view: unknown = null) {
  const before = useRef<{ view: unknown; tops: Map<string, number> } | null>(null);
  useLayoutEffect(() => {
    const box = list.current;
    // A phone hides the list while a game runs: there the line under the band tells the climb (race-line.tsx).
    if (!box || !box.clientHeight) { before.current = null; return; }
    const rows = Array.from(box.children).filter((row): row is HTMLElement => row instanceof HTMLElement && row.offsetParent !== null && !!row.dataset.key), edge = box.getBoundingClientRect().top;
    for (const row of rows) for (const running of row.getAnimations()) if (running.id === "climb") running.cancel();
    const tops = new Map(rows.map(row => [row.dataset.key ?? "", row.getBoundingClientRect().top - edge])), last = before.current;
    before.current = { view, tops };
    // Opened or closed by hand: the list is simply drawn anew.
    if (!last || last.view !== view) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const row of rows) {
      const was = last.tops.get(row.dataset.key ?? ""), now = tops.get(row.dataset.key ?? "") ?? 0;
      if (was !== undefined && Math.abs(was - now) < 1) continue;
      const frames = was === undefined ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: `translateY(${was - now}px)` }, { transform: "none" }];
      const slide = row.animate(frames, { duration: CLIMB_MS, easing: "cubic-bezier(0.2, 0, 0, 1)" });
      slide.id = "climb";
    }
  }, [list, own, count, view]);
}
