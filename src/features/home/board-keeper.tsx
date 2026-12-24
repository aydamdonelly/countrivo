"use client";

import { useEffect, useState, type ReactNode } from "react";

/**
 * Keeps the first board the home was given until the page is left.
 *
 * A move on the home's board renews the home on the server (the tiles and the table below it must
 * show the new result). The renewed page names the next open game, and without this the finished
 * game, its result and the name field in it would be replaced by the next board in the same moment.
 * The server may send what it likes: what stands here is what the player started on. A new visit
 * of the home, and another `?game=` (the key of this component), start afresh. So does a link to this very
 * page once the board is finished: "Today" and the name of the site then mean the next game.
 */
export function BoardKeeper({ children }: { children: ReactNode }): ReactNode {
  const [first] = useState(children);
  useEffect(() => {
    const again = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      if (!link || link.target || link.hash || link.origin !== location.origin || link.pathname !== location.pathname || link.search !== location.search) return;
      if (!document.querySelector('.play[data-home][data-phase="done"]')) return;
      event.preventDefault();
      location.assign(link.href);
    };
    // Before the router takes the click, which would find itself on the page already.
    document.addEventListener("click", again, true);
    return () => document.removeEventListener("click", again, true);
  }, []);
  return first;
}
