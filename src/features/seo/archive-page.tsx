import type { ReactNode } from "react";
import { gamePresentation, tableGames } from "@/content/table";
import { fullResult } from "@/features/play/shell/board-words";
import { NextStep } from "@/features/social/next-step";
import { DayCalendar, playLevel } from "@/features/you/day-calendar";
import { DATE_TAG, type Locale, type Localized } from "@/i18n/locale";
import { dateOffset } from "@/lib/daily-activity";
import { getDailyGames } from "@/lib/data/games";
import { daysOf, shiftMonth, validDay, validMonth } from "@/lib/you-stats";
import { deviceDailyRows } from "@/server/anonymous-runs";
import { getClock } from "@/server/clock";
import { dayTable } from "@/server/day-table";
import { getEdition } from "@/server/edition";
import { boardDays, deviceHistory } from "@/server/you";
import { Clay, gameClayFrame } from "@/ui/clay";
import { ChevronLeftIcon } from "@/ui/icons/chevron-left";
import { ChevronRightIcon } from "@/ui/icons/chevron-right";
import { Link } from "@/ui/link";
import { boardDate } from "@/ui/result-format";
import { PageMain } from "@/ui/page-main";
import { SiteFoot } from "@/ui/site-foot";
import "./archive.css";

interface Words {
  title: string;
  gameTitle: (game: string) => string;
  lead: (since: string | null) => string;
  gameLead: (game: string) => string;
  byGame: string;
  allGames: string;
  earlier: string;
  later: string;
  pickDay: string;
  played: (done: number, of: number) => string;
  playedGame: (result: string | null) => string;
  none: string;
  play: string;
  playLabel: (game: string, day: string) => string;
  again: string;
  notPlayed: string;
  yours: string;
  board: string;
  noBoard: (game: string) => string;
  empty: string;
  unread: string;
  practice: string;
  legend: readonly [string, string];
  legendGame: readonly [string, string];
  today: string;
}

const WORDS: Localized<Words> = {
  en: {
    title: "Archive", gameTitle: game => `${game} archive`,
    lead: since => `Every day${since ? ` since ${since}` : ""}, exactly as it was played. Pick a day and play it. Free, never ranked.`,
    gameLead: game => `Every past ${game}, exactly as it was played. Pick a day and play it. Free, never ranked.`,
    byGame: "One game only", allGames: "All nine games", earlier: "Earlier months", later: "Later months", pickDay: "Pick a day",
    played: (done, of) => done ? `You played ${done} of ${of}` : `${of} games to play`, playedGame: result => result ? `Your result: ${result}` : "Not played yet",
    none: "no games played", play: "Play", playLabel: (game, day) => `Play ${game}, ${day}`, again: "Play again", notPlayed: "not played", yours: "Your result",
    board: "Leaderboard of this day", noBoard: game => `${game} had no daily game that day.`,
    empty: "Today’s games join the archive after midnight. Until then there is plenty to practice.", unread: "The archive cannot be opened right now. Try again in a moment.",
    practice: "Practice instead", legend: ["Your games", "all nine"], legendGame: ["Not played", "played"], today: "Today is still running. It joins the archive at midnight.",
  },
  de: {
    title: "Archiv", gameTitle: game => `${game}: Archiv`,
    lead: since => `Jeder Tag${since ? ` seit dem ${since}` : ""}, genau so, wie er gespielt wurde. Such dir einen aus und spiel ihn nach. Kostenlos und ohne Wertung.`,
    gameLead: game => `Jedes vergangene ${game}, genau so, wie es gespielt wurde. Such dir einen Tag aus und spiel ihn nach. Kostenlos und ohne Wertung.`,
    byGame: "Nur ein Spiel", allGames: "Alle neun Spiele", earlier: "Frühere Monate", later: "Spätere Monate", pickDay: "Tag wählen",
    played: (done, of) => done ? `Du hast ${done} von ${of} gespielt` : `${of} Spiele zum Nachspielen`, playedGame: result => result ? `Dein Ergebnis: ${result}` : "Noch nicht gespielt",
    none: "nichts gespielt", play: "Spielen", playLabel: (game, day) => `${game} spielen, ${day}`, again: "Noch einmal", notPlayed: "nicht gespielt", yours: "Dein Ergebnis",
    board: "Bestenliste dieses Tages", noBoard: game => `An dem Tag gab es kein ${game}.`,
    empty: "Die Spiele von heute kommen um Mitternacht ins Archiv. Bis dahin gibt es genug zum Üben.", unread: "Das Archiv ist gerade nicht erreichbar. Versuch es gleich noch einmal.",
    practice: "Lieber üben", legend: ["Deine Spiele", "alle neun"], legendGame: ["Nicht gespielt", "gespielt"], today: "Heute läuft noch. Um Mitternacht kommt der Tag ins Archiv.",
  },
};

