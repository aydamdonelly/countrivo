import type { DraftAppointmentView, DraftPersonView, DraftView } from "@/lib/game-logic/country-draft/public-view";
import { seatIndex, type SeatIdx } from "@/lib/game-logic/country-draft/types";
import { BONUS_WORDS, JOBS, type BonusWords } from "@/lib/game-logic/country-draft/words";
import type { Locale, Localized } from "@/i18n/locale";
import { cn } from "@/lib/utils";
import { Portrait } from "@/ui/portrait";

const JOB_ART = ["chair", "field", "purse", "voice", "desk"] as const;

/** The clay object of a job: an armchair, a helmet, a purse, a megaphone, a cogwheel. */
export function JobArt({ seat, size = 44 }: { seat: number; size?: number }) {
  // 168 px files (scripts/build-clay-sizes.mjs): a seat is 56 CSS pixels at most, and the five 384 px sources weigh 470 KB.
  // eslint-disable-next-line @next/next/no-img-element -- small transparent clay stills at a fixed size
  return <img className="dr-job-art" src={`/clay/${JOB_ART[seat] ?? "chair"}.168.webp`} alt="" width={size} height={size} loading="eager" decoding="async" />;
}

const TEXT: Localized<{ cabinet: string; free: (job: string) => string; filled: (person: string, job: string, points: number) => string; put: (person: string, job: string) => string; chosen: (person: string, job: string) => string; points: string }> = {
  en: {
    cabinet: "Your cabinet", free: job => `${job}, free`, filled: (person, job, points) => `${job}: ${person}, ${points} points`,
    put: (person, job) => `Try ${person} as ${job}`, chosen: (person, job) => `${person} as ${job}, not locked yet`, points: "points",
  },
  de: {
    cabinet: "Dein Kabinett", free: job => `${job}, frei`, filled: (person, job, points) => `${job}: ${person}, ${points} Punkte`,
    put: (person, job) => `${person} probeweise: ${job}`, chosen: (person, job) => `${person}: ${job}, noch nicht fest`, points: "Punkte",
  },
};

interface SeatsProps {
  seats: DraftView["seats"];
  locale: Locale;
  /** The person in the hand: free seats can be tapped, the chosen one shows the head. */
  held?: DraftPersonView | null;
  chosen?: SeatIdx | null;
  onSeat?: (seat: SeatIdx) => void;
  disabled?: boolean;
  /** The seat that was filled a moment ago: its head drops in and its points wait for the verdict. */
  landed?: SeatIdx | null;
  /** Larger heads and the names under them: the picture of a finished cabinet. */
  picture?: boolean;
}

/** The five seats of the cabinet: an empty chair with its job, or the head that sits there with its points. */
export function Seats({ seats, locale, held = null, chosen = null, onSeat, disabled, landed = null, picture }: SeatsProps) {
  const t = TEXT[locale], size = picture ? 56 : 44;
  return <ol className={cn("dr-seats", picture && "dr-seats-picture")} aria-label={t.cabinet} data-pick={held && onSeat ? "" : undefined}>
    {JOBS[locale].map((job, index) => {
      const seat = seatIndex(index);
      if (seat === null) return null;
      const pick: DraftAppointmentView | null = seats[seat] ?? null;
      const trying = !pick && held && chosen === seat;
      const body = <>
        <span className="dr-seat-art">
          {pick ? <Portrait slug={pick.person.slug} name={pick.person.name} has={pick.person.portrait} size={size} className={cn("dr-head", landed === seat && "rv-truth")} />
            : trying ? <Portrait slug={held.slug} name={held.name} has={held.portrait} size={size} className="dr-head" />
            : <JobArt seat={seat} size={size} />}
        </span>
        <span className="dr-seat-job">{job.name}</span>
        {picture && pick ? <span className="dr-seat-who">{pick.person.name}</span> : null}
        <span className={cn("dr-seat-points num", landed === seat && "rv-verdict")} aria-hidden="true">{pick ? pick.points : ""}</span>
      </>;
      const state = pick ? "filled" : trying ? "chosen" : "free";
      return <li key={job.name} data-state={state} data-landed={landed === seat || undefined}>
        {!pick && held && onSeat
          ? <button type="button" className="dr-seat" disabled={disabled} aria-pressed={chosen === seat} aria-label={trying ? t.chosen(held.name, job.name) : t.put(held.name, job.name)} onClick={() => onSeat(seat)}>{body}</button>
          : <div className="dr-seat" role="group" aria-label={pick ? t.filled(pick.person.name, job.name, pick.points) : t.free(job.name)}>{body}</div>}
      </li>;
    })}
  </ol>;
}

