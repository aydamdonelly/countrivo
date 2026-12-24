import type { ReactNode } from "react";
import { gamePresentation } from "@/content/table";
import { fullResult } from "@/features/play/shell/board-words";
import { ForgetDevice } from "@/features/seo/forget-device";
import { NextStep } from "@/features/social/next-step";
import { OwnNameChange, OwnNameRow } from "@/features/social/own-name";
import { DATE_TAG, NUMBER_TAG, type Locale } from "@/i18n/locale";
import { activityWeek } from "@/lib/daily-activity";
import { getCountryByIso3 } from "@/lib/data/countries";
import { getDailyGames } from "@/lib/data/games";
import { bestPlaces, daysOf, gameStats, shiftMonth, streakOf } from "@/lib/you-stats";
import { deviceDailyRows, mapAnonymousRun } from "@/server/anonymous-runs";
import { getClock } from "@/server/clock";
import { dayTable } from "@/server/day-table";
import { getEdition } from "@/server/edition";
import { boardDays, deviceHistory, devicePlaces } from "@/server/you";
import { Clay, gameClayFrame } from "@/ui/clay";
import { Flag } from "@/ui/flag";
import { Flame } from "@/ui/flame";
import { LanguageSwitch } from "@/ui/language-switch";
import { UserIcon } from "@/ui/icons/user";
import { Link } from "@/ui/link";
import { PageMain } from "@/ui/page-main";
import { SiteFoot } from "@/ui/site-foot";
import { DayCalendar, playLevel } from "./day-calendar";
import { ReminderSetting, RemoveName, SoundSetting, Transfer } from "./you-controls";
import { youWords } from "./words";
import "./you.css";

/**
 * "You": everything Countrivo knows about this device, on one page. Name and flag, the streak, the days as a
 * calendar, best and usual results, places, the few settings, the way to another device and the way out.
 * All of it is read from the device's own results; somebody who has never played gets a friendly empty page.
 */
