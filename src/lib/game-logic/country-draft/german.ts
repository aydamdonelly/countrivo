/*
 * What a person of the draft is called and was, in the reader's language. Boards, snapshots and saved runs
 * hold the English note of the pool they were dealt from; German is looked up here, by person, when a view is
 * made. A German note counts only for the English note it was written against (scripts/build-draft-german.mjs
 * keeps the table whole), so a board from an older pool can never show a translation of a sentence it does not carry.
 */
import { draftGermanNote } from "@/lib/data/draft-german";
import type { Locale } from "@/i18n/locale";

interface Told { slug: string; name: string; note: string }

function sentence(text: string): string {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

/** `Friedrich der Große` in German, the name of the pool otherwise. */
export function personName(person: Pick<Told, "slug" | "name">, locale: Locale): string {
  return locale === "de" ? draftGermanNote(person.slug)?.nameDe ?? person.name : person.name;
}

/** What somebody was in one or two words: `General`, `Sängerin`. Empty for a person the table does not know. */
export function personRole(person: Pick<Told, "slug">, locale: Locale): string {
  const row = draftGermanNote(person.slug);
  return row ? locale === "de" ? row.roleDe : row.role : "";
}

/** The note of the pool as a sentence without its full stop: `General who freed Argentina, Chile and Peru`. */
export function personNote(person: Told, locale: Locale): string {
  const row = draftGermanNote(person.slug);
  // A corrected English note, like a German one, counts only for the note of the pool it was written against.
  return sentence(row && row.en === person.note ? locale === "de" ? row.de : row.enNow ?? person.note : person.note);
}

/** What a seat does, after `mit`, `von` and `zu`: German melts the article into the preposition (`vom Militär`, `zum Militär`). */
const JOBS_DE: readonly { mit: string; von: string; zu: string }[] = [
  { mit: "mit dem Führen eines Landes", von: "vom Führen eines Landes", zu: "zum Führen eines Landes" },
  { mit: "mit dem Militär", von: "vom Militär", zu: "zum Militär" },
  { mit: "mit Geld und Wirtschaft", von: "von Geld und Wirtschaft", zu: "zu Geld und Wirtschaft" },
  { mit: "mit dem Reden vor vielen Leuten", von: "vom Reden vor vielen Leuten", zu: "zum Reden vor vielen Leuten" },
  { mit: "mit Forschung und Entdeckung", von: "von Forschung und Entdeckung", zu: "zu Forschung und Entdeckung" },
];
const THIS_JOB_DE = { mit: "mit diesem Amt", von: "von diesem Amt", zu: "zu diesem Amt" };

/** The second sentence of a German career line, worded by the fit it explains, like `fitConnection` in English. */
function fitConnectionDe(seat: number, fit: number): string {
  const job = JOBS_DE[seat] ?? THIS_JOB_DE;
  if (fit <= 0) return `Das hat ${job.mit} nichts zu tun, also passt es hier nicht.`;
  if (fit < 12) return `Das ist weit weg ${job.von}, also passt es hier kaum.`;
  if (fit < 18) return `Das hat nur am Rand ${job.mit} zu tun, zählt hier aber ein wenig.`;
  if (fit < 25) return `Das hat viel ${job.mit} zu tun.`;
  return `Das passt genau ${job.zu}.`;
}

/** Why a seat scored what it scored, in German: what the person was, then how that meets the job. */
export function whyLineDe(person: Told, seat: number, fit: number): string {
  return `${personNote(person, "de")}. ${fitConnectionDe(seat, fit)}`;
}
