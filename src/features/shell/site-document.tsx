import type { ReactNode } from "react";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "@/app/globals.css";
import { erode } from "@/app/fonts";
import { NativeBootstrap } from "@/features/auth/native-bootstrap";
import { siteJsonLd } from "@/features/shell/site-metadata";
import { LocaleProvider } from "@/i18n/context";
import { countryNames } from "@/i18n/countries";
import type { Locale } from "@/i18n/locale";
import { NavigationAnnouncer } from "@/ui/navigation-announcer";
import { ToastProvider } from "@/ui/toast";
import { UsageObserver } from "@/ui/usage-observer";

/*
 * The document of one language: html, body, fonts, providers and the site JSON-LD. The root layout
 * passes its children through, `(en)` and `de` each render this once, so `<html lang>` is right in
 * the first byte. Free of dynamic APIs, so the static pages stay static.
 */
export function SiteDocument({ locale, children }: { locale: Locale; children: ReactNode }) {
  return (
    <html lang={locale} className={erode.variable}>
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: siteJsonLd(locale) }} />
        <LocaleProvider locale={locale} countries={countryNames(locale)}>
          <NativeBootstrap />
          <ToastProvider>
            <UsageObserver />
            {children}
            <NavigationAnnouncer />
            <Analytics />
            <SpeedInsights />
          </ToastProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
