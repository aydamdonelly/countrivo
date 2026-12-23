/**
 * Types and text fitting for the reference share cards. Pure: no React, no `next/og`, so the
 * card data module and scripts/check-seo-source.ts can import it without the image library.
 */

/** One fact under the title: `Population / 124.5M / 12th of 196`. */
export interface OgFact {
  label: string;
  value: string;
  /** Printed muted after the value: `km²`. */
  unit?: string;
  /** Printed muted under the value. */
  note?: string;
}

export type OgArt =
  /** `bare`: no edge line, for a flag that does not fill its 4:3 canvas. */
  | { kind: "flag"; src: string; bare?: boolean }
  | { kind: "clay"; object: string };

export interface FactOgProps {
  kicker: string;
  title: string;
  /** One sentence under the title. Dropped when the title needs the room. */
  lead?: string;
  /** Up to three. When present they replace the chips. */
  facts?: OgFact[];
  /** Up to two muted words, as on the game card. */
  chips?: string[];
  /** The ink button on the panel's bottom edge; omit for a card with no action. */
  cta?: string | null;
  footer: string;
  art: OgArt;
}

/** Inner height of the card panel: 630 less the frame padding, header, footer and the panel's own padding. Measured on a render (panel from y 150 to y 526). */
export const CONTENT_HEIGHT = 297;
export const TEXT_WIDTH = 770;
export const LEAD_WIDTH = 760;
export const TITLE_SIZES = [84, 72, 60, 50, 44] as const;
export const TITLE_LINE = 1.06;
export const LEAD_SIZE = 28;
export const LEAD_LINE = 38;
/**
 * Width of one character in em. Erode 600 measures 0.451 on average over all strings the
 * cards print; the widest string of twelve or more characters measures 0.527. 0.5 for titles
 * and 0.46 for sentences never undercount a line on today's cards.
 */
export const TITLE_EM = 0.5;
export const LEAD_EM = 0.46;
/** The muted one-line texts: kicker, fact labels and notes, chips, footer. */
export const META_SIZE = 22;
/** A fact's cell. Its label, value and note each stay on one line inside it. */
export const FACT_CELL = 296;
/** A value followed by a unit (`km²`) leaves the unit its share of the cell. */
export const FACT_CELL_WITH_UNIT = 240;
/** The frame's inner width, which the footer line may take: 1200 less 64 px of padding on each side. */
export const FOOTER_WIDTH = 1072;

const HEAD = 6 + 18 + 26 + 14; // bar, kicker with its margin, title margin
const FACT_ROW = 20 + 26 + 4 + 48; // padding, label, gap, value
const FACT_NOTE = 2 + 26;
const CHIP_ROW = 20 + 26;

/** Lines a text needs at a size and width, by greedy word wrap on a character budget. */
export function wrappedLines(text: string, fontSize: number, width: number, em: number): number {
  const limit = Math.max(1, Math.floor(width / (fontSize * em)));
  let lines = 1;
  let used = 0;
  for (const word of text.split(" ")) {
    const next = used ? used + 1 + word.length : word.length;
    if (used && next > limit) { lines += 1; used = word.length; } else used = next;
  }
  return lines;
}

export interface CardFit {
  /** Title size in px. */
  size: number;
  /** Whether the lead is printed. */
  lead: boolean;
  /** Lines the title is clamped to: the lines it needs or, in the last resort, the lines its room holds. */
  lines: number;
  /** False only in the last resort: the title is cut with an ellipsis after `lines`. */
  whole: boolean;
  /** Height the title may take, in px. `lines * size * TITLE_LINE` never exceeds it. */
  room: number;
}

/**
 * The largest title size that leaves room for everything else; the lead goes before the title
 * shrinks below the smallest size. A title too long even then keeps the smallest size and is
 * cut to the lines that fit, so no title ever runs into the row under it.
 */
export function fitCard(props: FactOgProps): CardFit {
  const facts = props.facts ?? [];
  const chips = props.chips ?? [];
  const bottom = facts.length ? FACT_ROW + (facts.some((fact) => fact.note) ? FACT_NOTE : 0) : chips.length ? CHIP_ROW : 0;
  const room = CONTENT_HEIGHT - HEAD - bottom;
  const leadHeight = props.lead ? 18 + wrappedLines(props.lead, LEAD_SIZE, LEAD_WIDTH, LEAD_EM) * LEAD_LINE : 0;
  for (const withLead of props.lead ? [true, false] : [false]) {
    const titleRoom = room - (withLead ? leadHeight : 0);
    for (const size of TITLE_SIZES) {
      const lines = wrappedLines(props.title, size, TEXT_WIDTH, TITLE_EM);
      if (lines * size * TITLE_LINE <= titleRoom) return { size, lead: withLead, lines, whole: true, room: titleRoom };
    }
  }
  const size = TITLE_SIZES[TITLE_SIZES.length - 1];
  return { size, lead: false, lines: Math.max(1, Math.floor(room / (size * TITLE_LINE))), whole: false, room };
}

/** Fact values share a cell of `FACT_CELL` px: 42 px up to 13 characters, then 34, 28 and 24. */
export function factValueSize(value: string): number {
  return value.length > 19 ? 24 : value.length > 16 ? 28 : value.length > 13 ? 34 : 42;
}
