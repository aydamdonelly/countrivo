"use client";

import { useEffect } from "react";
import { Button } from "@/ui/button";
import { Clay } from "@/ui/clay";
import { Header } from "@/ui/header";
import { PageMain } from "@/ui/page-main";
import { PageTitle } from "@/ui/page-title";
import { useLocale, useText } from "@/i18n/context";
import type { Localized } from "@/i18n/locale";

export interface RouteErrorProps { error: Error & { digest?: string }; reset: () => void }

const TEXT: Localized<{ title: string; line: string; again: string; home: string; games: string }> = {
  en: { title: "Something broke on our side.", line: "Your saved moves are kept. Try again, or go on with another of today’s games.", again: "Try again", home: "Today’s games", games: "All games" },
  de: { title: "Bei uns ist etwas schiefgegangen.", line: "Deine Züge sind gespeichert. Versuch es noch einmal oder spiel ein anderes Spiel von heute.", again: "Noch einmal", home: "Spiele von heute", games: "Alle Spiele" },
};

/** The route error boundary (blueprint 7.18). It replaces the route-group layout it caught, so it carries the static chrome itself. */
export function ErrorPage({ error, reset }: RouteErrorProps) {
  const t = useText(TEXT), locale = useLocale();
  useEffect(() => { console.error("Unhandled error:", error); }, [error]);
  return (
    <><Header locale={locale} /><PageMain className="frame table-frame frame-bar">
      <div className="system-page"><Clay object="cl-24" state="americas" /><PageTitle title={t.title} />
        <p className="t-body text-mute">{t.line}</p>
        <div className="flex flex-wrap items-center gap-4 mt-6">
          <Button onClick={() => reset()}>{t.again}</Button>
          <Button variant="secondary" href="/">{t.home}</Button>
          <Button variant="tertiary" href="/games">{t.games}</Button>
        </div>
      </div>
    </PageMain></>
  );
}
