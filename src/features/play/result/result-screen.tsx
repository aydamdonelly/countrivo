"use client";

/*
 * A finished game, told in the order a player asks: what did I do, how good was that, how good were the
 * others, what does it do for my day, what is next. The parts are separate components because the frame
 * places them: the hero and the next game share a phone's first screen with the board between them.
 */
import { WeekNote } from "@/features/weekly/week-note";
import type { ReactNode, RefObject } from "react";
import { gamePresentation } from "@/content/table";
import type { HostProps } from "@/games/types";
import { useLocale, useText } from "@/i18n/context";
import { keepUnits } from "@/i18n/format";
import type { Localized } from "@/i18n/locale";
import { trackPlay } from "@/lib/play-events";
import type { DayView } from "@/types/day";
import type { ServerGameRun } from "@/types/server";
import { Button } from "@/ui/button";
import { Clay, gameClayFrame, restFrame } from "@/ui/clay";
import { CountUp } from "@/ui/count-up";
import { ArrowRightIcon } from "@/ui/icons/arrow-right";
import { Link } from "@/ui/link";
import { gameHref } from "@/lib/game-href";
import { boardDate, ordinal, shortBoardDate } from "@/ui/result-format";
import { ShareButton } from "@/ui/share-button";
import { SiteFeedback } from "@/ui/site-feedback";
import { isRecordedGameSlug } from "@/ui/types";
import { AllGames } from "../shell/all-games";
import { ScoreDots } from "../shell/score-dots";
import { scoreStrip } from "../shell/score-strip";
import type { ResultStory } from "../shell/types";
import { dayRise, POINTS_HREF } from "./day-rise";
import { PaperScraps } from "./paper-scraps";
import "@/features/play/board.css";

interface Words {
  practice: string; result: (title: string) => string; ofToday: (count: number) => string; first: string; share: string; practiceGame: (title: string) => string; saving: string; unsaved: string;
  /** Where the place would stand, for a game that brought nothing. */
  noPlace: string;
}

const TEXT: Localized<Words> = {
  en: { practice: "Practice", result: title => `${title}, your result`, ofToday: count => `of ${count} today`, first: "so far today", share: "Share result", practiceGame: title => `Practice ${title}`, saving: "Saving your result", unsaved: "Your result is on this device. The leaderboard could not be reached.", noPlace: "no place today" },
  de: { practice: "Übung", result: title => `${title}, dein Ergebnis`, ofToday: count => `von ${count} heute`, first: "bisher heute", share: "Ergebnis teilen", practiceGame: title => `${title} üben`, saving: "Dein Ergebnis wird gespeichert", unsaved: "Dein Ergebnis liegt auf diesem Gerät. Die Bestenliste war nicht erreichbar.", noPlace: "heute ohne Platz" },
};

interface ResultHeroProps {
  host: HostProps;
  story: ResultStory;
  run: ServerGameRun | null;
  day: DayView | null | undefined;
  /** Made here and now: the figures count up and the dots fall into place. */
  fresh: boolean;
  /** The ninth of the nine: with this game the day is complete. */
  closing?: boolean;
  /** The heading level of the game's name; a page with a headline of its own asks for 2. */
  level: 1 | 2;
  focus: RefObject<HTMLDivElement | null>;
}

