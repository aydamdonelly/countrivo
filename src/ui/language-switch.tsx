"use client";

import { usePathname } from "next/navigation";
import { otherLanguage, type Localized } from "@/i18n/locale";
import { useLocale } from "@/i18n/context";
import { rememberLanguageChoice } from "./language-choice";

const LABEL: Localized<{ short: string; long: string }> = { en: { short: "EN", long: "English" }, de: { short: "DE", long: "Deutsch" } };

/** The same page in the other language, or its home where the page exists in one language only. Written in the language it leads to. */
export function LanguageSwitch({ className, long }: { className?: string; long?: boolean }) {
  const locale = useLocale();
  const other = otherLanguage(usePathname()) ?? { locale: locale === "de" ? "en" as const : "de" as const, href: locale === "de" ? "/" : "/de" };
  const label = LABEL[other.locale];
  // The other language has its own document, so this is a plain page load.
  return <a className={className} href={other.href} hrefLang={other.locale} lang={other.locale} aria-label={long ? undefined : label.long} onClick={rememberLanguageChoice}>{long ? label.long : label.short}</a>;
}
