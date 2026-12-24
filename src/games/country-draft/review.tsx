import type { DraftAppointmentView, DraftReview, DraftView } from "@/lib/game-logic/country-draft/public-view";
import { MAX_FAME, MAX_FIT } from "@/lib/game-logic/country-draft/tables";
import { BONUS_WORDS, DRAFT_WORDS, fitMark, fitStamp, jobWords } from "@/lib/game-logic/country-draft/words";
import { joinAnd } from "@/i18n/format";
import type { Locale, Localized } from "@/i18n/locale";
import { Flag } from "@/ui/flag";
import { Link } from "@/ui/link";
import { Portrait } from "@/ui/portrait";
import { DraftMap } from "./draft-map";

interface Words {
  better: (job: string, fit: number) => string;
  seats: string;
  bonuses: string;
  missedFits: (jobs: string) => string;
  regions: (count: number) => string;
  eras: (early: boolean, recent: boolean) => string;
  countries: string;
  mapLabel: (names: string) => string;
  passed: string;
  locked: string;
  round: (index: number) => string;
  seated: (name: string) => string;
  bestSeat: (job: string, points: number) => string;
  unopened: string;
  bestDraft: (score: number) => string;
  perfect: string;
  gap: (points: number) => string;
  sources: string;
  sourcesLine: string;
  credits: string;
  points: (points: number) => string;
}

const TEXT: Localized<Words> = {
  en: {
    better: (job, fit) => `${job} was still free and would have been ${fit} of ${MAX_FIT}.`,
    seats: "Five jobs", bonuses: "Bonuses",
    missedFits: jobs => `${jobs} did not fit.`,
    regions: count => count === 1 ? "All five from one part of the world." : `${count} parts of the world.`,
    eras: (early, recent) => early && recent ? "One before 1900, one after 1950." : early ? "Nobody after 1950." : recent ? "Nobody before 1900." : "Nobody before 1900, nobody after 1950.",
    countries: "Your five countries", mapLabel: names => `World map with ${names} filled in`,
    passed: "Who you passed on", locked: "Their points open at midnight Berlin time, so the board stays fair for everybody still playing today.",
    round: index => `Round ${index}`, seated: name => `You seated ${name}.`,
    bestSeat: (job, points) => `Best as ${job}: ${points} points.`, unopened: "Not opened:",
    bestDraft: score => `The best draft: ${score}`, perfect: "You found it.", gap: points => `${points} points more than yours.`,
    sources: "Where the ratings come from", sourcesLine: "A fit follows the career a public record describes. Each line links to its record.",
    credits: "Picture credits", points: points => `${points} points`,
  },
  de: {
    better: (job, fit) => `${job} war noch frei und hätte ${fit} von ${MAX_FIT} gebracht.`,
    seats: "Fünf Ämter", bonuses: "Boni",
    missedFits: jobs => `${jobs}: passte nicht.`,
    regions: count => count === 1 ? "Alle fünf aus einem Teil der Welt." : `${count} Teile der Welt.`,
    eras: (early, recent) => early && recent ? "Eine Person vor 1900, eine nach 1950." : early ? "Niemand nach 1950." : recent ? "Niemand vor 1900." : "Niemand vor 1900, niemand nach 1950.",
    countries: "Deine fünf Länder", mapLabel: names => `Weltkarte, eingefärbt: ${names}`,
    passed: "Wen du nicht genommen hast", locked: "Ihre Punkte siehst du ab Mitternacht (Berliner Zeit). So bleibt das Spiel fair für alle, die heute noch spielen.",
    round: index => `Runde ${index}`, seated: name => `Du hast ${name} gesetzt.`,
    bestSeat: (job, points) => `Am besten: ${job}, ${points} Punkte.`, unopened: "Nicht genommen:",
    bestDraft: score => `Das beste Kabinett: ${score}`, perfect: "Du hast es gefunden.", gap: points => `${points} Punkte mehr als deins.`,
    sources: "Woher die Bewertungen kommen", sourcesLine: "Wie gut jemand passt, folgt dem Werdegang, den eine öffentliche Quelle beschreibt. Jede Zeile führt zu ihrer Quelle.",
    credits: "Bildnachweise", points: points => `${points} Punkte`,
  },
};

function Seat({ pick, locale, round }: { pick: DraftAppointmentView; locale: Locale; round?: boolean }) {
  const t = TEXT[locale], words = DRAFT_WORDS[locale];
  return <li className="dr-rv-seat" data-q={fitMark(pick.fit)}>
    <Portrait slug={pick.person.slug} name={pick.person.name} has={pick.person.portrait} size={44} className="dr-head" />
    <div className="dr-rv-text">
      <p className="dr-rv-who"><b>{pick.person.name}</b> <span className="dr-rv-points num">{pick.points} <small>{words.of(MAX_FIT + MAX_FAME)}</small></span></p>
      <p className="dr-rv-job"><Flag iso2={pick.country.iso2} size="xs" alt="" /> {round ? `${t.round(pick.round + 1)} · ` : ""}{pick.country.name} · {jobWords(pick.seat, locale).name} · <b>{fitStamp(pick.fit, locale)}</b></p>
      <p className="dr-rv-why">{pick.why}{pick.better ? ` ${t.better(jobWords(pick.better.seat, locale).name, pick.better.fit)}` : ""}</p>
    </div>
  </li>;
}

