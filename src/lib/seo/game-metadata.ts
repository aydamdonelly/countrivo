import type { Metadata } from "next";
import { getGameBySlug } from "@/lib/data/registry";
import { dateModifiedFor } from "@/lib/seo/last-modified";
import { languageAlternates, openGraphPlace } from "@/lib/seo/page-metadata";
import type { Locale, Localized } from "@/i18n/locale";

/**
 * What a search result says about a game, in both languages. A title is the game's name plus what
 * it is in the words people type (Search Console, 24 November to 21 December 2026: "geo wordle",
 * "wordle geo", "195-0", "guess the stat" bring impressions and few clicks) and ends with
 * "| Countrivo"; with the brand it stays under 65 characters, the width a result shows. A
 * description answers the search in its first sentence and stays within 158 characters. German
 * titles keep the English name of the game and say in German what it is. Every fact comes from
 * the game definitions: no invented numbers.
 *
 * Capital Quiz is the exception to "the words people type": the page for the search "world capitals
 * quiz" is /quiz/capital-cities, which holds the same board and the full list of answers. The game's
 * own page speaks of the game by its name and links there, so the two do not answer one search.
 * Country Draft keeps "Can You Go 195-0?" in its English title until the owner decides otherwise.
 */
interface GameSeoText {
  /** Full <title>, ends with "| Countrivo". */
  title: string;
  /** Meta description, the search snippet. */
  description: string;
}

interface GameSeoEntry {
  /** schema.org VideoGame genre. */
  genre: string;
  /** schema.org playMode. */
  playMode: string;
  text: Localized<GameSeoText>;
}

interface GameSeo extends GameSeoText {
  genre: string;
  playMode: string;
}

