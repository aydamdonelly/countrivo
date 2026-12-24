"use client";

import { useEffect, useRef, useState } from "react";

/** A page nobody has looked at for this long is opened afresh when its day is over. */
const AWAY_MS = 30 * 60_000;

/**
 * Midnight in Berlin under an open page: true once the day this page belongs to is over. The moment is kept as a
 * time of this device's clock and looked at again whenever the page comes back, because a timer alone stands
 * still while a phone sleeps.
 *
 * With `resting` (nothing on the page is half done) somebody who comes back to it the next morning does not find
 * yesterday: the page loads again and shows the new day.
 */
export function useMidnight({ resetAt, serverNow, resting, off = false }: { resetAt: number; serverNow: number; resting: boolean; off?: boolean }): boolean {
  const [past, setPast] = useState(false);
  const rests = useRef(resting);
  useEffect(() => { rests.current = resting; });
  useEffect(() => {
    if (off) return;
    const midnight = Date.now() + resetAt - serverNow;
    let left: number | null = null;
    const look = () => {
      if (document.visibilityState === "hidden") { left ??= Date.now(); return; }
      const away = left === null ? 0 : Date.now() - left;
      left = null;
      if (Date.now() < midnight) return;
      if (rests.current && away > AWAY_MS) window.location.reload();
      else setPast(true);
    };
    const id = window.setInterval(() => { if (document.visibilityState === "visible") look(); }, 20_000);
    document.addEventListener("visibilitychange", look);
    window.addEventListener("pageshow", look);
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", look); window.removeEventListener("pageshow", look); };
  }, [off, resetAt, serverNow]);
  return past;
}
