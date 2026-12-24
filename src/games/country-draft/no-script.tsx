import type { DraftView } from "@/lib/game-logic/country-draft/public-view";
import { MAX_FAME, MAX_FIT, MAX_SCORE, ROUNDS } from "@/lib/game-logic/country-draft/tables";
import { DRAFT_WORDS, JOBS, fitStamp, jobWords, personYears } from "@/lib/game-logic/country-draft/words";
import type { Locale, Localized } from "@/i18n/locale";
import { Portrait } from "@/ui/portrait";
import { DraftReviewDetails, DraftSeatsReview } from "./review";
import "@/games/games.css";

const TEXT: Localized<{
  goal: string; rule: string; progress: (round: number, score: number) => string; country: string; countryNote: string; open: string;
  person: string; job: string; seat: string; next: string; result: string;
}> = {
  en: {
    goal: "Fill five jobs with famous people.", rule: `Each person scores up to ${MAX_FIT} for the job and up to ${MAX_FAME} for fame.`,
    progress: (round, score) => `Round ${round} of ${ROUNDS}. ${score} of ${MAX_SCORE}.`,
    country: "Take a country", countryNote: "Taking a country is final for this round.", open: "Take this country",
    person: "Choose a person", job: "Choose an open job", seat: "Seat this person", next: "Next country", result: "See your cabinet",
  },
  de: {
    goal: "Besetz fünf Ämter mit berühmten Menschen.", rule: `Jede Person bringt bis zu ${MAX_FIT} Punkte fürs Amt und bis zu ${MAX_FAME} für ihre Bekanntheit.`,
    progress: (round, score) => `Runde ${round} von ${ROUNDS}. ${score} von ${MAX_SCORE}.`,
    country: "Nimm dir ein Land", countryNote: "Ein genommenes Land gilt für diese Runde.", open: "Dieses Land nehmen",
    person: "Wähl eine Person", job: "Wähl ein freies Amt", seat: "Diese Person setzen", next: "Nächstes Land", result: "Dein Kabinett ansehen",
  },
};

/*
 * Country Draft without JavaScript: a server component inside the play page's <noscript> form. Selects are the
 * controls, the fields are the ones the form action reads (move, country, person, seat). It renders the same
 * sanitized view as the board, so it knows a person's points no earlier than the board does. After the game
 * it is the review of the five seats.
 */
export function DraftNoScript({ view, locale, done }: { view: DraftView; locale: Locale; done?: boolean }) {
  const t = TEXT[locale], words = DRAFT_WORDS[locale];
  if (done || view.phase === "done") return <><DraftSeatsReview view={view} locale={locale} /><DraftReviewDetails review={view.review} seats={view.seats} locale={locale} /></>;
  const reveal = view.lastSeat === null ? null : view.seats[view.lastSeat];
  return <>
    <p className="t-body">{t.goal} {t.rule} {words.example}</p>
    <p className="t-body">{t.progress(view.round + 1, view.score)}</p>
    {view.phase === "country" ? <>
      <label>{t.country}<select name="country">{view.countries.map((country, index) => <option value={index} key={country.iso3}>{country.name}</option>)}</select></label>
      <p className="t-meta text-mute">{t.countryNote}</p>
      <button name="move" value="open">{t.open}</button>
    </> : view.phase === "people" ? <>
      <div>{view.people.map(person => <div className="dr-ns-person" key={person.slug}>
        <Portrait slug={person.slug} name={person.name} has={person.portrait} />
        <span>{[person.name, person.role, personYears(person, locale)].filter(Boolean).join(", ")}</span>
      </div>)}</div>
      <label>{t.person}<select name="person">{view.people.map((person, index) => <option key={person.slug} value={index}>{person.name}</option>)}</select></label>
      <label>{t.job}<select name="seat">{view.seats.map((seat, index) => seat ? null : <option value={index} key={index}>{JOBS[locale][index]?.name}</option>)}</select></label>
      <button name="move" value="appoint">{t.seat}</button>
    </> : <>
      {reveal ? <><p className="t-h3">{jobWords(reveal.seat, locale).as(reveal.person.name)}: {fitStamp(reveal.fit, locale)}, {reveal.points} {words.of(MAX_FIT + MAX_FAME)}.</p><p className="t-body">{reveal.why}</p></> : null}
      <button name="move" value="next">{view.round === ROUNDS - 1 ? t.result : t.next}</button>
    </>}
  </>;
}
