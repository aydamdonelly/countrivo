import notes from "@/data/draft-notes-de.json";

/** One person of the draft pools: the English note it was written against, the role in both languages, the German note. */
interface DraftGermanNote {
  en: string;
  /** The English note as it is told now, where the note of the pool states something wrong. */
  enNow?: string;
  role: string;
  roleDe: string;
  de: string;
  /** The usual German form of the name, where there is one: `Friedrich der Große`. */
  nameDe?: string;
}

const index: Readonly<Record<string, DraftGermanNote>> = notes;

/** Written by scripts/build-draft-german.mjs. Server side only: the file holds every person of every pool. */
export function draftGermanNote(slug: string): DraftGermanNote | undefined {
  return index[slug];
}
