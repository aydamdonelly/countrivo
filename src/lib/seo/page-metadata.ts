import type { Metadata } from "next";
import { getDailyGames } from "@/lib/data/registry";
import { numberWord } from "@/ui/result-format";
import { hasGerman, localePath, type Locale, type Localized } from "@/i18n/locale";
import { SITE_URL } from "./site";

const DAILY_COUNT = getDailyGames().length;
const DAILY_WORD = numberWord(DAILY_COUNT) ?? String(DAILY_COUNT);

/** `Nine`: the number of daily games as a word that can open a sentence, counted from the registry. */
const DAILY_COUNT_WORD = `${DAILY_WORD[0].toUpperCase()}${DAILY_WORD.slice(1)}`;

/** The alt text of the site card; `src/app/opengraph-image.tsx` exports the same constant. */
export const SITE_CARD_ALT = `Countrivo · ${DAILY_COUNT_WORD} short geography games, new every day`;

const DAILY_WORD_DE = numberWord(DAILY_COUNT, "de") ?? String(DAILY_COUNT);

/** The alt text of the German site card, `src/app/de/opengraph-image.tsx`. */
export const SITE_CARD_ALT_DE = `Countrivo · ${DAILY_WORD_DE[0].toUpperCase()}${DAILY_WORD_DE.slice(1)} kurze Geografie-Spiele, jeden Tag neu`;

/** A plain string takes the root template (" | Countrivo"); `{ absolute }` is used as written. */
export type PageTitle = string | { absolute: string };

type OpenGraphImages = NonNullable<NonNullable<Metadata["openGraph"]>["images"]>;

/**
 * Where a page's share image comes from. A page-level `openGraph` replaces the block it
 * inherits, image included, so every page has to say:
 * - `"site"` names the site card of the page's language explicitly (`/opengraph-image`, `/de/opengraph-image`);
 * - `"own"` means an `opengraph-image.tsx` sits in the page's own directory, and Next adds it;
 * - `{ inherited }` passes on the images a parent segment resolved (`(await parent).openGraph?.images`).
 */
type ShareImage = "site" | "own" | { inherited: OpenGraphImages };

interface PageSeo {
  /** Path from the site root without a language, e.g. `/countries/japan`. */
  path: string;
  /** English when absent. */
  locale?: Locale;
  title: PageTitle;
  description: string;
  /** Social title; defaults to the title as plain text, without the brand suffix. */
  ogTitle?: string;
  /** Social description; defaults to the description. */
  ogDescription?: string;
  image: ShareImage;
  /** `noindex, follow`. */
  noindex?: boolean;
}

/** A German page shares the German card: a link to /de that unfurls in English words reads as the wrong page. */
const SITE_CARD: Localized<{ url: string; width: number; height: number; type: string; alt: string }> = {
  en: { url: "/opengraph-image", width: 1200, height: 630, type: "image/png", alt: SITE_CARD_ALT },
  de: { url: "/de/opengraph-image", width: 1200, height: 630, type: "image/png", alt: SITE_CARD_ALT_DE },
};

/**
 * The site card of a language, for the layout of that language. A layout's `openGraph` replaces the block of
 * the root, picture included, so without this a page that sets no Open Graph of its own (a leaderboard, the
 * You page) was shared with no picture at all in English.
 */
export function siteCard(locale: Locale): { url: string; width: number; height: number; type: string; alt: string } {
  return SITE_CARD[locale];
}

const OG_LOCALE: Localized<string> = { en: "en_US", de: "de_DE" };

/**
 * The canonical address of a page in its language and, where the page exists in both, the pair with
 * English as the default. Metadata merges by whole blocks, so this belongs to every page and not to a layout.
 */
export function languageAlternates(path: string, locale: Locale): NonNullable<Metadata["alternates"]> {
  const canonical = localePath(locale, path);
  return hasGerman(path) ? { canonical, languages: { en: path, de: localePath("de", path), "x-default": path } } : { canonical };
}

/** `og:url` and `og:locale` of a page. */
export function openGraphPlace(path: string, locale: Locale): { url: string; locale: string } {
  return { url: `${SITE_URL}${localePath(locale, path)}`, locale: OG_LOCALE[locale] };
}

function plainTitle(title: PageTitle): string {
  return typeof title === "string" ? title : title.absolute;
}

/** Canonical, Open Graph and Twitter metadata in the shape `buildGameMetadata` gives the game landings. */
export function buildPageMetadata({ path, locale = "en", title, description, ogTitle, ogDescription, image, noindex }: PageSeo): Metadata {
  const socialTitle = ogTitle ?? plainTitle(title);
  const socialDescription = ogDescription ?? description;
  const images = image === "site" ? [SITE_CARD[locale]] : image === "own" ? null : image.inherited;
  return {
    title,
    description,
    alternates: languageAlternates(path, locale),
    openGraph: {
      type: "website",
      siteName: "Countrivo",
      ...openGraphPlace(path, locale),
      title: socialTitle,
      description: socialDescription,
      // No `images` key at all for "own": Next adds the sibling file only when the key is absent.
      ...(images ? { images } : {}),
    },
    twitter: { card: "summary_large_image", title: socialTitle, description: socialDescription },
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
  };
}

/** A standalone topic page outside the game, list and country families. */
interface TopicPageSeo {
  /** Path from the site root, e.g. `/world-map-quiz`. */
  path: string;
  locale?: Locale;
  /** Full <title>, already ending in "| Countrivo". */
  title: string;
  description: string;
  /** A shorter social title; defaults to the page title. */
  ogTitle?: string;
  /** Defaults to the site card. */
  image?: ShareImage;
}

export function buildTopicMetadata({ path, locale, title, description, ogTitle, image = "site" }: TopicPageSeo): Metadata {
  return buildPageMetadata({ path, locale, title: { absolute: title }, description, ogTitle, image });
}
