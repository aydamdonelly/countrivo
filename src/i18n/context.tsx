"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { DEFAULT_LOCALE, localePath, type Locale, type Localized } from "@/i18n/locale";

/** What the language layout hands to every client component below it. */
export interface LocaleValue {
  locale: Locale;
  /** German country names by ISO alpha-3 code; absent in English, where the data already carries the name. */
  countries?: Readonly<Record<string, string>>;
}

const LocaleContext = createContext<LocaleValue>({ locale: DEFAULT_LOCALE });

export function LocaleProvider({ locale, countries, children }: LocaleValue & { children: ReactNode }) {
  const value = useMemo(() => ({ locale, countries }), [locale, countries]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): Locale {
  return useContext(LocaleContext).locale;
}

/** The texts of one component in the page's language: `const t = useText(TEXT)`. */
export function useText<T>(text: Localized<T>): T {
  return text[useContext(LocaleContext).locale];
}

/** `localePath` bound to the page's language, for addresses that do not go through a link component. */
export function useLocalePath(): (href: string) => string {
  const { locale } = useContext(LocaleContext);
  return useMemo(() => (href: string) => localePath(locale, href), [locale]);
}

/** A country's name in the page's language. Pass the name the data carries as the fallback. */
export function useCountryName(): (iso3: string, fallback: string) => string {
  const { countries } = useContext(LocaleContext);
  return useMemo(() => (iso3: string, fallback: string) => countries?.[iso3] ?? fallback, [countries]);
}
