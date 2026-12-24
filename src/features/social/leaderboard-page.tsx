import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { gamePresentation } from "@/content/table";
import { boardResult, fullResult, isChosenName, playerName } from "@/features/play/shell/board-words";
import { groupedCount, ordinal, playTime, shortBoardDate, boardDate, stripScore } from "@/ui/result-format";
import { DATE_TAG, type Locale } from "@/i18n/locale";
import { dateOffset } from "@/lib/daily-activity";
import { getDailyGames } from "@/lib/data/games";
import { BLIND_PICK_PAR } from "@/lib/game-logic/blind-pick/scoring";
import { cutRows, dayView, LONELY_BOARD } from "@/lib/day-table";
import { isDailyGame } from "@/lib/game-href";
import { validDay } from "@/lib/you-stats";
import { anonymousBoard, deviceDailyRows, mapAnonymousRun, type AnonymousBoard, type AnonymousRunRow } from "@/server/anonymous-runs";
import { getClock } from "@/server/clock";
import { getEdition } from "@/server/edition";
import { flagFormat } from "@/server/quick-sessions";
import { blockedLeaderboardRuns } from "@/server/leaderboard-cache";
import { dayEditions, tableOfDay, weekBoard, type WeekBoard } from "@/server/overall-board";
import { boardDays } from "@/server/you";
import type { Cut, DayPlayer, DayTable, DayView } from "@/types/day";
import type { LeaderboardEntry, ServerGameRun } from "@/types/server";
import { Clay, gameClayFrame } from "@/ui/clay";
import { ChevronLeftIcon } from "@/ui/icons/chevron-left";
import { ChevronRightIcon } from "@/ui/icons/chevron-right";
import { NavigationLink } from "@/ui/navigation-link";
import { PlayerFlag } from "@/ui/player-flag";
import { RankMarker } from "@/ui/rank-marker";
import { boardWords, type BoardWords } from "./leaderboard-words";
import { NextStep } from "./next-step";
import { PointsNote } from "./points-note";
import { OwnNameChange, OwnNameRow } from "./own-name";
import { BlockedPlayersSettings, LeaderboardRetry, ReportName } from "./report-name";
import "./leaderboard.css";
import { PageMain } from "@/ui/page-main";
import { GameName } from "@/ui/game-name";

interface LeaderboardPageProps {
  /** The board of one game; left out for the day across all nine. */
  slug?: string | null;
  date?: string;
  locale: Locale;
}

/**
 * The daily target of each game, as its board prints it. A daily without an entry loses that one line, never
 * the page; check-contracts holds every daily to an entry and the two estimation games to their numbers.
 */
const PAR: Record<string, { label: string; de: string; score: number }> = {
  "blind-pick": { label: `+${BLIND_PICK_PAR} over best fit`, de: `+${BLIND_PICK_PAR} über dem Optimum`, score: BLIND_PICK_PAR },
  "country-draft": { label: "140 / 195", de: "140 / 195", score: 140 }, "geo-wordle": { label: "4 guesses", de: "4 Versuche", score: 4 },
  pinpoint: { label: "720 / 1,200", de: "720 / 1.200", score: 720 }, "flag-quiz": { label: "8 flags", de: "8 Flaggen", score: 8 },
  "higher-or-lower": { label: "9 / 13", de: "9 / 13", score: 9 }, "stat-guesser": { label: "300 / 600", de: "300 / 600", score: 300 },
  "size-up": { label: "420 / 600", de: "420 / 600", score: 420 }, "flag-mixer": { label: "400 / 600", de: "400 / 600", score: 400 },
};

/** Rows a board lists before it cuts to the leaders and the rows around your own. */
const WHOLE = 100, TOP = 50, AROUND = 2;
const YESTERDAY_ROWS = 5;

/** This device's name on today's boards, with the finished run a change is written through. */
interface Own { run: ServerGameRun; name: string | null }

/**
 * The leaderboard: who played, how well, and your own row among them with the name field in it.
 * One page for the day across all nine games and for the board of each game; any closed day by `?date=`.
 */