const GAME_SEO: Record<string, GameSeoEntry> = {
  "geo-wordle": {
    genre: "Geography Puzzle",
    playMode: "SinglePlayer",
    text: {
      en: {
        title: "GeoWordle: Guess the Country in 6 Tries, Daily | Countrivo",
        description: "Geo Wordle, the Wordle of geography: guess the hidden country in six tries with distance and direction clues. New country every day, unlimited practice, free.",
      },
      de: {
        title: "GeoWordle auf Deutsch: Land erraten in 6 Versuchen | Countrivo",
        description: "GeoWordle auf Deutsch: Errate das gesuchte Land in sechs Versuchen, mit Entfernung und Richtung als Hinweis. Jeden Tag ein neues Land, kostenlos, ohne Konto.",
      },
    },
  },
  "country-draft": {
    genre: "Geography Strategy",
    playMode: "SinglePlayer",
    text: {
      en: {
        title: "Country Draft: World Draft Game, Can You Go 195-0? | Countrivo",
        description: "A daily world draft in the 195-0 style: draft five famous people into cabinet jobs and see how much of the world they win, out of 195. Free, no account.",
      },
      de: {
        title: "Country Draft: fünf Berühmte wählen, die Welt erobern | Countrivo",
        description: "Das Draft-Spiel im Stil von 195-0: Wähle fünf berühmte Menschen, gib jedem ein Amt und sieh, wie viel von der Welt sie holen. Täglich neu, kostenlos.",
      },
    },
  },
  "blind-pick": {
    genre: "Geography Strategy",
    playMode: "SinglePlayer",
    text: {
      en: {
        title: "Blind Pick: Eight Countries, Eight World Rankings | Countrivo",
        description: "Eight countries arrive one at a time. Put each on the world ranking where it stands highest, with one undo. New board every day and unlimited practice, free.",
      },
      de: {
        title: "Blind Pick: acht Länder, acht Ranglisten | Countrivo",
        description: "Acht Länder kommen einzeln. Setz jedes auf die Rangliste, in der es am weitesten oben steht, mit einem Zug zurück. Jeden Tag eine neue Runde, kostenlos.",
      },
    },
  },
  "flag-quiz": {
    genre: "Geography Quiz",
    playMode: "SinglePlayer",
    text: {
      en: {
        title: "Flag Quiz: Guess the Flag in 20 Seconds, Daily | Countrivo",
        description: "Guess the flag: how many can you name in 20 seconds? Four names per flag, a wrong answer costs 2 seconds. Same flags for everyone each day. Free, no account.",
      },
      de: {
        title: "Flag Quiz: Flaggen-Quiz gegen die Uhr, täglich neu | Countrivo",
        description: "Flaggen-Quiz in 20 Sekunden: Wie viele erkennst du? Vier Länder zur Wahl, ein Fehler kostet 2 Sekunden. Jeden Tag dieselben Flaggen für alle, kostenlos.",
      },
    },
  },
  "higher-or-lower": {
    genre: "Geography Ranking",
    playMode: "SinglePlayer",
    text: {
      en: {
        title: "Higher or Lower: the Daily Geography Game | Countrivo",
        description: "Is the next country higher or lower? Ten calls a day on one number, from population to area and GDP. A wrong call does not end it. Free, no account.",
      },
      de: {
        title: "Higher or Lower: Mehr oder weniger? Ländervergleich | Countrivo",
        description: "Hat das nächste Land mehr oder weniger? Zehn Vergleiche am Tag zu einer Zahl, von Einwohnern bis Fläche. Ein Fehler beendet nichts. Kostenlos, ohne Anmeldung.",
      },
    },
  },
  "stat-guesser": {
    genre: "Geography Trivia",
    playMode: "SinglePlayer",
    text: {
      en: {
        title: "Stat Guesser: Guess the Stat of a Country, Daily | Countrivo",
        description: "Guess the stat: how many people live in Brazil, how much forest covers Finland? Slide to your guess, closer scores more. Five numbers a day, free.",
      },
      de: {
        title: "Stat Guesser: Zahlen über Länder schätzen, täglich | Countrivo",
        description: "Schätz die Zahl: Wie viele Menschen leben in Brasilien, wie viel Wald hat Finnland? Je näher, desto mehr Punkte. Fünf Zahlen am Tag, kostenlos, ohne Konto.",
      },
    },
  },
  "speed-flags": {
    genre: "Geography Speed",
    playMode: "SinglePlayer",
    text: {
      en: {
        title: "Speed Flags: Name Flags Against a 30-Second Clock | Countrivo",
        description: "Thirty seconds and two names per flag: how many do you get right? A wrong answer costs three seconds. Play as often as you like. Free, no account.",
      },
      de: {
        title: "Speed Flags: Flaggen erraten in 30 Sekunden | Countrivo",
        description: "Dreißig Sekunden, zwei Länder pro Flagge: Wie viele Flaggen errätst du? Ein Fehler kostet drei Sekunden. So oft du willst, kostenlos und ohne Anmeldung.",
      },
    },
  },
  "size-up": {
    genre: "Geography Quiz",
    playMode: "SinglePlayer",
    text: {
      en: {
        title: "Size Up: Compare Country Sizes at True Scale | Countrivo",
        description: "How big is Algeria next to Germany? Size a country by eye beside a well-known one, then see its true outline. Five countries a day, free, no account.",
      },
      de: {
        title: "Size Up: Größe von Ländern vergleichen und schätzen | Countrivo",
        description: "Wie groß ist Algerien neben Deutschland? Zieh ein Land auf seine wahre Größe und sieh dann den echten Umriss. Fünf Länder am Tag, kostenlos, ohne Anmeldung.",
      },
    },
  },
  "capital-quiz": {
    genre: "Geography Quiz",
    playMode: "SinglePlayer",
    text: {
      en: {
        title: "Capital Quiz: Ten Countries, Four Cities Each | Countrivo",
        description: "Capital Quiz is a practice game: a country is named, you pick its capital from four nearby cities. Ten countries a round, the world or one continent. Free.",
      },
      de: {
        title: "Capital Quiz: zehn Länder, je vier Städte zur Wahl | Countrivo",
        description: "Capital Quiz ist ein Übungsspiel: Ein Land wird genannt, du findest seine Hauptstadt unter vier Städten. Zehn Länder pro Runde, die Welt oder ein Kontinent.",
      },
    },
  },
  "flag-mixer": {
    genre: "Geography Puzzle",
    playMode: "SinglePlayer",
    text: {
      en: {
        title: "Flag Mixer: Mix the Flag Colour by Eye | Countrivo",
        description: "A daily flag colour game: one colour of a flag is wrong. Mix it back with three sliders and see how close your shade was. Five flags a day, free.",
      },
      de: {
        title: "Flag Mixer: Flaggenfarben mischen, täglich neu | Countrivo",
        description: "Eine Farbe der Flagge stimmt nicht. Misch sie mit drei Reglern aus dem Gedächtnis zurück und sieh, wie nah du warst. Fünf Flaggen am Tag, kostenlos.",
      },
    },
  },
  "pinpoint": {
    genre: "Geography Map Game",
    playMode: "SinglePlayer",
    text: {
      en: {
        title: "Pinpoint: Daily Map Game, Find 5 Countries on a Map | Countrivo",
        description: "Find five countries on a blank world map. The closer your pin, the more points, and the last one counts double. New every day, free, plus unlimited practice.",
      },
      de: {
        title: "Pinpoint: Länder auf der Weltkarte finden, täglich | Countrivo",
        description: "Finde fünf Länder auf einer leeren Weltkarte. Je näher dein Pin, desto mehr Punkte, das letzte Land zählt doppelt. Jeden Tag neu, kostenlos, ohne Anmeldung.",
      },
    },
  },
};