/** The five seats with their one sentence each, then the three bonuses with what earned or cost them. */
export function DraftSeatsReview({ view, locale }: { view: DraftView; locale: Locale }) {
  const t = TEXT[locale];
  const picks = view.seats.flatMap(pick => pick ? [pick] : []);
  const thin = picks.filter(pick => pick.fit < 12).map(pick => jobWords(pick.seat, locale).name);
  const why: Record<string, string> = {
    fullCabinet: thin.length ? t.missedFits(joinAnd(thin, locale)) : BONUS_WORDS[locale][0].needs,
    threeRegions: t.regions(view.regions.length),
    acrossAges: t.eras(view.early, view.recent),
  };
  return <div className="dr-rv">
    <ol className="dr-rv-seats">{picks.map(pick => <Seat key={pick.seat} pick={pick} locale={locale} />)}</ol>
    <ul className="dr-rv-sums">
      <li><span>{t.seats}</span><b className="num">{view.fitTotal + view.fameTotal}</b></li>
      {BONUS_WORDS[locale].map(bonus => <li key={bonus.key} data-earned={view.bonuses[bonus.key] || undefined}>
        <span>{bonus.name}<small>{why[bonus.key]}</small></span><b className="num">{view.bonuses[bonus.key] ? `+${bonus.points}` : "0"}</b>
      </li>)}
    </ul>
  </div>;
}

/** The five countries on the world map, by name underneath, each a way to its page. */
export function DraftCountries({ view, locale }: { view: DraftView; locale: Locale }) {
  const t = TEXT[locale];
  const picks = view.seats.flatMap(pick => pick ? [pick] : []).sort((a, b) => a.round - b.round);
  if (picks.length === 0) return null;
  return <section className="dr-lands">
    <h2>{t.countries}</h2>
    <DraftMap countries={picks.map(pick => pick.country.iso3)} label={t.mapLabel(joinAnd(picks.map(pick => pick.country.name), locale))} />
    <p className="dr-land-links">{picks.map(pick => <Link key={pick.country.iso3} href={`/countries/${pick.country.slug}`}><Flag iso2={pick.country.iso2} size="xs" alt="" /> {pick.country.name}</Link>)}</p>
  </section>;
}

/** Behind disclosures: the people who were not taken, the best draft of the board once it may be told, the records. */
export function DraftReviewDetails({ review, seats, locale }: { review: DraftReview | null; seats: DraftView["seats"]; locale: Locale }) {
  const t = TEXT[locale];
  const picks = seats.flatMap(pick => pick ? [pick] : []);
  return <div className="dr-more">
    {review ? <details className="dr-detail dr-passed-pool"><summary>{t.passed}</summary>
      {!review.unlocked ? <p className="dr-detail-note">{t.locked}</p> : null}
      {review.rounds.map(round => <section key={round.round} className="dr-passed">
        <h3><Flag iso2={round.country.iso2} alt="" size="xs" /> {t.round(round.round + 1)} · {round.country.name}</h3>
        <p className="dr-detail-note">{t.seated(round.seatedName)}</p>
        {round.passedPeople.map(person => <div className="dr-passed-person" key={person.slug}>
          <Portrait slug={person.slug} name={person.name} has={person.portrait} size={36} className="dr-head" />
          <div><b>{person.name}</b>{person.role ? <span className="dr-role"> · {person.role}</span> : null}
            {person.best ? <><p>{t.bestSeat(jobWords(person.best.seat, locale).name, person.best.points)}</p><p className="dr-detail-note">{person.best.why}</p></> : null}</div>
        </div>)}
        <p className="dr-detail-note">{t.unopened} {round.unopenedCountries.map((country, index) => <span key={country.iso3}>{index ? ", " : ""}<Link href={`/countries/${country.slug}`}>{country.name}</Link></span>)}</p>
      </section>)}
    </details> : null}
    {review?.optimal ? <details className="dr-detail dr-passed-pool"><summary>{t.bestDraft(review.optimal.score)}</summary>
      <p className="dr-detail-note">{review.optimal.gap === 0 ? t.perfect : t.gap(review.optimal.gap)}</p>
      <ol className="dr-rv-seats">{[...review.optimal.seats].sort((a, b) => a.round - b.round).map(pick => <Seat key={pick.round} pick={pick} locale={locale} round />)}</ol>
    </details> : null}
    {picks.length ? <details className="dr-detail dr-passed-pool"><summary>{t.sources}</summary>
      <p className="dr-detail-note">{t.sourcesLine}</p>
      <ul className="dr-sources">{picks.map(pick => <li key={pick.seat}><a href={pick.source} target="_blank" rel="noreferrer">{pick.person.name}</a></li>)}</ul>
      <p className="dr-detail-note"><Link href="/credits">{t.credits}</Link></p>
    </details> : null}
  </div>;
}