/** What you did, how good that was and how good the others were, in the colour of the game. */
export function ResultHero({ host, story, run, day, fresh, closing, level, focus }: ResultHeroProps) {
  const locale = useLocale();
  const t = useText(TEXT);
  const { slug, mode, dateKey } = host;
  const game = gamePresentation(slug, locale);
  const title = host.displayTitle ?? game?.title ?? host.title;
  const lost = story.won === false;
  const frame = !game ? null : lost ? { state: restFrame(game.clay), tone: "original" as const } : gameClayFrame(game.clay, game.done);
  const own = mode === "daily" ? day?.board?.rows.find(row => row.you) : undefined;
  const rank = own?.rank ?? (mode === "daily" ? run?.rankDaily ?? null : null);
  const players = own ? day?.board?.players ?? 1 : run?.dailyNameCount ?? 0;
  const rise = mode === "daily" ? dayRise(day, locale) : null;
  // Too few results today for a picture of the day: every result so far takes its place.
  const dots = scoreStrip(day?.board ?? null) !== null;
  const paper = fresh && (story.full || closing);
  const Title = level === 1 ? "h1" : "h2", Headline = level === 1 ? "h2" : "h3";
  const figure = story.figure, whole = figure && /^\d+$/.test(figure.value) ? Number(figure.value) : null;
  return <div ref={focus} tabIndex={-1} className="result-hero" role="region" aria-label={t.result(title)} data-fresh={fresh || undefined} data-lost={lost || undefined} data-paper={paper || undefined}>
    {paper ? <PaperScraps slugs={host.dailies.map(daily => daily.slug)} /> : null}
    <div className="result-kicker">{game && frame ? <Clay object={game.clay} state={frame.state} tone={frame.tone} sizes="40px" loading="eager" /> : null}
      <Title>{title}</Title><span>{mode === "practice" ? t.practice : <><span className="result-date-short">{shortBoardDate(dateKey, locale)}</span><span className="result-date-long">{boardDate(dateKey, locale)}</span></>}</span></div>
    <div className="result-main">
      <div className="result-told">
        <Headline className="result-headline">{story.mark}{keepUnits(story.headline)}</Headline>
        {story.line ? <p className="result-line">{keepUnits(story.line)}</p> : null}
        {figure || rank ? <p className="result-figures num">
          {rank ? <span className="result-place"><b>{ordinal(rank, locale)}</b> <small>{players > 1 ? t.ofToday(players) : t.first}</small></span>
            : figure && own && own.rank === null ? <span className="result-place"><small>{t.noPlace}</small></span> : null}
          {figure ? <span className="result-score"><b>{fresh && whole !== null ? <CountUp value={whole} duration={500} /> : figure.value}</b>{figure.of ? <> <small>{figure.of}</small></> : null}</span> : null}
        </p> : null}
        {mode !== "daily" ? null : dots ? <ScoreDots board={day?.board ?? null} fresh={fresh} /> : run?.crowd ? <AllGames crowd={run.crowd} fresh={fresh} /> : null}
      </div>
      {story.picture ? <div className="result-picture">{story.picture}</div> : null}
    </div>
    {rise ? <p className="result-rise"><span className="num">{rise.before === null ? null : <><s>{rise.before}</s><ArrowRightIcon size={14} /></>}<b style={{ minWidth: `${String(rise.after).length * 0.57}em` }}>{rise.after}</b></span>{" "}
      <span>{rise.lead}{rise.source ? <>{rise.lead ? ", " : null}<Link href={POINTS_HREF}>{rise.source}</Link>.</> : null} {rise.tail}</span></p> : null}
    {mode === "daily" && !day?.available ? <p className="result-rise"><span>{run ? t.unsaved : t.saving}</span></p> : null}
  </div>;
}

interface ResultRestProps {
  host: HostProps;
  story: ResultStory;
  run: ServerGameRun | null;
  day: DayView | null | undefined;
  children?: ReactNode;
}

/** Below the first screen: the picture, every answer, the story, sharing and the ways to go on with this game. */
export function ResultRest({ host, story, run, day, children }: ResultRestProps) {
  const t = useText(TEXT);
  const { slug, mode } = host;
  return <div className="result-rest">
    {mode === "daily" ? <WeekNote week={(run?.day ?? host.day)?.week} /> : null}
    {story.picture ? <div className="result-picture result-picture-below">{story.picture}</div> : null}
    {story.story ? <section className="result-story">{story.story}</section> : null}
    {story.review ? <section className="result-review"><header><h2>{story.review.title}</h2>{story.review.count ? <span className="num">{story.review.count}</span> : null}</header>{story.review.body}</section> : null}
    {story.more}
    {run?.crowd && mode === "daily" && scoreStrip(day?.board ?? null) ? <AllGames crowd={run.crowd} /> : null}
    <div className="result-links">
      <ShareButton text={story.share} challengeUrl={run?.challengeUrl} label={t.share} kind={run?.challengeUrl ? "challenge" : "result"} source="result" onShare={() => trackPlay("share", slug, mode)} />
      {mode === "daily" ? <Button variant="tertiary" href={gameHref(slug, "practice")}>{t.practiceGame(host.title)}</Button> : null}
    </div>
    {children}
    <SiteFeedback gameSlug={isRecordedGameSlug(slug) ? slug : undefined} context="result" />
  </div>;
}
