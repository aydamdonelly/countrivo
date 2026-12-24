"use client";

import { useText } from "@/i18n/context";
import { NavigationLink as Link } from "@/ui/navigation-link";

/** `Countrivo` in Erode 600 22 px, no tracking, 44 px tall hit area (blueprint 3.1). */
export function Wordmark() {
  const t = useText({ en: "Opening today’s games…", de: "Die Spiele von heute kommen…" });
  return (
    <Link href="/" pendingLabel={t} className="wm t-wm">
      Countrivo
    </Link>
  );
}