export async function LeaderboardPage({ slug: asked, date, locale }: LeaderboardPageProps): Promise<ReactNode> {
  const slug = asked && asked !== "overall" ? asked : null;
  if (slug && !isDailyGame(slug)) notFound();
  const t = boardWords(locale);
  const clock = await getClock(), today = clock.dateKey;
  const day = validDay(date) && date <= today ? date : today;
  const live = day === today;
  const order = getDailyGames().map(game => game.slug);

  const [table, todayElse, week, archive, ownToday] = await Promise.all([
    tableOfDay(day), live ? null : tableOfDay(today), weekBoard(), boardDays(), todaysRows(today),
  ]);
  const todayTable = todayElse ?? table;
  const played = new Set(ownToday.map(row => row.game_slug));
  const nameRow = ownToday.find(row => row.game_slug === slug) ?? ownToday[0];
  const own: Own | null = nameRow ? { run: await mapAnonymousRun(nameRow, { includeCrowd: false, includeLeaderboard: false, includeChallenge: false }), name: nameRow.display_name } : null;
  const view = dayView(table, order, null);
  const others = slug ? (table.boards[slug] ?? []).filter(row => !row.you).length : table.players.filter(player => !player.you).length;
  const yesterday = live && table.available && others < LONELY_BOARD ? await tableOfDay(dateOffset(today, -1)) : null;
  const earliest = archive.first ?? dateOffset(today, -30);
  const href = (target: string | null, dateKey: string = day) => `${target ? `/games/${target}/leaderboard` : "/leaderboard"}${dateKey === today ? "" : `?date=${dateKey}`}`;
  const game = slug ? gamePresentation(slug, locale) : undefined;
  const frame = game ? gameClayFrame(game.clay, game.done) : undefined;

  return <PageMain className="lbp" data-game={slug ?? undefined}>
    <BoardPicker current={slug} view={view} locale={locale} t={t} href={target => href(target)} />
    <section className="lbp-main">
      <header className="lbp-head">
        <div className="lbp-title">
          {game && frame ? <span className="lbp-plate" data-game={game.slug} aria-hidden="true"><Clay object={game.clay} state={frame.state} tone={frame.tone} sizes="44px" loading="eager" /></span> : null}
          <div><p className="lbp-kicker">{game ? t.title : t.allNineLong}</p><h1>{game ? game.title : t.title}</h1></div>
        </div>
        <nav className="lbp-days" aria-label={t.pickDay}>
          {day > earliest ? <NavigationLink href={href(slug, dateOffset(day, -1))} aria-label={t.before}><ChevronLeftIcon size={20} /></NavigationLink> : <span aria-hidden="true" />}
          <p><b>{live ? t.today : day === dateOffset(today, -1) ? t.yesterday : weekday(day, locale)}</b><small><span className="lbp-short">{shortBoardDate(day, locale)}</span><span className="lbp-long">{boardDate(day, locale)}</span></small></p>
          {live ? <span aria-hidden="true" /> : <NavigationLink href={href(slug, dateOffset(day, 1))} aria-label={t.after}><ChevronRightIcon size={20} /></NavigationLink>}
        </nav>
      </header>
      {slug && game
        ? await GameBoard({ slug, title: game.title, day, today, locale, t, own: live ? own : null, mine: live ? ownToday.find(row => row.game_slug === slug) : undefined })
        : <DayBoard table={table} view={view} live={live} locale={locale} t={t} own={live ? own : null} />}
      {!live ? <p className="lbp-note">{t.closed} <NavigationLink href={href(slug, today)} className="lbp-link">{t.toToday}</NavigationLink></p> : null}
      {yesterday?.available && (slug ? yesterday.boards[slug]?.length : yesterday.players.length) ? <section className="lbp-yesterday">
        <h2>{t.yesterday}</h2>
        <ol className="lb-rows">{slug
          ? (yesterday.boards[slug] ?? []).slice(0, YESTERDAY_ROWS).map((row, index) => <li key={index} className="lb-row lb-game"><RankMarker rank={row.rank} locale={locale} spoken />
            <span className="lb-name"><PlayerFlag iso2={row.iso2} /><b>{playerName(row.name, locale)}</b></span><ResultCell slug={slug} display={row.display} locale={locale} /></li>)
          : yesterday.players.slice(0, YESTERDAY_ROWS).map((row, index) => <PlayerRow key={index} row={row} order={order} locale={locale} t={t} />)}</ol>
        <NavigationLink href={href(slug, dateOffset(today, -1))} className="lbp-link">{boardDate(dateOffset(today, -1), locale)}<ChevronRightIcon size={16} /></NavigationLink>
      </section> : null}
      <PointsNote line={t.howLine} title={t.how} text={t.howText} />
      <NextStep locale={locale} today={todayTable} order={order} played={played} slug={slug} resetAt={clock.resetAt} serverNow={clock.now} />
    </section>
    <WeekAside week={week} locale={locale} t={t} />
  </PageMain>;
}

