import type { Metadata } from "next";
import { getDailyGames } from "@/lib/data/registry";
import { numberWord } from "@/ui/result-format";
import { SITE_URL } from "./site";

const DAILY_COUNT = getDailyGames().length;
const DAILY_WORD = numberWord(DAILY_COUNT) ?? String(DAILY_COUNT);

/** `Nine`: the number of daily games as a word that can open a sentence, counted from the registry. */
export const DAILY_COUNT_WORD = `${DAILY_WORD[0].toUpperCase()}${DAILY_WORD.slice(1)}`;

/** The alt text of the site card; `src/app/opengraph-image.tsx` exports the same constant. */
export const SITE_CARD_ALT = `Countrivo · ${DAILY_COUNT_WORD} short geography games, new every day`;

/** A plain string takes the root template (" | Countrivo"); `{ absolute }` is used as written. */
export type PageTitle = string | { absolute: string };

type OpenGraphImages = NonNullable<NonNullable<Metadata["openGraph"]>["images"]>;

/**
 * Where a page's share image comes from. A page-level `openGraph` replaces the block it
 * inherits, image included, so every page has to say:
 * - `"site"` names the root card explicitly;
 * - `"own"` means an `opengraph-image.tsx` sits in the page's own directory, and Next adds it;
 * - `{ inherited }` passes on the images a parent segment resolved (`(await parent).openGraph?.images`).
 */
export type ShareImage = "site" | "own" | { inherited: OpenGraphImages };

export interface PageSeo {
  /** Path from the site root, e.g. `/countries/japan`. */
  path: string;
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

const SITE_CARD = { url: "/opengraph-image", width: 1200, height: 630, type: "image/png", alt: SITE_CARD_ALT };

export function plainTitle(title: PageTitle): string {
  return typeof title === "string" ? title : title.absolute;
}

/** Canonical, Open Graph and Twitter metadata in the shape `buildGameMetadata` gives the game landings. */
export function buildPageMetadata({ path, title, description, ogTitle, ogDescription, image, noindex }: PageSeo): Metadata {
  const socialTitle = ogTitle ?? plainTitle(title);
  const socialDescription = ogDescription ?? description;
  const images = image === "site" ? [SITE_CARD] : image === "own" ? null : image.inherited;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: "Countrivo",
      url: `${SITE_URL}${path}`,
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
export interface TopicPageSeo {
  /** Path from the site root, e.g. `/world-map-quiz`. */
  path: string;
  /** Full <title>, already ending in "| Countrivo". */
  title: string;
  description: string;
  /** A shorter social title; defaults to the page title. */
  ogTitle?: string;
  /** Defaults to the site card. */
  image?: ShareImage;
}

export function buildTopicMetadata({ path, title, description, ogTitle, image = "site" }: TopicPageSeo): Metadata {
  return buildPageMetadata({ path, title: { absolute: title }, description, ogTitle, image });
}
