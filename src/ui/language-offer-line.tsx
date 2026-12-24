"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { useLocale } from "@/i18n/context";
import { otherLanguage, type Localized } from "@/i18n/locale";
import { CloseIcon } from "@/ui/icons/close";
import { rememberLanguageChoice } from "./language-choice";

/** Written in the language it offers: the reader it is meant for reads that one. */
const TEXT: Localized<{ go: string; close: string }> = {
  en: { go: "Countrivo in English", close: "Stay with German" },
  de: { go: "Countrivo auf Deutsch", close: "Bei Englisch bleiben" },
};

/** The line itself: the way over, and one tap that sends it away for good. */
export function LanguageOfferLine() {
  const locale = useLocale();
  const other = otherLanguage(usePathname());
  const [closed, setClosed] = useState(false);
  // A page without a twin in the other language offers nothing.
  if (!other || other.locale === locale || closed) return null;
  const t = TEXT[other.locale];
  return <p className="language-offer" lang={other.locale}>
    <a href={other.href} hrefLang={other.locale} onClick={rememberLanguageChoice}>{t.go}</a>
    <button type="button" aria-label={t.close} onClick={() => { rememberLanguageChoice(); setClosed(true); }}><CloseIcon size={16} /></button>
  </p>;
}