/** `Monday`, `Montag`. */
function weekday(dateKey: string, locale: Locale): string {
  return new Intl.DateTimeFormat(DATE_TAG[locale], { weekday: "long", timeZone: "UTC" }).format(new Date(`${dateKey}T12:00:00Z`));
}

/** This device's finished dailies of today. A day whose edition cannot be read has none to show, not an error page. */
async function todaysRows(today: string): Promise<AnonymousRunRow[]> {
  try { return await deviceDailyRows(today, await getEdition()); }
  catch { return []; }
}

/** The ten places to go: the day across all nine and each game's own board. Two rows of five on a phone, a list beside the board on a desktop. */
function BoardPicker({ current, view, locale, t, href }: { current: string | null; view: DayView; locale: Locale; t: BoardWords; href: (slug: string | null) => string }) {
  const you = view.you;
  return <nav className="lbp-picker" aria-label={t.pick}>
    <NavigationLink href={href(null)} aria-current={current === null ? "page" : undefined} className="lbp-pick">
      <span className="lbp-disc lbp-disc-all" aria-hidden="true">9</span>
      <span className="lbp-pick-name"><b><span className="lbp-short">{t.all}</span><span className="lbp-long">{t.allNine}</span></b>
        <small>{you.rank ? t.placeOf(ordinal(you.rank, locale), you.of) : view.rows.length ? t.players(you.of - 1) : t.allNineLong}</small></span>
      {you.rank ? <span className="lbp-pick-side num">{groupedCount(you.points, locale)}</span> : null}
    </NavigationLink>
    {Object.keys(view.games).map(slug => {
      const game = gamePresentation(slug, locale), line = view.games[slug];
      if (!game) return null;
      const frame = gameClayFrame(game.clay, game.done);
      return <NavigationLink key={slug} href={href(slug)} aria-current={current === slug ? "page" : undefined} className="lbp-pick">
        <span className="lbp-disc" data-game={slug} aria-hidden="true"><Clay object={game.clay} state={frame.state} tone={frame.tone} sizes="40px" loading="eager" /></span>
        <span className="lbp-pick-name"><b><GameName>{game.title}</GameName></b>
          <small>{line.you?.rank ? t.placeOf(ordinal(line.you.rank, locale), line.players) : line.players ? t.players(line.players) : playTime(game.seconds, locale)}</small></span>
        {line.you ? <span className="lbp-pick-side num">{line.you.display.startsWith("X") ? "–" : boardResult(slug, line.you.display, locale)}</span> : null}
      </NavigationLink>;
    })}
  </nav>;
}

/** The day across all nine: every player's games as nine marks and the sum of the points. */
function DayBoard({ table, view, live, locale, t, own }: { table: DayTable; view: DayView; live: boolean; locale: Locale; t: BoardWords; own: Own | null }) {
  if (!table.available) return <div className="lbp-empty"><p>{t.unread}</p><LeaderboardRetry label={t.retry} /></div>;
  const order = Object.keys(view.games), count = table.players.length, you = table.players.find(player => player.you);
  const rows: Cut<DayPlayer>[] = count > WHOLE ? cutRows(table.players, TOP, AROUND) : table.players;
  return <>
    <p className="lbp-sum">
      {count ? <span className="num">{live ? t.playersToday(count) : t.playersThatDay(count)}.</span> : null}
      {you ? <a href="#leaderboard-your-score" className="lbp-own num">{you.points > 0 ? t.youAre(ordinal(you.rank, locale), groupedCount(you.points, locale)) : t.noPlace}</a> : live ? <span><b>{t.seat}</b> {t.seatLine}</span> : null}
    </p>
    {rows.length ? <ol className="lb-rows" aria-label={t.list}>{rows.map((row, index) => <PlayerRow key={index} row={row} order={order} locale={locale} t={t} own={row.you ? own : null} />)}</ol>
      : <p className="lbp-empty">{live ? t.emptyToday : t.emptyPast}</p>}
    {count > WHOLE ? <p className="lbp-note">{t.top(TOP, count)}</p> : null}
    {own && isChosenName(own.name) ? <p className="lbp-change"><OwnNameChange run={own.run} name={own.name} label={t.change} /></p> : null}
  </>;
}

