import "server-only";

import type { Metadata, ResolvedMetadata } from "next";
import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { PartyCard } from "@/features/party/party-card";
import { DayFresh } from "@/features/play/day-fresh";
import { dayStamp } from "@/features/play/day-stamp";
import { openGameBoard } from "@/features/play/game-board";
import { DayDone } from "@/features/play/result/day-done";
import { dailyRefs } from "@/features/play/server";
import { PlaySite } from "@/features/shell/site-frame";
import { WeeklyCard } from "@/features/weekly/weekly-card";
import { gamePresentation } from "@/content/table";
import type { DailyRef } from "@/games/types";
import { localePath, type Locale, type Localized } from "@/i18n/locale";
import { dateOffset, readActivity, type DailyActivity } from "@/lib/daily-activity";
import { getAllGames } from "@/lib/data/games";
import { dayView, EMPTY_DAY } from "@/lib/day-table";
import { gameHref } from "@/lib/game-href";
import { buildPageMetadata } from "@/lib/seo/page-metadata";
import { APP_STORE_URL, SITE_URL } from "@/lib/seo/site";
import { buildDayShareText } from "@/lib/share";
import { deviceDailySessionRows } from "@/server/anonymous-runs";
import { getClock } from "@/server/clock";
import { dayTable, todayView } from "@/server/day-table";
import { getEdition } from "@/server/edition";
import { parseProgress, progressCookieName, readDone } from "@/server/progress";
import type { DayView } from "@/types/day";
import { ArrowUpRightIcon } from "@/ui/icons/arrow-up-right";
import { ChevronRightIcon } from "@/ui/icons/chevron-right";
import { NavigationLink } from "@/ui/navigation-link";
import { PageMain } from "@/ui/page-main";
import { aboutMinutes, sentenceNumber } from "@/ui/result-format";
import { SiteFoot } from "@/ui/site-foot";
import { BoardGlide } from "./board-glide";
import { BoardKeeper } from "./board-keeper";
import { DayResults } from "./day-results";
import { DayTurn } from "./day-turn";
import { GameTiles } from "./game-tiles";
import { HomePractice } from "./home-practice";
import { HomeTable } from "./home-table";
import { YesterdayAnswers } from "./yesterday-answers";
import "./home.css";

/** What the address of the home may ask for: `?game=pinpoint` puts that daily on the page. */
export interface HomeSearch {
  game?: string | string[];
}

interface Words {
  title: string;
  description: string;
  /** The first lines of the page for a device that has not played today; `minutes` is all nine together, as `aboutMinutes` says it. */
  first: (minutes: string) => { title: string; line: string };
  back: (minutes: string) => { title: string; line: string };
  streak: (days: number) => { title: string; line: string };
  done: string;
  closedTitle: string;
  closed: string;
  again: string;
  games: string;
  gamesDone: string;
  yesterday: string;
  archive: string;
  app: string;
  list: string;
}

const TEXT: Localized<Words> = {
  en: {
    title: "Countrivo: Free Geography Games & Daily Country Puzzles",
    description: "Nine short geography games a day, and today’s leaderboard beside them. Higher or Lower, GeoWordle, Flag Quiz, Pinpoint, Size Up and more. Free, no account.",
    first: minutes => ({ title: "Nine geography games a day", line: `Free, no\u00a0account, ${minutes} in all` }),
    back: minutes => ({ title: "Today’s nine games", line: `New since midnight, ${minutes} in all` }),
    streak: days => ({ title: "Today’s nine games", line: days === 1 ? "Played yesterday. Today makes day 2." : `${sentenceNumber(days)} days in a row. Today makes ${days + 1}.` }),
    done: "Done for today",
    closedTitle: "Nine geography games a day",
    closed: "Today’s game could not be opened just now. All nine are below.",
    again: "Try again",
    games: "All nine games",
    gamesDone: "Your nine results",
    yesterday: "Yesterday’s answers",
    archive: "Every past day",
    app: "Also on iPhone: Countrivo in the App Store",
    list: "Countrivo geography games",
  },
  de: {
    title: "Countrivo: Geografie-Spiele, jeden Tag neun kurze Runden",
    description: "Neun kurze Geografie-Spiele am Tag, daneben die Bestenliste von heute. Higher or Lower, GeoWordle, Flag Quiz, Pinpoint und mehr. Kostenlos, ohne Konto.",
    first: minutes => ({ title: "Neun Geografie-Spiele am Tag", line: `Kostenlos, ohne\u00a0Konto, ${minutes}` }),
    back: minutes => ({ title: "Die neun Spiele von heute", line: `Neu seit Mitternacht, ${minutes}` }),
    streak: days => ({ title: "Die neun Spiele von heute", line: days === 1 ? "Gestern gespielt. Heute wird es Tag 2." : `${sentenceNumber(days, "de")} Tage in Folge. Heute wird es Tag ${days + 1}.` }),
    done: "Für heute fertig",
    closedTitle: "Neun Geografie-Spiele am Tag",
    closed: "Das Spiel von heute ließ sich gerade nicht öffnen. Alle neun findest du unten.",
    again: "Noch einmal versuchen",
    games: "Alle neun Spiele",
    gamesDone: "Deine neun Ergebnisse",
    yesterday: "Die Antworten von gestern",
    archive: "Alle vergangenen Tage",
    app: "Auch fürs iPhone: Countrivo im App Store",
    list: "Geografie-Spiele von Countrivo",
  },
};

