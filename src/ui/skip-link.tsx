"use client";

import type { MouseEvent } from "react";
import { useText } from "@/i18n/context";
import type { Localized } from "@/i18n/locale";

const TEXT: Localized<{ game: string; content: string }> = {
  en: { game: "Skip to the game", content: "Skip to the content" },
  de: { game: "Zum Spiel", content: "Zum Inhalt" },
};

/*
 * The first thing a Tab reaches on every page, seen only while it has the focus. On a page with a game it
 * leads past the header and the nine links of the chain to the stage of the running game (to the result
 * once the game is over); everywhere else to the main part of the page. Without scripts it is a plain
 * link to that main part.
 */
export function SkipLink({ game }: { game?: boolean }) {
  const t = useText(TEXT);
  function skip(event: MouseEvent<HTMLAnchorElement>) {
    const target = (game ? document.querySelector<HTMLElement>(".play[data-phase=\"live\"] .play-stage") ?? document.querySelector<HTMLElement>(".play .play-table") : null) ?? document.getElementById("content");
    if (!target) return;
    event.preventDefault();
    // The target takes the focus for this one jump and is no stop of its own afterwards.
    if (!target.hasAttribute("tabindex")) {
      target.setAttribute("tabindex", "-1");
      target.addEventListener("blur", () => target.removeAttribute("tabindex"), { once: true });
    }
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "start", behavior: "instant" });
  }
  return <a className="skip-link" href="#content" onClick={skip}>{game ? t.game : t.content}</a>;
}
