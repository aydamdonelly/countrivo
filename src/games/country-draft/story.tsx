import type { ResultStory } from "@/features/play/shell/types";
import type { HostProps } from "@/games/types";
import type { DraftAppointmentView, DraftView } from "@/lib/game-logic/country-draft/public-view";
import { MAX_FAME, MAX_FIT, MAX_SCORE, bandOf } from "@/lib/game-logic/country-draft/tables";
import { DRAFT_WORDS, jobWords } from "@/lib/game-logic/country-draft/words";
import type { Locale, Localized } from "@/i18n/locale";
import { buildCountryDraftShareText } from "@/lib/share/country-draft";
import { Portrait } from "@/ui/portrait";
import { DraftCountries, DraftReviewDetails, DraftSeatsReview } from "./review";
import { Seats } from "./seats";

interface Words {
  seat: (told: string, points: number, max: number) => string;
  even: string;
  weakest: (told: string, points: number, max: number) => string;
  better: (job: string) => string;
  title: string;
  empty: string;
}

const TEXT: Localized<Words> = {
  en: {
    seat: (told, points, max) => `${told}, ${points} of ${max}`,
    even: "Your best pick. No weak one in the cabinet.",
    weakest: (told, points, max) => `Your best pick. The weakest: ${told}, ${points} of ${max}.`,
    better: job => ` ${job} was free and fit better.`,
    title: "Your five picks", empty: "Your cabinet",
  },
  de: {
    seat: (told, points, max) => `${told}, ${points} von ${max}`,
    even: "Dein bestes Amt. Kein schwaches im Kabinett.",
    weakest: (told, points, max) => `Dein bestes Amt. Das schwächste: ${told}, ${points} von ${max}.`,
    better: job => ` ${job} war frei und hätte besser gepasst.`,
    title: "Deine fünf Ämter", empty: "Dein Kabinett",
  },
};

/**
 * A draft is told by its best seat, the one a player says aloud afterwards: `Maradona as Voice, 35 of 35`.
 * The sum stands beside it as the figure, the line under it names the seat that cost the most, the picture is
 * the cabinet itself.
 */
export function countryDraftStory(view: DraftView, host: HostProps, locale: Locale): ResultStory {
  const t = TEXT[locale], max = MAX_FIT + MAX_FAME;
  const picks = view.seats.flatMap(pick => pick ? [pick] : []);
  const by = (order: (a: DraftAppointmentView, b: DraftAppointmentView) => number) => [...picks].sort(order)[0];
  const best = by((a, b) => b.points - a.points || b.fit - a.fit || a.round - b.round);
  const weakest = by((a, b) => a.points - b.points || a.fit - b.fit || a.round - b.round);
  const told = (pick: DraftAppointmentView) => jobWords(pick.seat, locale).as(pick.person.name);
  const line = !best || !weakest ? undefined
    : weakest === best || weakest.fit >= 18 ? t.even
    : `${t.weakest(told(weakest), weakest.points, max)}${weakest.better ? t.better(jobWords(weakest.better.seat, locale).name) : ""}`;
  return {
    headline: best ? t.seat(told(best), best.points, max) : t.empty,
    mark: best ? <Portrait slug={best.person.slug} name={best.person.name} has={best.person.portrait} size={40} className="dr-head" /> : undefined,
    line,
    figure: { value: String(view.score), of: DRAFT_WORDS[locale].of(MAX_SCORE) }, full: view.review?.optimal?.gap === 0,
    picture: <Seats seats={view.seats} locale={locale} picture />,
    review: { title: t.title, count: `${view.score} ${DRAFT_WORDS[locale].of(MAX_SCORE)}`, body: <DraftSeatsReview view={view} locale={locale} /> },
    more: <><DraftCountries view={view} locale={locale} /><DraftReviewDetails review={view.review} seats={view.seats} locale={locale} /></>,
    share: buildCountryDraftShareText({ score: view.score, band: bandOf(view.score).word, fits: picks.map(pick => pick.fit), practice: host.mode === "practice" }, host.dateKey, locale),
  };
}