/**
 * A shared link to the home is a link to the site: it keeps the social title, text and card of its
 * language's root layout (`site`, the parent's Open Graph block) and adds its own address.
 */
export function homeMetadata(locale: Locale, site: ResolvedMetadata["openGraph"]): Metadata {
  const t = TEXT[locale];
  return buildPageMetadata({
    path: "/", locale, title: { absolute: t.title }, description: t.description,
    ogTitle: site?.title.absolute, ogDescription: site?.description,
    image: site?.images?.length ? { inherited: site.images } : "site",
  });
}

const one = (value: string | string[] | undefined): string | undefined => typeof value === "string" ? value : undefined;

/** The streak a device brings into today: the cookie counts it up to yesterday until today's first game is finished. */
function streakBefore(activity: DailyActivity, dateKey: string): number {
  return activity.days.includes(dateKey) || activity.days.includes(dateOffset(dateKey, -1)) ? activity.current : 0;
}

/**
 * The home: the next open game of the day, ready to play with the first tap, and the day around it.
 * Order below the board: today's leaderboard, the nine games, this week's place and the party,
 * practice, yesterday's answers, the app. Looking at the page writes nothing: a run starts with the first move.
 */
export async function HomePage({ locale, search }: { locale: Locale; search: HomeSearch }): Promise<ReactNode> {
  const t = TEXT[locale];
  // Without the edition of today's boards (the database is away) nothing of the day can be opened:
  // the page then stands with its nine tiles and says so in one sentence.
  const [clock, edition, jar] = await Promise.all([getClock(), orElse(getEdition, null), cookies()]);
  const dailies = dailyRefs();
  const rows = edition === null ? [] : await orElse(() => deviceDailySessionRows(clock.dateKey, edition), []);
  const scores: Record<string, string> = edition === null ? {} : { ...readDone(jar, clock.dateKey, edition) };
  for (const row of rows) if (row.status === "complete" && row.score_display) scores[row.game_slug] = row.score_display;
  const open = new Set(rows.filter(row => row.status === "open" && row.revision > 0).map(row => row.game_slug));
  // A board that keeps its moves in this browser until it is finished leaves a progress cookie instead of a session row.
  for (const daily of dailies) {
    const kept = parseProgress(jar.get(progressCookieName(daily.slug))?.value ?? "");
    if (kept && kept.dateKey === clock.dateKey && kept.edition === edition && kept.log) open.add(daily.slug);
  }
  const played = dailies.filter(daily => scores[daily.slug]);
  const asked = one(search.game);
  const chosen = dailies.find(daily => daily.slug === asked);
  // A board in progress first, then the next open one in the order of the chain.
  const next = chosen ?? dailies.find(daily => !scores[daily.slug] && open.has(daily.slug)) ?? dailies.find(daily => !scores[daily.slug]);
  const activity = readActivity(jar.get("cv_activity")?.value, clock.dateKey);
  const streak = streakBefore(activity, clock.dateKey);
  const untouched = !played.length && !open.size;
  // All nine together, said the way the chain beside a game says it.
  const seconds = dailies.reduce((sum, daily) => sum + (gamePresentation(daily.slug)?.seconds ?? 60), 0);
  const minutes = aboutMinutes(seconds, locale);
  const slugs = dailies.map(daily => daily.slug);
  const day = await orElse(() => todayView(null), dayView(EMPTY_DAY(clock.dateKey, false), slugs, null));
  // `of` counts this device, played or not.
  const others = day.available ? day.you.of - 1 : 0;
  const intro = !untouched ? undefined : streak >= 1 ? t.streak(streak) : activity.played > 0 ? t.back(minutes) : t.first(minutes);
  const board = next && edition !== null ? await boardOrNull(next, locale, intro) : null;
  // Before the third other player of the day, yesterday's table keeps the page company.
  const lonely = day.available && others < 3;
  const yesterday = lonely ? await orElse(() => yesterdayView(clock.dateKey), null) : null;
  const share = buildDayShareText(clock.dateKey, played.map(daily => ({ title: daily.title, score: scores[daily.slug] })), locale, day.available && day.you.rank ? { rank: day.you.rank, of: day.you.of, points: day.you.points } : null);

  const top = board ?? (next || edition === null
    ? <section className="home-closed">
        <h1>{t.closedTitle}</h1>
        {/* A plain link: the retry has to be a new request, not a page the router still holds. */}
        <p role="status">{t.closed} <a href={localePath(locale, "/")}>{t.again}</a></p>
      </section>
    : <section className="home-done">
        <h1>{t.done}</h1>
        <DayTurn resetAt={clock.resetAt} serverNow={clock.now} />
        <DayDone dailies={dailies} streak={activity.current} day={day} share={share} resetAt={clock.resetAt} serverNow={clock.now} source="home" />
      </section>);

  const jsonLd = {
    "@context": "https://schema.org", "@type": "ItemList", name: t.list, inLanguage: locale,
    itemListElement: getAllGames().map((game, index) => ({ "@type": "ListItem", position: index + 1, name: game.title, url: `${SITE_URL}${localePath(locale, gameHref(game.slug))}` })),
  };

  return <PlaySite locale={locale}><PageMain>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    {/* The key is the address: a finished game renews this page, and the board it was played on must stay. */}
    {/* Around the keeper: a home the router kept from before a move is asked for again, and its board starts from what the server knows now. */}
    <DayFresh dateKey={clock.dateKey} stamp={dayStamp(rows)}><BoardKeeper key={chosen?.slug ?? ""}>{top}</BoardKeeper></DayFresh>
    <BoardGlide />
    <div className="home-below table-home">
      <HomeTable day={day} yesterday={yesterday} />
      <section className="home-block" aria-labelledby="home-games">
        <h2 id="home-games" className="home-h">{next ? t.games : t.gamesDone}</h2>
        {next
          ? <GameTiles locale={locale} dailies={dailies} day={day} scores={scores} open={open} current={board ? next.slug : undefined} />
          : <DayResults locale={locale} dailies={dailies} day={day} scores={scores} />}
      </section>
      <div className="home-pair"><WeeklyCard locale={locale} /><PartyCard locale={locale} /></div>
      <HomePractice locale={locale} />
      <section className="home-block" aria-labelledby="home-yesterday">
        <h2 id="home-yesterday" className="home-h">{t.yesterday}</h2>
        <YesterdayAnswers locale={locale} dateKey={clock.dateKey} />
        <NavigationLink href="/archive" className="home-link">{t.archive}<ChevronRightIcon size={16} /></NavigationLink>
      </section>
      <p className="home-app"><a className="app-store-link" href={APP_STORE_URL} rel="noopener">{t.app}<ArrowUpRightIcon size={16} /></a></p>
    </div>
    </PageMain><div className="home-below home-foot"><SiteFoot feedback={false} /></div>
  </PlaySite>;
}

/** A board that cannot be opened (the database is away) must not take the page with it. */
/** A read that may fail while the database is away: the page then shows what it has. */
async function orElse<T>(read: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await read();
  } catch (error) {
    unstable_rethrow(error);
    console.error("[home] a read failed", error);
    return fallback;
  }
}

async function boardOrNull(next: DailyRef, locale: Locale, intro: { title: string; line: string } | undefined): Promise<ReactNode> {
  try {
    return await openGameBoard({ slug: next.slug, locale, query: { mode: "daily" }, embedded: true, intro });
  } catch (error) {
    unstable_rethrow(error);
    console.error(`[home] the board of ${next.slug} could not be opened`, error);
    return null;
  }
}

/** Yesterday's table of all nine as this device sees it; null when it cannot be read or nobody played. */
async function yesterdayView(dateKey: string): Promise<DayView | null> {
  const table = await dayTable(dateOffset(dateKey, -1));
  if (!table.available || !table.players.length) return null;
  return dayView(table, dailyRefs().map(daily => daily.slug), null);
}
