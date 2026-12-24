/*
 * Country Draft in words, in both languages: the five jobs, the five fit words, the three bonuses, a person's
 * years. Pure and without data, so the board, the result, the run page and the share text read the same
 * table. The engine's own English names (tables.ts) stay what saved runs and verdict lines were written with.
 */
import type { Locale, Localized } from "@/i18n/locale";
import { BONUS_POINTS, MAX_FAME, MAX_FIT } from "./tables";
import type { DraftBonuses } from "./types";

export interface JobWords {
  /** Under the seat: `Army`, `Militär`. */
  name: string;
  /** The button that seats somebody: `Seat Zapata as Army`, `Zapata ans Militär`. */
  seat(person: string): string;
  /** The seat told afterwards: `Zapata as Army`, `Zapata beim Militär`. */
  as(person: string): string;
  /** What the job asks for, in the help sheet. */
  wants: string;
}

const job = (name: string, wants: string): JobWords => ({ name, wants, seat: person => `Seat ${person} as ${name}`, as: person => `${person} as ${name}` });
const amt = (name: string, to: string, at: string, wants: string): JobWords => ({ name, wants, seat: person => `${person} ${to}`, as: person => `${person} ${at}` });

export const JOBS: Localized<readonly JobWords[]> = {
  en: [
    job("Leader", "Leads the country"),
    job("Army", "Commands the armed forces"),
    job("Money", "Runs business and finance"),
    job("Voice", "Wins people over"),
    job("Science", "Science, invention and exploration"),
  ],
  de: [
    amt("Spitze", "an die Spitze", "an der Spitze", "Führt das Land"),
    amt("Militär", "ans Militär", "beim Militär", "Befehligt die Armee"),
    amt("Geld", "ans Geld", "am Geld", "Kümmert sich um Geld und Wirtschaft"),
    amt("Stimme", "als Stimme", "als Stimme", "Gewinnt die Leute für sich"),
    amt("Forschung", "in die Forschung", "in der Forschung", "Forscht, erfindet, entdeckt"),
  ],
};

export function jobWords(seat: number, locale: Locale): JobWords {
  return JOBS[locale][seat] ?? JOBS[locale][0];
}

const FITS: Localized<readonly [number, string][]> = {
  en: [[25, "Natural fit"], [18, "Strong fit"], [12, "Plausible fit"], [6, "Thin fit"], [0, "No fit"]],
  de: [[25, "Passt genau"], [18, "Passt gut"], [12, "Passt halbwegs"], [6, "Passt kaum"], [0, "Passt nicht"]],
};

/** The stamp on a filled seat: `Natural fit`, `Passt genau`. */
export function fitStamp(fit: number, locale: Locale): string {
  const rows = FITS[locale];
  return (rows.find(([points]) => fit >= points) ?? rows[rows.length - 1])[1];
}

/** How a round went, for the marks in the bar and the one haptic of the reveal. */
export function fitMark(fit: number): "good" | "near" | "miss" {
  return fit >= 18 ? "good" : fit >= 12 ? "near" : "miss";
}

export interface BonusWords {
  key: keyof DraftBonuses;
  /** One word beside the dot. */
  short: string;
  name: string;
  needs: string;
  points: number;
}

export const BONUS_WORDS: Localized<readonly BonusWords[]> = {
  en: [
    { key: "fullCabinet", short: "Fits", name: "No bad fits", needs: "Every job is at least a plausible fit.", points: BONUS_POINTS.fullCabinet },
    { key: "threeRegions", short: "Regions", name: "Three regions", needs: "Your five come from at least three parts of the world.", points: BONUS_POINTS.threeRegions },
    { key: "acrossAges", short: "Eras", name: "Two eras", needs: "One of them worked before 1900, one after 1950.", points: BONUS_POINTS.acrossAges },
  ],
  de: [
    { key: "fullCabinet", short: "Passt", name: "Keiner fehl am Platz", needs: "Jedes Amt passt mindestens halbwegs.", points: BONUS_POINTS.fullCabinet },
    { key: "threeRegions", short: "Regionen", name: "Drei Regionen", needs: "Deine fünf kommen aus mindestens drei Teilen der Welt.", points: BONUS_POINTS.threeRegions },
    { key: "acrossAges", short: "Epochen", name: "Zwei Epochen", needs: "Eine Person wirkte vor 1900, eine nach 1950.", points: BONUS_POINTS.acrossAges },
  ],
};

interface DraftWords {
  round: (index: number, total: number) => string;
  of: (max: number) => string;
  /** `25 for the job, 10 for fame`. */
  parts: (fit: number, fame: number) => string;
  example: string;
  yesterday: (seat: string, points: number, max: number) => string;
  early: string;
  recent: string;
}

export const DRAFT_WORDS: Localized<DraftWords> = {
  en: {
    round: (index, total) => `Round ${index} of ${total}`, of: max => `of ${max}`,
    parts: (fit, fame) => `${fit} of ${MAX_FIT} for the job, ${fame} of ${MAX_FAME} for fame`,
    example: "A general fits Army, a singer fits Voice.",
    yesterday: (seat, points, max) => `Yesterday’s best seat: ${seat}, ${points} of ${max}.`,
    early: "before 1900", recent: "after 1950",
  },
  de: {
    round: (index, total) => `Runde ${index} von ${total}`, of: max => `von ${max}`,
    parts: (fit, fame) => `${fit} von ${MAX_FIT} fürs Amt, ${fame} von ${MAX_FAME} für die Bekanntheit`,
    example: "Ein General passt zum Militär, eine Sängerin zur Stimme.",
    yesterday: (seat, points, max) => `Gestern am besten besetzt: ${seat}, ${points} von ${max}.`,
    early: "vor 1900", recent: "nach 1950",
  },
};

interface Years { born: number | null; died: number | null; activeFrom: number | null; activeUntil: number | null }

function year(value: number, locale: Locale): string {
  return value < 0 ? `${-value} ${locale === "de" ? "v. Chr." : "BC"}` : String(value);
}

/** `1778 to 1850`, `born 1987`, `259 to 210 BC`; empty where the pool has no year at all. */
export function personYears(person: Years, locale: Locale): string {
  const { born, died } = person;
  const de = locale === "de";
  if (born !== null && died !== null) {
    const from = born < 0 && died < 0 ? String(-born) : year(born, locale);
    return `${from} ${de ? "bis" : "to"} ${year(died, locale)}`;
  }
  if (born !== null) return `${de ? "geboren" : "born"} ${year(born, locale)}`;
  if (died !== null) return `${de ? "gestorben" : "died"} ${year(died, locale)}`;
  if (person.activeFrom !== null) return `${de ? "aktiv seit" : "active since"} ${year(person.activeFrom, locale)}`;
  return "";
}
