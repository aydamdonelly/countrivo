"use client";

import { useEffect, useRef } from "react";

/**
 * How the points of a day are made. It stands folded at the foot of a leaderboard; whoever comes for it (the
 * line under a result links to `#points`) finds it open.
 */
export function PointsNote({ line, title, text }: { line: string; title: string; text: string }) {
  const note = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const open = () => { if (window.location.hash === "#points" && note.current) note.current.open = true; };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);
  return <details className="lbp-how" id="points" ref={note}><summary><span>{line}</span><b>{title}</b></summary><p>{text}</p></details>;
}
