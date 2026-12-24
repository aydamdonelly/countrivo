/*
 * Two languages, one set of games (23 December 2026). English keeps every address it had; German
 * lives under /de with the same slugs. Pure helpers: the server, the browser and the scripts use
 * the same ones. Server components get `locale` as a prop, client components call `useLocale()`.
 */

export const LOCALES = ["en", "de"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

/** One text (or a set of texts) in every language. Both sides have the same type, so a missing German line does not build. */
export type Localized<T> = Readonly<Record<Locale, T>>;

export function isLocale(value: unknown): value is Locale {
  return value === "en" || value === "de";
}

/** BCP 47 tags for Intl. British dates and American grouping were the house style before German arrived. */
export const NUMBER_TAG: Localized<string> = { en: "en-US", de: "de-DE" };
export const DATE_TAG: Localized<string> = { en: "en-GB", de: "de-DE" };

/**
 * The addresses that exist in German. Everything else (countries, lists, statistics, sources,
 * credits, admin) is English only, and a link to it from a German page stays English.
 */
const GERMAN: readonly RegExp[] = [
  /^\/$/,
  /^\/games$/,
  /^\/games\/[a-z0-9-]+$/,
  /^\/games\/[a-z0-9-]+\/(?:play|leaderboard|archive)$/,
  /^\/games\/[a-z0-9-]+\/run\/\d+$/,
  /^\/challenge\/[A-Za-z0-9._~-]+$/,
  /^\/(?:leaderboard|practice|archive|weekly|you|party|quiz|world-map-quiz|about|feedback|support|privacy|terms|imprint)$/,
  /^\/party\/[a-z0-9]+$/i,
  // Europe flags is the one practice page with a German version; /practice/urban-geography is an English article.
  /^\/practice\/europe-flags$/,
  /^\/quiz\/[a-z0-9-]+$/,
];

/** `/de/games/pinpoint` is `{ locale: "de", path: "/games/pinpoint" }`; `/de` is the German home. */
export function splitLocale(pathname: string): { locale: Locale; path: string } {
  if (pathname === "/de" || pathname === "/de/") return { locale: "de", path: "/" };
  if (pathname.startsWith("/de/")) return { locale: "de", path: pathname.slice(3) };
  return { locale: "en", path: pathname || "/" };
}

/** Does this page exist in German? Takes the English address, without query or hash. */
export function hasGerman(path: string): boolean {
  return GERMAN.some(pattern => pattern.test(path));
}

/**
 * The address of a page in a language: `localePath("de", "/games/pinpoint?mode=practice")` is
 * `/de/games/pinpoint?mode=practice`. Addresses that are not ours, that already carry a
 * language, or that exist in English only come back unchanged.
 */
export function localePath(locale: Locale, href: string): string {
  if (locale === "en" || !href.startsWith("/") || href.startsWith("//")) return href;
  const cut = href.search(/[?#]/);
  const path = cut < 0 ? href : href.slice(0, cut);
  const rest = cut < 0 ? "" : href.slice(cut);
  if (path === "/de" || path.startsWith("/de/") || !hasGerman(path)) return href;
  return `/de${path === "/" ? "" : path}${rest}`;
}

/** The same page in the other language, for the switch in the header; null where there is none. */
export function otherLanguage(pathname: string): { locale: Locale; href: string } | null {
  const { locale, path } = splitLocale(pathname);
  if (locale === "de") return { locale: "en", href: path };
  return hasGerman(path) ? { locale: "de", href: localePath("de", path) } : null;
}

/** True for an address of ours that belongs to the other language's document: it needs a full page load. */
export function leavesLanguage(locale: Locale, href: string): boolean {
  if (!href.startsWith("/") || href.startsWith("//")) return false;
  return splitLocale(href.split(/[?#]/)[0]).locale !== locale;
}
