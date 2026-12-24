"use client";

import { useMidnight } from "@/hooks/use-midnight";
import { useLocalePath, useText } from "@/i18n/context";
import type { Localized } from "@/i18n/locale";

const TEXT: Localized<{ ready: string; open: string }> = {
  en: { ready: "It is past midnight in Berlin: new games are ready.", open: "Open today" },
  de: { ready: "In Berlin ist Mitternacht vorbei: Die neuen Spiele sind da.", open: "Zu den neuen Spielen" },
};

/** The home of a day that is played out, left open over midnight, says that the new games are there; nothing is shown before that. */
export function DayTurn({ resetAt, serverNow }: { resetAt: number; serverNow: number }) {
  const t = useText(TEXT);
  const path = useLocalePath();
  if (!useMidnight({ resetAt, serverNow, resting: true })) return null;
  // A plain link: the new day is a new document.
  return <p className="home-turn" role="status">{t.ready} <a href={path("/")}>{t.open}</a></p>;
}
