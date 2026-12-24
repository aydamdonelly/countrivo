"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/i18n/context";
import type { Locale, Localized } from "@/i18n/locale";
import { cn } from "@/lib/utils";

type CountdownLabel = "resets in" | "next board in" | "New boards in";

const LABELS: Localized<Record<CountdownLabel, string>> = {
  en: { "resets in": "resets in", "next board in": "next board in", "New boards in": "New games in" },
  de: { "resets in": "Neu in", "next board in": "Nächstes Spiel in", "New boards in": "Neue Spiele in" },
};
const NOW: Localized<string> = { en: "now", de: "Kürze" };

interface CountdownProps {
  /** Epoch ms of the next Europe/Berlin midnight, from getClock(). */
  resetAt: number;
  /** Date.now() on the server, from getClock(). */
  serverNow: number;
  /** Client time when the containing game first received serverNow. */
  clientStartedAt?: number;
  label?: CountdownLabel;
  className?: string;
}

/** `17 h 37 m`; under one hour `41 m`; under one minute `now`. German writes `17 Std. 37 Min.` */
function formatCountdown(ms: number, locale: Locale = "en"): string {
  if (ms < 60_000) return NOW[locale];
  const totalMin = Math.floor(ms / 60_000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  const hour = locale === "de" ? "Std." : "h", minute = locale === "de" ? "Min." : "m";
  return h === 0 ? `${m} ${minute}` : `${h} ${hour} ${m} ${minute}`;
}

/**
 * `resets in <b>17 h 37 m</b>` (blueprint 3.2). The first render prints the string
 * derived from the props, identical on the server and the client; after mount a 30 s
 * interval re-derives from the server clock plus the time elapsed since mount. Never
 * renders empty.
 */
export function Countdown({ resetAt, serverNow, clientStartedAt, label = "resets in", className }: CountdownProps) {
  const locale = useLocale();
  const [text, setText] = useState(() => formatCountdown(resetAt - serverNow, locale));
  useEffect(() => {
    const clientNowAtMount = clientStartedAt ?? Date.now();
    const tick = () => setText(formatCountdown(resetAt - (Date.now() + (serverNow - clientNowAtMount)), locale));
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, [resetAt, serverNow, clientStartedAt, locale]);
  return (
    <span className={cn("cd t-meta", className)}>
      {LABELS[locale][label]}
      <b className="num" suppressHydrationWarning>
        {text}
      </b>
    </span>
  );
}