interface ArchivePageProps {
  /** One game's archive; left out for all nine. */
  slug?: string;
  locale?: Locale;
  /** `?day=2026-12-20`: the day whose games are listed. */
  day?: string;
  /** `?month=2026-11`: the newest month on screen. */
  month?: string;
}

/**
 * The archive: a calendar of every closed day, grey by how much of it this device has played. A day opens the short
 * list of its games, each with "Play" and your own result. Only days before today; today's games are never here.
 */
export async function ArchivePage({ slug, locale = "en", day: askedDay, month: askedMonth }: ArchivePageProps): Promise<ReactNode> {
  const t = WORDS[locale];
  const clock = await getClock(), today = clock.dateKey, yesterday = dateOffset(today, -1);
  const [archive, history, table, ownToday] = await Promise.all([
    boardDays(), deviceHistory(), dayTable(today),
    getEdition().then(edition => deviceDailyRows(today, edition)).catch(() => []),
  ]);
  const order = getDailyGames().map(game => game.slug);
  const game = slug ? gamePresentation(slug, locale) : undefined;
  const has = (day: string) => slug ? archive.days[day]?.includes(slug) ?? false : (archive.days[day]?.length ?? 0) > 0;
  const days = Object.keys(archive.days).filter(has).sort();
  const first = days[0] ?? null, last = days[days.length - 1] ?? null;
  const mine = daysOf(history.runs);

  const day = validDay(askedDay) && has(askedDay) ? askedDay : last;
  const lastMonth = (last ?? yesterday).slice(0, 7), firstMonth = (first ?? yesterday).slice(0, 7);
  const wanted = validMonth(askedMonth) ? askedMonth : (day ?? yesterday).slice(0, 7);
  const month = wanted > lastMonth ? lastMonth : wanted < firstMonth ? firstMonth : wanted;
  const base = slug ? `/games/${slug}/archive` : "/archive";
  const href = (target: { day?: string | null; month?: string }) => {
    const query = [target.day ? `day=${target.day}` : "", target.month ? `month=${target.month}` : ""].filter(Boolean).join("&");
    return query ? `${base}?${query}` : base;
  };
  const sinceText = first ? new Intl.DateTimeFormat(DATE_TAG[locale], { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${first}T12:00:00Z`)).replace(/ /g, "\u00a0") : null;
  // The newest month first in the markup: a phone shows that one, a desktop the two before it as well.
  const months = [month, shiftMonth(month, -1), shiftMonth(month, -2)].filter(one => one >= firstMonth);
  const frame = game ? gameClayFrame(game.clay, game.done) : undefined;

  return <><PageMain className="arc" data-game={slug}>
    <header className="arc-head">
      {game && frame ? <span className="arc-plate" aria-hidden="true"><Clay object={game.clay} state={frame.state} tone={frame.tone} sizes="56px" loading="eager" /></span>
        : <span className="arc-plate arc-plate-all" aria-hidden="true"><Clay object="cl-23" state="open" sizes="56px" loading="eager" /></span>}
      <div><h1>{game ? t.gameTitle(game.title) : t.title}</h1><p>{game ? t.gameLead(game.title) : t.lead(sinceText)}</p></div>
    </header>
    {!archive.available ? <p className="arc-empty">{t.unread}</p> : !days.length ? <p className="arc-empty">{t.empty}</p> : <div className="arc-body">
      <section className="arc-cal" aria-label={t.pickDay}>
        <nav className="arc-pager" aria-label={t.pickDay}>
          {month > firstMonth ? <Link href={href({ day, month: shiftMonth(month, -1) })} scroll={false} aria-label={t.earlier}><ChevronLeftIcon size={20} /></Link> : <span aria-hidden="true" />}
          {month < lastMonth ? <Link href={href({ day, month: shiftMonth(month, 1) })} scroll={false} aria-label={t.later}><ChevronRightIcon size={20} /></Link> : <span aria-hidden="true" />}
        </nav>
        <DayCalendar months={months} locale={locale} today={today} selected={day} legend={slug ? t.legendGame : t.legend} day={key => {
          if (!has(key) || key >= today) return null;
          const done = slug ? Number(Boolean(mine[key]?.[slug])) : Object.keys(mine[key] ?? {}).filter(one => archive.days[key]?.includes(one)).length;
          const of = slug ? 1 : archive.days[key]?.length ?? 0;
          return { level: playLevel(done, of), href: href({ day: key, month }), label: slug ? t.playedGame(mine[key]?.[slug] ? fullResult(slug, mine[key][slug].display, locale) : null) : done ? t.played(done, of) : t.none };
        }} />
      </section>
      {day ? <section className="arc-day" aria-labelledby="arc-day-title">
        <header><h2 id="arc-day-title">{boardDate(day, locale)}</h2>
          <p className="num">{slug ? null : t.played(order.filter(one => mine[day]?.[one] && archive.days[day]?.includes(one)).length, archive.days[day]?.length ?? 0)}</p></header>
        <ul>{order.filter(one => slug ? one === slug : archive.days[day]?.includes(one)).map(one => {
          const g = gamePresentation(one, locale), own = mine[day]?.[one];
          if (!g) return null;
          const f = gameClayFrame(g.clay, g.done);
          return <li key={one} data-game={one} data-played={own ? true : undefined}>
            <span className="arc-disc" aria-hidden="true"><Clay object={g.clay} state={f.state} tone={f.tone} sizes="36px" /></span>
            <span className="arc-game"><b>{g.title}</b>
              {own ? <Link href={`/games/${one}/run/${own.id}`} className="num" aria-label={`${t.yours}: ${fullResult(one, own.display, locale)}`}>{fullResult(one, own.display, locale)}</Link> : <small>{t.notPlayed}</small>}</span>
            <Link className="arc-play" href={`/games/${one}/play?date=${day}`} aria-label={t.playLabel(g.title, boardDate(day, locale))}>{own ? t.again : t.play}</Link>
          </li>;
        })}</ul>
        <Link className="arc-more" href={slug ? `/games/${slug}/leaderboard?date=${day}` : `/leaderboard?date=${day}`}>{t.board}<ChevronRightIcon size={16} /></Link>
      </section> : null}
    </div>}
    {/* The way back into today: the one ink button of the page. */}
    <NextStep className="arc-next" locale={locale} today={table} order={order} played={new Set(ownToday.map(row => row.game_slug))} slug={slug} resetAt={clock.resetAt} serverNow={clock.now} />
    <nav className="arc-games" aria-label={t.byGame}>
      {slug ? <Link href="/archive">{t.allGames}</Link> : null}
      {tableGames(locale).filter(one => order.includes(one.slug) && one.slug !== slug).map(one => <Link key={one.slug} href={`/games/${one.slug}/archive`} data-game={one.slug}><i aria-hidden="true" />{one.title}<span className="sr-only">{t.gameTitle(one.title).slice(one.title.length)}</span></Link>)}
      <Link href="/practice">{t.practice}</Link>
    </nav>
  </PageMain><SiteFoot /></>;
}
