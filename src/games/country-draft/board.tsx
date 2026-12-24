import { useEffect, useRef, useState, type CSSProperties } from "react";
import { boardOwnsKeys, isGameHelpOpen, oncePerPress, playedByKeys, standOn, useWindowKey } from "@/features/play/keys";
import { PlayDock, PlayStage, useFrameTelling } from "@/features/play/shell/stage";
import type { DraftBestSeat, DraftCountryView, DraftView } from "@/lib/game-logic/country-draft/public-view";
import { MAX_FAME, MAX_FIT, ROUNDS } from "@/lib/game-logic/country-draft/tables";
import { poolIndex, seatIndex, type PoolIdx, type SeatIdx } from "@/lib/game-logic/country-draft/types";
import { DRAFT_WORDS, fitMark, fitStamp, jobWords, personYears } from "@/lib/game-logic/country-draft/words";
import { useLocale, useText } from "@/i18n/context";
import { englishCountry } from "@/i18n/english";
import type { Locale, Localized } from "@/i18n/locale";
import { regionName } from "@/i18n/regions";
import { Button } from "@/ui/button";
import { CountUp } from "@/ui/count-up";
import { Flag } from "@/ui/flag";
import { UserIcon } from "@/ui/icons/user";
import { Portrait } from "@/ui/portrait";
import type { DraftCommitAction } from "./module";
import { BonusDots, Seats } from "./seats";
import "@/games/games.css";

interface Words {
  takeTitle: string;
  takeSub: string;
  takeHint: string;
  countries: string;
  people: (country: string, iso3: string) => string;
  whoTitle: string;
  whoHint: string;
  seatHint: (person: string) => string;
  lastSeat: (person: string, job: string) => string;
  next: string;
  finish: string;
  keys: string;
  takeKeys: string;
  told: (seat: string, stamp: string, points: number, max: number, note: string) => string;
  asked: (round: number) => string;
}

const TEXT: Localized<Words> = {
  en: {
    takeTitle: "Take a country", takeSub: "You get three of its people.", takeHint: "Choose a country",
    countries: "Three countries", people: (country, iso3) => `Three people from ${englishCountry(iso3, country)}`,
    whoTitle: "Who gets a job?", whoHint: "Choose a person", seatHint: person => `Now choose an open job for ${person}`,
    lastSeat: (person, job) => `${job} is the last open job for ${person}`,
    next: "Next country", finish: "See your cabinet", keys: "Keys 1 to 3 choose, Enter locks", takeKeys: "Keys 1 to 3 take a country",
    told: (seat, stamp, points, max, note) => `${seat}. ${stamp}, ${points} of ${max} points. ${note}.`,
    asked: round => `Round ${round} of ${ROUNDS}.`,
  },
  de: {
    takeTitle: "Nimm dir ein Land", takeSub: "Du bekommst drei Menschen von dort.", takeHint: "Wähl ein Land",
    countries: "Drei Länder", people: country => `Drei Menschen: ${country}`,
    whoTitle: "Wer bekommt ein Amt?", whoHint: "Wähl eine Person", seatHint: person => `Jetzt oben ein freies Amt für ${person}`,
    lastSeat: (person, job) => `${job} ist das letzte freie Amt für ${person}`,
    next: "Nächstes Land", finish: "Dein Kabinett ansehen", keys: "Tasten 1 bis 3 wählen, Enter legt fest", takeKeys: "Tasten 1 bis 3 wählen ein Land",
    told: (seat, stamp, points, max, note) => `${seat}. ${stamp}, ${points} von ${max} Punkten. ${note}.`,
    asked: round => `Runde ${round} von ${ROUNDS}.`,
  },
};

/** `Western Europe` under a country; a part of the world too long for a card gives way to its continent. */
function regionLabel(country: DraftCountryView, locale: Locale): string {
  const [continent, part] = country.region.split(" · ");
  const name = regionName(part ?? continent, locale);
  return name.length > 18 ? regionName(continent, locale) : name;
}