function getGameSeo(slug: string, locale: Locale = "en"): GameSeo {
  const seo = GAME_SEO[slug];
  if (seo) return { genre: seo.genre, playMode: seo.playMode, ...seo.text[locale] };
  // Defensive fallback for an unseeded slug: uses the registry copy directly.
  const game = getGameBySlug(slug);
  const title = game?.title ?? slug;
  return { title: `${title} | Countrivo`, description: game?.description ?? game?.shortDescription ?? title, genre: "Geography Game", playMode: "SinglePlayer" };
}

/** Every title and description of both languages, for the fingerprint of a game page and the metadata check. */
export function gameSeoTexts(slug: string): Localized<GameSeoText> | null {
  return GAME_SEO[slug]?.text ?? null;
}

/**
 * Page metadata of a game's address: its title and description, the canonical of its language and
 * the language pair. Open Graph and Twitter carry the search title, so a shared link and a search
 * result describe the page in the same words.
 */
export function buildGameMetadata(slug: string, locale: Locale = "en"): Metadata {
  const seo = getGameSeo(slug, locale);
  const path = `/games/${slug}`;
  return {
    // seo.title already includes "| Countrivo"; `absolute` keeps the layout from adding the brand again.
    title: { absolute: seo.title },
    description: seo.description,
    alternates: languageAlternates(path, locale),
    openGraph: { type: "website", siteName: "Countrivo", ...openGraphPlace(path, locale), title: seo.title, description: seo.description },
    twitter: { card: "summary_large_image", title: seo.title, description: seo.description },
  };
}

/** What the VideoGame node of a game page says, from the same source as the metadata. */
export interface GameJsonLdData {
  name: string;
  description: string;
  /** Path without a language, `/games/{slug}`. */
  path: string;
  genre: string;
  playMode: string;
  /** Same instant as the sitemap <lastmod> for /games/{slug}. */
  dateModified: string;
}

export function buildGameJsonLd(slug: string, locale: Locale = "en"): GameJsonLdData {
  const seo = getGameSeo(slug, locale);
  return {
    name: getGameBySlug(slug)?.title ?? slug,
    description: seo.description,
    path: `/games/${slug}`,
    genre: seo.genre,
    playMode: seo.playMode,
    dateModified: dateModifiedFor(`game:${slug}`),
  };
}
