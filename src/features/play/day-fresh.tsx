"use client";

/*
 * A page that shows the day is never older than the last move.
 *
 * A move answers with the board and nothing else. It used to tell the router to throw away every page it
 * remembered, and the router then asked for the whole page again inside the answer to the move: the first
 * tap of a game carried 55 KB instead of 2. But the router does remember pages: the one you come back to
 * with the back button, and one that was fetched when a pointer rested on its link. Such a page may show a
 * game as untouched that has three moves by now.
 *
 * So the browser keeps the revision of every daily board it has moved today (day-moves.ts, told by the
 * one session hook), the server writes beside the page what it knew when it rendered (`stamp`), and a page
 * that arrives older than this browser's own moves is asked for again at once. When the new one is there,
 * what stands inside starts afresh, as it does on any visit: a board keeps the first state it was given.
 * A page that is being played on is never touched: the comparison is made when a page arrives, not when a move is made.
 */
import { Fragment, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { forgetMoves, missingMoves } from "./day-moves";

export function DayFresh({ dateKey, stamp, children }: { dateKey: string; stamp: string; children: ReactNode }): ReactNode {
  const router = useRouter();
  const [waiting, startRefresh] = useTransition();
  const asked = useRef(false);
  // Decided once, when the page arrives. On the first load of a document nothing has been moved yet, so the server's HTML and this agree.
  const [watch, setWatch] = useState(() => ({ behind: missingMoves(dateKey, stamp).length > 0 ? stamp : null, epoch: 0 }));
  if (watch.behind !== null && stamp !== watch.behind && missingMoves(dateKey, stamp).length === 0) setWatch({ behind: null, epoch: watch.epoch + 1 });
  useEffect(() => {
    if (watch.behind !== null) startRefresh(() => router.refresh());
    // Asked once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (waiting) { asked.current = true; return; }
    if (!asked.current) return;
    asked.current = false;
    // The server has answered and still does not know these moves (this browser was told to forget its results, or
    // the board was replaced): the server is right, and the next page is not asked for a second time because of them.
    forgetMoves(missingMoves(dateKey, stamp));
  }, [waiting, dateKey, stamp]);
  return <Fragment key={watch.epoch}>{children}</Fragment>;
}
