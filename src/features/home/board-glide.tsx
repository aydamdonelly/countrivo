"use client";

import { useEffect } from "react";

/**
 * On a short phone the home's header, headline and strip leave the board less room than it needs, so
 * its lower edge lies below the window. The first touch on the board brings it up once: the game then
 * fills the screen as it does on its own page. Nothing moves before that touch, and nothing after it.
 */
export function BoardGlide(): null {
  useEffect(() => {
    let done = false;
    const lift = (event: PointerEvent) => {
      if (done || !(event.target instanceof Element)) return;
      const table = event.target.closest<HTMLElement>('.play[data-home][data-phase="live"] .play-table');
      if (!table || window.innerWidth >= 1024) return;
      const box = table.getBoundingClientRect();
      // Only when the board starts below the top edge and ends below the bottom edge.
      if (box.top <= 4 || box.bottom <= window.innerHeight + 4) return;
      done = true;
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: window.scrollY + box.top, behavior: calm ? "instant" : "smooth" });
    };
    // After the finger lifts: a slider that is being dragged must not move under it.
    document.addEventListener("pointerup", lift, { passive: true });
    return () => document.removeEventListener("pointerup", lift);
  }, []);
  return null;
}