function PlayerRow({ row, order, locale, t, own }: { row: Cut<DayPlayer>; order: readonly string[]; locale: Locale; t: BoardWords; own?: Own | null }) {
  const named = isChosenName(row.name), name = row.you && !named ? t.you : playerName(row.name, locale);
  // Without a point there is no place, as on the board beside a game.
  const place = row.points > 0 ? row.rank : null;
  return <>
    {row.gap ? <li className="lb-gap">{t.more(row.gap)}</li> : null}
    <li className="lb-row lb-day" data-you={row.you} id={row.you ? "leaderboard-your-score" : undefined}>
      <RankMarker rank={place} locale={locale} spoken />
      <span className="lb-name">{row.you && !named ? null : <PlayerFlag iso2={row.iso2} />}<b>{name}</b>{row.you && named ? <small>{t.you}</small> : null}</span>
      <span className="game-pips" role="img" aria-label={t.ofNine(row.games.length)}>{order.map(slug => <i key={slug} data-game={slug} data-on={row.games.includes(slug) || undefined} />)}</span>
      <b className="lb-score num">{groupedCount(row.points, locale)}</b>
      {row.you && own && !named ? <div className="lb-join"><OwnNameRow run={own.run} name={own.name} /><small>{t.note}</small></div> : null}
    </li>
  </>;
}

/** A result in the words of its game: `found in 3`, `+38`, `412` with what it is out of. */
function ResultCell({ slug, display, locale }: { slug: string; display: string; locale: Locale }) {
  if (slug === "geo-wordle") return <b className="lb-score lb-words">{fullResult(slug, display, locale)}</b>;
  const { value, unit } = stripScore(slug, display, locale);
  return <b className="lb-score num">{value}{unit && slug !== "blind-pick" ? <small>{unit.startsWith("/") ? unit : ` ${unit}`}</small> : null}</b>;
}

type GameEntry = LeaderboardEntry & { you?: true };

