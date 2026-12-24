import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound, permanentRedirect, unstable_rethrow } from "next/navigation";
import { isPlayable } from "@/games/registry";
import type { PlayableSlug } from "@/games/types";
import { localePath, type Locale, type Localized } from "@/i18n/locale";
import { getGameBySlug } from "@/lib/data/games";
import { gameHref, isDailyGame } from "@/lib/game-href";
import { GameArticle } from "@/features/seo/game-article";
import { PlaySite } from "@/features/shell/site-frame";
import { PageMain } from "@/ui/page-main";
import { SiteFoot } from "@/ui/site-foot";
import { DayFresh } from "./day-fresh";
import { openGameBoard, todayStamp, type BoardQuery } from "./game-board";

/** The query of a play address as Next hands it over: a repeated key arrives as a list. */
export type PlaySearch = Partial<Record<keyof BoardQuery, string | string[]>>;

const one = (value: string | string[] | undefined): string | undefined => typeof value === "string" ? value : undefined;

const TEXT: Localized<{ play: string; closed: string; again: string }> = {
  en: { play: "Play", closed: "Today’s board could not be opened just now.", again: "Try again" },
  de: { play: "Spielen", closed: "Das Spiel ließ sich gerade nicht öffnen.", again: "Noch einmal versuchen" },
};

/**
 * A game on its own address: the board first, ready to play, and what there is to know about the
 * game below it. This is the page Google, a shared link and the home all open. When the board
 * cannot be opened the page still answers with everything else.
 */
export async function GamePage({ slug, locale, challenge }: { slug: string; locale: Locale; challenge?: string | string[] }): Promise<ReactNode> {
  if (!isPlayable(slug)) notFound();
  return <PlaySite locale={locale}>
    <PageMain>{isDailyGame(slug)
      // Opened first, so the stamp reads this device's rows from the same request and not once more.
      ? await boardOrNotice(slug, locale, one(challenge)).then(async board => <DayFresh {...await todayStamp()}>{board}</DayFresh>)
      : await boardOrNotice(slug, locale, one(challenge))}
    <GameArticle slug={slug} locale={locale} /></PageMain>
    <SiteFoot />
  </PlaySite>;
}

async function boardOrNotice(slug: PlayableSlug, locale: Locale, challenge?: string): Promise<ReactNode> {
  try {
    return await openGameBoard({ slug, locale, query: { mode: isDailyGame(slug) ? "daily" : "practice", challenge } });
  } catch (error) {
    unstable_rethrow(error);
    console.error(`[play] the board of ${slug} could not be opened`, error);
    const text = TEXT[locale];
    return <div className="play play-closed" data-game={slug}>
      <h1 className="t-h3">{getGameBySlug(slug)?.title}</h1>
      {/* A plain link: the retry has to be a new request, not a page the router still holds. */}
      <p className="t-body" role="status">{text.closed} <a href={localePath(locale, gameHref(slug))}>{text.again}</a></p>
    </div>;
  }
}

/** Practice of a daily game, an archived day, a filtered board. Today's daily has one address, the game's own. */
export async function PlayPage({ slug, locale, search }: { slug: string; locale: Locale; search: PlaySearch }): Promise<ReactNode> {
  if (!isPlayable(slug)) notFound();
  const query: BoardQuery = { mode: one(search.mode), date: one(search.date), country: one(search.country), stat: one(search.stat), region: one(search.region), resume: one(search.resume), challenge: one(search.challenge) };
  // Permanent: the bare play address was where a daily was played before the rebuild, and old links to it should count for the game's page.
  if (isDailyGame(slug) && query.mode !== "practice" && !query.date) permanentRedirect(localePath(locale, gameHref(slug, "daily", query.challenge ? { challenge: query.challenge } : {})));
  return <PlaySite locale={locale}><PageMain>{await openGameBoard({ slug, locale, query })}</PageMain><SiteFoot feedback={false} /></PlaySite>;
}

export function playPageMetadata(slug: string, locale: Locale): Metadata {
  const title = getGameBySlug(slug)?.title;
  return { title: title ? `${title} · ${TEXT[locale].play}` : TEXT[locale].play, robots: { index: false, follow: true } };
}
