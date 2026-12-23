import { useMemo } from "react";
import { ART_HEIGHT, ART_WIDTH, paintArt } from "@/lib/game-logic/flag-mixer/art";
import { cn } from "@/lib/utils";

export interface FlagArtProps {
  /** The flag template and its palette, as the view carries them (the mixed slot may be -1). */
  art: string;
  palette: readonly number[];
  mixSlot: number;
  /** The CSS colour of the mixed slot. */
  colour: string;
  /** Unique per flag on the page, so two copies never share an id. */
  prefix: string;
  /** What the picture is, for a screen reader. */
  label: string;
  className?: string;
}

/**
 * One flag as inline SVG. The mixed colour is `currentColor`, so a slider move changes one
 * style property and nothing is rebuilt. The markup comes from src/data/flag-mixer.json,
 * which scripts/build-flag-mixer.ts writes from an allow-list of drawing tags and attributes
 * and scripts/check-flag-mixer.ts re-reads; no user input ever reaches it.
 *
 * The drawing sits in a nested 640 by 480 viewport. Many flags are drawn wider than the 4:3
 * box and rely on being cropped to it, and the outer element is often not 4:3 itself (the
 * stage on a phone is wider or taller), so without the inner viewport the surplus would show.
 */
export function FlagArt({ art, palette, mixSlot, colour, prefix, label, className }: FlagArtProps) {
  const markup = useMemo(() => ({ __html: paintArt(art, palette, mixSlot, prefix) }), [art, palette, mixSlot, prefix]);
  return (
    <svg className={cn("fm-art", className)} viewBox={`0 0 ${ART_WIDTH} ${ART_HEIGHT}`} role="img" aria-label={label} style={{ color: colour }}>
      <svg className="fm-art-box" width={ART_WIDTH} height={ART_HEIGHT} viewBox={`0 0 ${ART_WIDTH} ${ART_HEIGHT}`} overflow="hidden" dangerouslySetInnerHTML={markup} />
      <rect className="fm-art-edge" x="1" y="1" width={ART_WIDTH - 2} height={ART_HEIGHT - 2} />
    </svg>
  );
}
