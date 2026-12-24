"use client";

import { useEffect, useSyncExternalStore } from "react";

/* The words of the root crash page. This file stands outside every layout and every provider,
   so it reads the language from the address itself: everything under /de is German. */
const TEXT = {
  en: { title: "Something broke on our side.", line: "Your saved moves are kept. Try again, or go on with today’s games.", again: "Try again", home: "Today’s games", href: "/" },
  de: { title: "Bei uns ist etwas schiefgegangen.", line: "Deine Züge sind gespeichert. Versuch es noch einmal oder spiel die Spiele von heute.", again: "Noch einmal", home: "Spiele von heute", href: "/de" },
} as const;

const never = () => () => {};
const addressLanguage = (): "en" | "de" => (/^\/de(\/|$)/.test(window.location.pathname) ? "de" : "en");
const serverLanguage = (): "en" | "de" => "en";

/*
 * The root error boundary (blueprint 7.18): it replaces the root layout itself, so it renders
 * its own html and body without the stylesheet. The four token values are mirrored inline
 * (paper, ink, mute, ember); this file is one of the three hex exemptions of section 1.
 */
const PAPER = "#fbfaf6";
const INK = "#17181a";
const MUTE = "#6a6b65";
const EMBER = "#b8432a";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const locale = useSyncExternalStore(never, addressLanguage, serverLanguage);
  const t = TEXT[locale];
  useEffect(() => {
    console.error("Root error:", error);
  }, [error]);

  return (
    <html lang={locale}>
      <head><title>{`${t.title} Countrivo`}</title><meta name="robots" content="noindex" /></head>
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          background: PAPER,
          color: INK,
          fontFamily: 'system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif',
          WebkitFontSmoothing: "antialiased",
          padding: "64px 20px",
        }}
      >
        <div style={{ maxWidth: 440, margin: "0 auto" }}>
          <p style={{ fontSize: 22, fontWeight: 600, lineHeight: 1, margin: 0, fontFamily: "Erode, Georgia, serif" }}>Countrivo</p>
          <h1 style={{ fontSize: 28, fontWeight: 600, lineHeight: 1.1, margin: "40px 0 0", fontFamily: "Erode, Georgia, serif" }}>
            {t.title}
          </h1>
          <p style={{ fontSize: 16, lineHeight: 1.5, color: MUTE, margin: "12px 0 0" }}>
            {t.line}
          </p>
          <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 24, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => reset()}
              style={{
                background: INK,
                color: PAPER,
                border: 0,
                borderRadius: 6,
                padding: "11px 16px",
                fontSize: 15,
                fontWeight: 600,
                lineHeight: 1,
                minHeight: 44,
                cursor: "pointer",
                font: "inherit",
              }}
            >
              {t.again}
            </button>
            {/* A plain anchor on purpose: after a root crash a full reload is the safe way home. */}
            <a
              href={t.href}
              style={{
                color: EMBER,
                fontSize: 15,
                fontWeight: 600,
                lineHeight: 1,
                minHeight: 44,
                display: "inline-flex",
                alignItems: "center",
                textDecoration: "none",
              }}
            >
              {t.home}
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
