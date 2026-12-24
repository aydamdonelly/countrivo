import type { ReactNode } from "react";
import "./key-hint.css";

/**
 * The grey line of the dock with the keys of the game under it. The keys show where a keyboard is likely (a fine
 * pointer, a window wider than a phone) and take no room of their own: the line stands in the height of the button
 * that follows it. Not for a screen reader, which has the names and values of the controls themselves.
 */
export function KeyHint({ children, keys }: { children: ReactNode; keys: string }) {
  return <span className="key-hint"><span>{children}</span><small aria-hidden="true">{keys}</small></span>;
}
