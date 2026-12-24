import { cookies, headers } from "next/headers";
import type { Locale } from "@/i18n/locale";
import { LanguageOfferLine } from "./language-offer-line";
import { LANGUAGE_CHOICE_COOKIE } from "./language-choice";

/** Which of our two languages a browser asks for first: `de-AT,de;q=0.9,en;q=0.8` is German. Null when it names neither. */
function preferredLocale(acceptLanguage: string | null | undefined): Locale | null {
  let best: { locale: Locale; q: number } | null = null;
  for (const part of (acceptLanguage ?? "").split(",")) {
    const [tag, ...params] = part.trim().toLowerCase().split(";");
    const locale: Locale | null = /^de(?:-|$)/.test(tag) ? "de" : /^en(?:-|$)/.test(tag) ? "en" : null;
    if (!locale) continue;
    const weight = params.map(param => param.trim().match(/^q=([0-9.]+)$/)?.[1]).find(Boolean);
    const q = weight === undefined ? 1 : Number(weight);
    // The first of equal weights wins, as the header lists them.
    if (Number.isFinite(q) && q > 0 && (!best || q > best.q)) best = { locale, q };
  }
  return best?.locale ?? null;
}

/**
 * One quiet line for a browser that prefers the other language. It is written on the server from
 * `Accept-Language`, so it stands in the first HTML and nothing shifts; it reads a header and a cookie, so
 * only pages that are made per request may render it. Never a redirect: Google and people both get the
 * address they asked for.
 */
export async function LanguageOffer({ locale }: { locale: Locale }) {
  const [head, jar] = await Promise.all([headers(), cookies()]);
  if (jar.get(LANGUAGE_CHOICE_COOKIE)) return null;
  const preferred = preferredLocale(head.get("accept-language"));
  if (!preferred || preferred === locale) return null;
  return <LanguageOfferLine />;
}