interface DraftBoardProps {
  view: DraftView;
  /** A move is out and nothing covers the wait. */
  busy: boolean;
  /** Any move is out: the button waits. */
  commitBusy: boolean;
  act(action: DraftCommitAction): void;
}

/** People take a tap this long after they have come in: the second tap of a double tap on a country must not seat anybody. */
const ARRIVE_MS = 400;

/**
 * One calm screen per step. On top the five seats; below them the choice of the moment: three countries, then
 * the three people of the one that was taken. A tap on a country takes it: the three are in plain view and
 * nothing about their people is known before, so there is nothing to look at first. A person and a seat are
 * only selected by a tap, and the one button in the dock says what it locks ("Seat Maradona as Voice"). So a
 * round is country, person, seat, button. A new round starts with nothing chosen: the round is the key.
 */
export function Board(props: DraftBoardProps) {
  const { view } = props;
  return <Round key={`${view.round}:${view.phase === "country" ? "c" : "p"}`} {...props} />;
}

function Round({ view, busy, commitBusy, act }: DraftBoardProps) {
  const locale = useLocale(), t = useText(TEXT), words = DRAFT_WORDS[locale];
  const nameOf = (_iso3: string, name: string) => name;
  const telling = useFrameTelling();
  const root = useRef<HTMLDivElement>(null), dock = useRef<HTMLDivElement>(null);
  // The country that was tapped. It is sent as soon as the board is free: at once, or when the server has confirmed the round before.
  // After a move that failed the same country can be tapped again: every tap is a new one (n).
  // It belongs to its round: the country of round one is not the pressed one of round two.
  const [taken, setTaken] = useState<{ c: PoolIdx; n: number; round: number } | null>(null);
  const sent = useRef(0);
  const [arrived, setArrived] = useState(false);
  const [person, setPerson] = useState<PoolIdx | null>(null);
  const [seat, setSeat] = useState<SeatIdx | null>(null);
  const free = view.seats.flatMap((pick, index) => { const at = seatIndex(index); return pick === null && at !== null ? [at] : []; });
  const filled = view.seats.length - free.length;
  const held = person === null ? null : view.people[person] ?? null;
  const landed = view.phase === "seated" ? view.lastSeat : null;
  const reveal = landed === null ? null : view.seats[landed];
  const last = view.round === ROUNDS - 1;
  /** Counts the persons picked in this round: each pick sends the focus to the seats once they are drawn as buttons. */
  const [seating, setSeating] = useState(0);
  useEffect(() => {
    if (seating > 0) standOn(root.current?.querySelector<HTMLElement>('button.dr-seat[aria-pressed="true"]') ?? root.current?.querySelector<HTMLElement>("button.dr-seat"));
  }, [seating]);
  // A keyboard player keeps a place to stand: the first choice of a new step, "Next country" once somebody is seated.
  // The board is drawn anew for every step, so what the player used last is asked, not remembered here.
  const seated = view.phase === "seated";
  useEffect(() => {
    if (!playedByKeys() || view.round === 0 && view.phase === "country") return;
    standOn(seated ? dock.current?.querySelector("button") : root.current?.querySelector<HTMLElement>(".dr-choice button"));
  }, [seated, view.round, view.phase]);

  function take(index: PoolIdx) {
    // While the server confirms the round before, the next three countries are already in view: a tap is kept, not lost.
    if (view.phase !== "country" || busy && !commitBusy) return;
    setTaken(old => ({ c: index, n: (old?.n ?? 0) + 1, round: view.round }));
  }
  useEffect(() => {
    if (taken === null || taken.round !== view.round || sent.current === taken.n || commitBusy || view.phase !== "country") return;
    sent.current = taken.n;
    act({ t: "open", c: taken.c });
  }, [taken, commitBusy, view.phase, view.round, act]);
  useEffect(() => {
    if (view.phase !== "people") return;
    const timer = window.setTimeout(() => setArrived(true), ARRIVE_MS);
    return () => window.clearTimeout(timer);
  }, [view.phase]);

  function choosePerson(index: PoolIdx) {
    if (busy || !arrived) return;
    setPerson(index);
    // One free seat left is no choice: it is taken at once, and the button says so.
    if (free.length === 1) setSeat(free[0]);
    // The seats stand above the people: the focus goes up to the first free one, so the next step is one key away.
    setSeating(count => count + 1);
  }
  function go() {
    if (commitBusy) return;
    if (view.phase === "people") { if (person !== null && seat !== null) act({ t: "appoint", i: person, s: seat }); }
    // The first press of an impatient player ends the telling, the next one goes on.
    else if (view.phase === "seated") { if (telling.armed()) act({ t: "next" }); else telling.skip(); }
  }

  // 1 to 3 take a country or choose a person, Enter does what the button does.
  useWindowKey(event => {
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey || isGameHelpOpen() || !boardOwnsKeys(root.current)) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
    if (/^[1-3]$/.test(event.key) && view.phase !== "seated") {
      const index = poolIndex(Number(event.key) - 1);
      if (index === null || busy) return;
      event.preventDefault();
      // A number takes a country for good: not while the focus is on a link or a button outside the board.
      const foreign = target instanceof HTMLElement && /^(BUTTON|A|SUMMARY)$/.test(target.tagName) && !target.closest(".dr");
      // The focus goes with the choice, so a keyboard player sees which one is on its way.
      if (view.phase === "country" && view.countries[index]) { if (!foreign) { standOn(root.current?.querySelectorAll<HTMLElement>("button.dr-country")[index]); take(index); } }
      else if (view.phase === "people" && view.people[index]) choosePerson(index);
    } else if (event.key === "Enter") {
      // Enter on a focused button or link already presses it; on the seat that is already chosen it locks that.
      const onChosen = target instanceof HTMLElement && target.matches('button.dr-seat[aria-pressed="true"]');
      if (!onChosen && target instanceof HTMLElement && /^(BUTTON|A|SUMMARY)$/.test(target.tagName)) return;
      event.preventDefault();
      go();
    }
  });

  const opening = taken !== null && taken.round === view.round ? taken.c : null;
  const button = view.phase === "country" ? null
    : view.phase === "people" ? held && seat !== null ? jobWords(seat, locale).seat(held.name) : null
    : last ? t.finish : t.next;
  const hint = view.phase === "country" ? t.takeHint : held ? t.seatHint(held.name) : t.whoHint;

  return <>
    <PlayStage ref={root} className="dr" data-phase={view.phase}>
      <div className="dr-top">
        <Seats seats={view.seats} locale={locale} held={view.phase === "people" ? held : null} chosen={seat} onSeat={view.phase === "people" ? setSeat : undefined} disabled={busy} landed={landed} />
        {filled > 0 ? <BonusDots view={view} locale={locale} /> : null}
      </div>

      {view.phase === "country" ? <div className="dr-choice">
        <div className="dr-ask"><h2>{t.takeTitle}</h2><p>{view.round === 0 ? t.takeSub : words.round(view.round + 1, ROUNDS)}</p></div>
        <div className="dr-countries" role="group" aria-label={t.countries}>
          {view.countries.map((item, index) => {
            const at = poolIndex(index);
            if (at === null) return null;
            return <button type="button" key={item.iso3} className="dr-country" disabled={busy} aria-pressed={opening === at} onKeyDown={oncePerPress} onClick={event => { if (event.detail < 2) take(at); }}>
              <Flag iso2={item.iso2} size="l" alt="" eager />
              <b>{nameOf(item.iso3, item.name)}</b>
              <small>{regionLabel(item, locale)}</small>
              <span className="dr-three" aria-hidden="true"><UserIcon size={18} /><UserIcon size={18} /><UserIcon size={18} /></span>
            </button>;
          })}
        </div>
        {view.round === 0 ? <p className="dr-teach">{words.example}{view.yesterday ? <> <span>{yesterdayLine(view.yesterday, locale)}</span></> : null}</p> : null}
      </div> : null}

      {view.phase === "people" && view.country ? <div className="dr-choice">
        <div className="dr-ask"><h2>{t.whoTitle}</h2><p><Flag iso2={view.country.iso2} size="xs" alt="" eager /> {nameOf(view.country.iso3, view.country.name)} · {words.round(view.round + 1, ROUNDS)}</p></div>
        <div className="dr-people" role="group" data-arrived={arrived || undefined} aria-label={t.people(nameOf(view.country.iso3, view.country.name), view.country.iso3)}>
          {view.people.map((item, index) => {
            const at = poolIndex(index);
            if (at === null) return null;
            const years = personYears(item, locale);
            // The two eras of the bonus are told once the bonuses are on the board, and only while one is still missing.
            const era = filled === 0 ? null : item.era === "early" && !view.early ? words.early : item.era === "recent" && !view.recent ? words.recent : null;
            return <button type="button" key={item.slug} className="dr-person" style={{ "--i": index } as CSSProperties} disabled={busy} aria-pressed={person === at} onKeyDown={oncePerPress} onClick={() => choosePerson(at)}>
              <Portrait slug={item.slug} name={item.name} has={item.portrait} size={56} className="dr-head" />
              <span className="dr-person-text">
                <b>{item.name}</b>
                {item.role ? <span className="dr-role">{item.role}</span> : null}
                {years || era ? <small>{[years, era].filter(Boolean).join(" · ")}</small> : null}
              </span>
            </button>;
          })}
        </div>
      </div> : null}

      {reveal ? <div className="dr-reveal" data-q={fitMark(reveal.fit)}>
        <Portrait slug={reveal.person.slug} name={reveal.person.name} has={reveal.person.portrait} size={96} className="dr-head" />
        <h2>{jobWords(reveal.seat, locale).as(reveal.person.name)}</h2>
        {/* hidden from a screen reader: the number counts up, and the status line below says all of it once */}
        <div className="dr-outcome" aria-hidden="true">
          <p className="dr-stamp rv-gap"><span>{fitStamp(reveal.fit, locale)}</span></p>
          <p className="dr-points rv-verdict"><b>+<CountUp key={String(telling.told)} value={reveal.points} duration={400} animate={telling.told && telling.live} /></b> <small>{words.of(MAX_FIT + MAX_FAME)}</small></p>
          <p className="dr-note rv-verdict">{reveal.note}.</p>
          <p className="dr-parts rv-verdict">{words.parts(reveal.fit, reveal.fame)}</p>
        </div>
      </div> : null}

      <p className="sr-only" role="status">
        {reveal ? t.told(jobWords(reveal.seat, locale).as(reveal.person.name), fitStamp(reveal.fit, locale), reveal.points, MAX_FIT + MAX_FAME, reveal.note)
          : held && seat !== null && free.length === 1 ? t.lastSeat(held.name, jobWords(seat, locale).name)
          : held && seat === null ? `${t.seatHint(held.name)}.`
          : view.phase === "country" ? `${t.asked(view.round + 1)} ${t.takeTitle}.` : ""}
      </p>
      <p className="dr-keys" aria-hidden="true">{view.phase === "seated" ? "" : view.phase === "country" ? t.takeKeys : t.keys}</p>
    </PlayStage>
    <PlayDock ref={dock} hint={hint}>
      {button ? <Button block className="dr-go" disabled={commitBusy} onClick={go} onKeyDown={view.phase === "seated" ? oncePerPress : undefined}>{button}</Button> : undefined}
    </PlayDock>
  </>;
}

function yesterdayLine(best: DraftBestSeat, locale: Locale): string {
  return DRAFT_WORDS[locale].yesterday(jobWords(best.seat, locale).as(best.name), best.points, MAX_FIT + MAX_FAME);
}