type BonusState = "earned" | "half" | "open" | "missed";

/** Where the three bonuses stand, read from the seats that are filled and nothing else. */
function bonusStates(view: DraftView): Record<"fullCabinet" | "threeRegions" | "acrossAges", BonusState> {
  const picks = view.seats.flatMap(pick => pick ? [pick] : []);
  const done = picks.length === view.seats.length;
  const settle = (earned: boolean, underway: boolean): BonusState => earned ? "earned" : done ? "missed" : underway ? "half" : "open";
  return {
    fullCabinet: picks.some(pick => pick.fit < 12) ? "missed" : settle(done, picks.length > 0),
    threeRegions: settle(view.regions.length >= 3, view.regions.length > 0),
    acrossAges: settle(view.early && view.recent, view.early || view.recent),
  };
}

const STATE_WORDS: Localized<Record<BonusState, string>> = {
  en: { earned: "earned", half: "on the way", open: "open", missed: "missed" },
  de: { earned: "geschafft", half: "auf dem Weg", open: "offen", missed: "verpasst" },
};

const BONUS_LABEL: Localized<string> = { en: "Bonuses", de: "Boni" };

/** A bonus in the words of the moment: how far it is, or that it is earned. */
interface BonusLine { label: string; fits: (earned: boolean) => string; regions: (count: number) => string; eras: (count: number) => string }
const BONUS_LINE: Localized<BonusLine> = {
  en: { label: "Bonus", fits: earned => earned ? "every job fits" : "every job fits so far", regions: count => `${Math.min(count, 3)} of 3 regions`, eras: count => `${count} of 2 eras` },
  de: { label: "Bonus", fits: earned => earned ? "jedes Amt passt" : "bisher passt jedes Amt", regions: count => `${Math.min(count, 3)} von 3 Regionen`, eras: count => `${count} von 2 Epochen` },
};

/**
 * The three bonuses in words, under the seats from the first filled one on: `Bonus: every job fits so far ·
 * 2 of 3 regions · 1 of 2 eras`. A count says what a bonus wants and how far it is; three dots with one word each
 * said neither. A bonus that can no longer be earned leaves the line: there is nothing left to do for it.
 */
export function BonusDots({ view, locale }: { view: DraftView; locale: Locale }) {
  const states = bonusStates(view), t = BONUS_LINE[locale];
  const words: Record<BonusWords["key"], string> = {
    fullCabinet: t.fits(states.fullCabinet === "earned"),
    threeRegions: t.regions(view.regions.length),
    acrossAges: t.eras(Number(view.early) + Number(view.recent)),
  };
  const open = BONUS_WORDS[locale].filter(bonus => states[bonus.key] !== "missed");
  return <ul className="dr-bonuses" aria-label={BONUS_LABEL[locale]}>
    {open.length ? <li className="dr-bonuses-label" aria-hidden="true">{t.label}</li> : null}
    {BONUS_WORDS[locale].map(bonus => {
      const state = states[bonus.key];
      return <li key={bonus.key} data-state={state} data-after={open.indexOf(bonus) > 0 || undefined}>
        {state === "missed" ? null : <span aria-hidden="true">{words[bonus.key]}</span>}
        {/* the points are added with the fifth seat, and that is when they are printed */}
        {view.bonuses[bonus.key] ? <b className="num rv-verdict" aria-hidden="true">+{bonus.points}</b> : null}
        <span className="sr-only">{bonus.name}: {STATE_WORDS[locale][state]}. {bonus.needs}</span>
      </li>;
    })}
  </ul>;
}