/** The board of one game on one day: results in the game's own words, each row a way to that run. */
async function GameBoard({ slug, title, day, today, locale, t, own, mine: mineToday }: { slug: string; title: string; day: string; today: string; locale: Locale; t: BoardWords; own: Own | null; mine?: AnonymousRunRow }): Promise<ReactNode> {
  const live = day === today;
  let edition: string | undefined, board: AnonymousBoard | null = null, blocked: { ids: number[]; enabled: boolean } = { ids: [], enabled: false }, mine = mineToday, unread = false;
  try {
    edition = (await dayEditions(day))[slug];
    if (edition) {
      if (!live) mine = (await deviceDailyRows(day, edition)).find(row => row.game_slug === slug);
      [board, blocked] = await Promise.all([anonymousBoard(slug, day, { edition, ownRunId: mine?.id }), blockedLeaderboardRuns(slug, day, edition)]);
    }
  } catch { unread = true; }
  if (unread || board && !board.available) return <div className="lbp-empty"><p>{t.unread}</p><LeaderboardRetry label={t.retry} /></div>;
  if (!edition || !board) return <p className="lbp-empty">{t.noBoard(title)}</p>;

  const entries: GameEntry[] = board.entries.filter(entry => !blocked.ids.includes(entry.runId)).map(entry => entry.runId === mine?.id ? { ...entry, you: true as const } : entry);
  const missed = (entry: GameEntry) => entry.scoreDisplay.startsWith("X");
  const lost = entries.filter(entry => missed(entry) && !entry.you).length;
  const listed = entries.filter(entry => !missed(entry) || entry.you);
  const rows: Cut<GameEntry>[] = listed.length > WHOLE ? cutRows(listed, TOP, AROUND) : listed;
  const you = entries.find(entry => entry.you), count = board.playerCount;
  // A Flag Quiz day frozen under the ten-flag quiz keeps its points target.
  const frozen = slug === "flag-quiz" && await flagFormat("daily", day, edition).catch(() => null) === "quiz";
  const target = frozen ? "9 / 13" : locale === "de" ? PAR[slug]?.de : PAR[slug]?.label;
  return <>
    <p className="lbp-sum">
      {count ? <span className="num">{live ? t.playersToday(count) : t.playersThatDay(count)}.</span> : null}
      {you ? <a href="#leaderboard-your-score" className="lbp-own num">{you.rankDaily === null ? t.noPlace : t.youAre(ordinal(you.rankDaily, locale), null)}</a> : null}
      {!live ? <NavigationLink href={`/games/${slug}/play?date=${day}`} className="lbp-link">{t.replay}<ChevronRightIcon size={16} /></NavigationLink> : null}
    </p>
    {rows.length || lost ? <ol className="lb-rows" aria-label={t.list}>
      {rows.map(row => {
        const named = isChosenName(row.displayName), name = row.you && !named ? t.you : playerName(row.displayName, locale);
        return <li key={row.runId} className="lb-fragment">
          {row.gap ? <p className="lb-gap">{t.more(row.gap)}</p> : null}
          <div className="lb-row lb-game" data-you={row.you} id={row.you ? "leaderboard-your-score" : undefined}>
            <RankMarker rank={row.rankDaily} locale={locale} spoken />
            <span className="lb-name">{row.you && !named ? null : <PlayerFlag iso2={row.countryCode} />}
              <NavigationLink href={`/games/${slug}/run/${row.runId}`} className="lb-run"><b>{name}</b></NavigationLink>
              {row.you && named ? <small>{own?.run.moderationHidden ? t.review : t.you}</small> : null}</span>
            <ResultCell slug={slug} display={row.scoreDisplay} locale={locale} />
            {row.you ? <span aria-hidden="true" /> : <ReportName runId={row.runId} name={name} />}
            {row.you && own && !named ? <div className="lb-join"><OwnNameRow run={own.run} name={own.name} /><small>{t.note}</small></div> : null}
          </div>
        </li>;
      })}
      {lost ? <li className="lb-gap">{t.missed(lost, listed.some(missed))}</li> : null}
    </ol> : <p className="lbp-empty">{blocked.ids.length ? t.hidden : live ? t.emptyGame : t.emptyPast}</p>}
    {listed.length > WHOLE ? <p className="lbp-note">{t.top(TOP, count)}</p> : null}
    {slug === "blind-pick" ? <p className="lbp-note">{t.fewerWins}</p> : null}
    {target ? <p className="lbp-note lb-target">{t.target} <b className="num">{target}</b></p> : null}
    {blocked.enabled ? <BlockedPlayersSettings /> : null}
    {own && isChosenName(own.name) && you ? <p className="lbp-change"><OwnNameChange run={own.run} name={own.name} label={t.change} /></p> : null}
  </>;
}

/** The week so far: the first ten, your own place, and on which days each of them played. */
function WeekAside({ week, locale, t }: { week: WeekBoard; locale: Locale; t: BoardWords }) {
  return <aside className="lbp-week" aria-labelledby="lbp-week-title">
    <header><h2 id="lbp-week-title">{t.week}</h2>{week.players ? <span className="num">{t.weekPlayers(week.players)}</span> : null}</header>
    <p className="lbp-week-line">{t.weekLine}</p>
    {!week.available ? <p className="lbp-empty">{t.unread}</p> : week.rows.length ? <ol className="lb-rows">{week.rows.map((row, index) => {
      const named = isChosenName(row.name), name = row.you && !named ? t.you : playerName(row.name, locale);
      return <li key={index} className="lb-fragment">
        {row.gap ? <p className="lb-gap">{t.more(row.gap)}</p> : null}
        <div className="lb-row lb-week" data-you={row.you}>
          <RankMarker rank={row.rank} locale={locale} spoken />
          <span className="lb-name">{row.you && !named ? null : <PlayerFlag iso2={row.iso2} />}<b>{name}</b></span>
          <span className="week-days" role="img" aria-label={t.weekDays(row.days.filter(Boolean).length)}>{row.days.map((on, at) => <i key={at} data-on={on || undefined} />)}</span>
          <b className="lb-score num">{groupedCount(row.points, locale)}</b>
        </div>
      </li>;
    })}</ol> : <p className="lbp-empty">{t.weekEmpty}</p>}
    {week.you ? <p className="lbp-week-you num">{t.weekYou(ordinal(week.you.rank, locale), week.players)}</p> : null}
  </aside>;
}