export async function YouPage({ locale }: { locale: Locale }): Promise<ReactNode> {
  const t = youWords(locale);
  const clock = await getClock(), today = clock.dateKey;
  const [history, places, archive, table, ownToday] = await Promise.all([
    deviceHistory(), devicePlaces(), boardDays(), dayTable(today),
    getEdition().then(edition => deviceDailyRows(today, edition)).catch(() => []),
  ]);
  const order = getDailyGames().map(game => game.slug);
  const played = new Set(ownToday.map(row => row.game_slug));
  const next = <NextStep className="you-next" locale={locale} today={table} order={order} played={played} resetAt={clock.resetAt} serverNow={clock.now} />;
  const settings = <section className="you-block you-settings" aria-labelledby="you-settings">
    <h2 id="you-settings">{t.settings}</h2>
    <SoundSetting />
    <div className="you-set"><p><b>{t.language}</b><small>{t.languageLine}</small></p><LanguageSwitch long className="btn btn-secondary you-lang" /></div>
    <ReminderSetting />
  </section>;

  if (!history.runs.length) {
    return <><PageMain className="you" data-empty>
      <header className="you-empty">
        <Clay object="cl-23" state="open" sizes="96px" loading="eager" />
        <h1>{t.emptyTitle}</h1>
        <p>{history.available ? t.emptyLine : t.unread}</p>
      </header>
      {next}
      <div className="you-rest">
        {settings}
        <section className="you-block" aria-labelledby="you-move"><h2 id="you-move">{t.move}</h2><p className="you-line">{t.moveLine}</p><Transfer canShow={false} results={0} /></section>
      </div>
    </PageMain><SiteFoot /></>;
  }

  const mine = daysOf(history.runs);
  const streak = streakOf(history.runs, today);
  const week = activityWeek(today);
  const nameRow = ownToday[0];
  const own = nameRow ? { run: await mapAnonymousRun(nameRow, { includeCrowd: false, includeLeaderboard: false, includeChallenge: false }), name: nameRow.display_name } : null;
  const iso2 = history.place ? getCountryByIso3(history.place)?.iso2 ?? null : null;
  const stats = order.map(slug => gameStats(slug, history.runs));
  const top = bestPlaces(places, order);
  const number = new Intl.NumberFormat(NUMBER_TAG[locale], { maximumFractionDigits: 1 });
  const weekday = new Intl.DateTimeFormat(DATE_TAG[locale], { weekday: "short", timeZone: "UTC" });
  const dayMonth = new Intl.DateTimeFormat(DATE_TAG[locale], { day: "numeric", month: "short", timeZone: "UTC" });
  const thisMonth = today.slice(0, 7), sinceMonth = (history.since ?? today).slice(0, 7);
  const months = [thisMonth, shiftMonth(thisMonth, -1), shiftMonth(thisMonth, -2)].filter(month => month >= sinceMonth);
  const gamesOn = (day: string) => day === today ? order.length : archive.days[day]?.length ?? order.length;

  return <><PageMain className="you">
    <header className="you-head">
      <span className="you-face" aria-hidden="true">{iso2 ? <Flag iso2={iso2} size="m" alt="" eager /> : history.name ? <b>{[...history.name][0]?.toUpperCase()}</b> : <UserIcon size={28} />}</span>
      <div className="you-id">
        <p className="you-kicker">{t.title}</p>
        <h1>{history.name ?? t.guest}</h1>
        <p className="you-line">{history.name ? own ? t.named : `${t.named} ${t.changeLater}` : t.unnamed}</p>
        {history.name ? <div className="you-actions">
          {own ? <OwnNameChange run={own.run} name={own.name} label={t.change} /> : null}
          <RemoveName />
        </div> : own ? <div className="you-name"><OwnNameRow run={own.run} name={own.name} /></div> : <p className="you-line">{t.nameLater}</p>}
      </div>
    </header>

    <section className="you-block you-streak" aria-label={t.week}>
      <div className="you-streak-now">
        <Flame size={32} />
        {streak.current > 0 ? <p><b className="num">{streak.current}</b><span>{t.streak(streak.current)}</span></p> : <p><span>{t.noStreak}</span></p>}
        <small className="num">{t.streakLine(streak.best, streak.played)}<br />{mine[today] ? t.kept : streak.current > 0 ? t.keep : ""}</small>
      </div>
      <ol className="you-week" aria-label={t.week}>{week.map(day => {
        const done = Object.keys(mine[day] ?? {}).length, ahead = day > today;
        return <li key={day} data-level={ahead ? undefined : playLevel(done, gamesOn(day))} data-ahead={ahead || undefined} data-today={day === today || undefined}
          aria-label={`${weekday.format(new Date(`${day}T12:00:00Z`))}: ${ahead ? "" : t.dayGames(done, gamesOn(day))}`}>
          <small aria-hidden="true">{weekday.format(new Date(`${day}T12:00:00Z`)).replace(".", "").slice(0, 2)}</small><b className="num" aria-hidden="true">{ahead ? "" : done || "·"}</b>
        </li>;
      })}</ol>
    </section>

    {next}

    <section className="you-block you-days" aria-labelledby="you-days">
      <h2 id="you-days">{t.calendar}</h2>
      <p className="you-line">{t.calendarLine}</p>
      <DayCalendar months={months} locale={locale} today={today} legend={t.legend} day={day => {
        if (day > today || !history.since || day < history.since) return null;
        const done = Object.keys(mine[day] ?? {}).length;
        const href = day === today ? "/leaderboard" : archive.days[day]?.length ? `/archive?day=${day}` : undefined;
        return { level: playLevel(done, gamesOn(day)), href, label: t.dayGames(done, gamesOn(day)) };
      }} />
    </section>

    <section className="you-block you-games" aria-labelledby="you-games">
      <h2 id="you-games">{t.games}</h2>
      <p className="you-line">{t.gamesLine}</p>
      <table>
        <thead><tr><th scope="col"><span className="sr-only">{t.games}</span></th><th scope="col">{t.colDays}</th><th scope="col">{t.colBest}</th><th scope="col">{t.colUsual}</th></tr></thead>
        <tbody>{stats.map(stat => {
          const game = gamePresentation(stat.slug, locale);
          if (!game) return null;
          const frame = gameClayFrame(game.clay, game.done);
          const usual = !stat.average ? "–" : stat.average.kind === "guesses" ? t.guesses(number.format(stat.average.value)) : stat.average.kind === "over" ? t.over(number.format(stat.average.value)) : number.format(stat.average.value);
          return <tr key={stat.slug} data-game={stat.slug} data-none={stat.days ? undefined : true}>
            <th scope="row"><Link href={`/games/${stat.slug}`}><span className="you-disc" aria-hidden="true"><Clay object={game.clay} state={frame.state} tone={frame.tone} sizes="32px" /></span><b>{game.title}</b></Link></th>
            {stat.days && stat.best ? <>
              <td className="num">{stat.days}</td>
              <td className="num"><Link href={`/games/${stat.slug}/run/${stat.best.id}`}>{fullResult(stat.slug, stat.best.display, locale)}</Link></td>
              <td className="num">{usual}</td>
            </> : <td colSpan={3}><small>{t.notYet}</small></td>}
          </tr>;
        })}</tbody>
      </table>
    </section>

    <section className="you-block you-places" aria-labelledby="you-places">
      <h2 id="you-places">{t.places}</h2>
      {top.length ? <><p className="you-line">{t.placesLine}</p>
        <ul>{top.map(place => {
          const game = gamePresentation(place.slug, locale);
          return game ? <li key={place.slug} data-game={place.slug} data-podium={place.place <= 3 ? place.place : undefined}>
            <Link href={`/games/${place.slug}/leaderboard${place.dateKey === today ? "" : `?date=${place.dateKey}`}`}>
              <b className="num">{place.place}</b><span><b>{game.title}</b><small className="num"><span>{t.placeOf(place.place, place.players)}</span><span>{dayMonth.format(new Date(`${place.dateKey}T12:00:00Z`))}</span></small></span>
            </Link>
          </li> : null;
        })}</ul></> : <p className="you-line">{t.noPlaces}</p>}
    </section>

    <div className="you-rest">
      {settings}
      <section className="you-block" aria-labelledby="you-move"><h2 id="you-move">{t.move}</h2><p className="you-line">{t.moveLine}</p><Transfer canShow results={history.runs.length} /></section>
      <section className="you-block you-out" aria-labelledby="you-out"><h2 id="you-out" className="sr-only">{t.forget}</h2><p className="you-line">{t.forgetLine}</p><ForgetDevice /></section>
    </div>
  </PageMain><SiteFoot /></>;
}
