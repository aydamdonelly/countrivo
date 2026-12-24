"use client";

import { useSyncExternalStore, type ReactNode } from "react";

/*
 * The one status region of a page. A link that was clicked says here that its page is opening
 * (`NavigationLink`); before, every link carried an empty status of its own, 44 of them on the home.
 * The region stands empty in the first HTML, so a screen reader knows it before the first word comes.
 */
let said: { by: string; label: ReactNode } | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach(listener => listener());
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/** Say that a navigation is under way; the function it returns takes the word back when the page has arrived. */
export function sayNavigation(by: string, label: ReactNode): () => void {
  said = { by, label };
  tell();
  return () => { if (said?.by === by) { said = null; tell(); } };
}

export function NavigationAnnouncer() {
  const label = useSyncExternalStore(subscribe, () => said?.label ?? null, () => null);
  return <div className="navigation-announcer sr-only" role="status" aria-atomic="true">{label}</div>;
}
