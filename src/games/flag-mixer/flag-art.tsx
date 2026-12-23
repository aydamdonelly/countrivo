import { useMemo } from "react";
import { ART_HEIGHT, ART_WIDTH, paintArt, paintMask } from "@/lib/game-logic/flag-mixer/art";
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
  /** Light stripes over the part to mix: "this part is yours". The board shows them until a slider moves. */
  hatch?: boolean;
  className?: string;
}

/** The stripes: one tile of the pattern in the template's 640 by 480 units, half of it painted. */
const STRIPE = 36;

/**
 * One flag as inline SVG. The mixed colour is `currentColor`, so a slider move changes one
 * style property and nothing is rebuilt. The markup comes from src/data/flag-mixer.json,
 * which scripts/build-flag-mixer.ts writes from an allow-list of drawing tags and attributes
 * and scripts/check-flag-mixer.ts re-reads; no user input ever reaches it.
 *
 * The drawing sits in a nested 640 by 480 viewport. Many flags are drawn wider than the 4:3
 * box and rely on being cropped to it, and the outer element is often not 4:3 itself (the
 * stage on a phone is wider or taller), so without the inner viewport the surplus would show.
 *
 * The stripes are a second layer in the same outer svg, so both scale together: a diagonal
 * pattern seen through a mask that is the template itself, white where the part to mix shows
 * and black where any other colour lies on top of it. A star on a field therefore cuts its
 * own shape out of the field's stripes. The layer holds no colour of the flag.
 *
 * No state, effect or ref hook in this file: the form without JavaScript renders it on the
 * server (no-script.tsx), where those hooks do not exist.
 */
export function FlagArt({ art, palette, mixSlot, colour, prefix, label, hatch, className }: FlagArtProps) {
  const markup = useMemo(() => ({ __html: paintArt(art, palette, mixSlot, prefix) }), [art, palette, mixSlot, prefix]);
  const slots = palette.length;
  const mask = useMemo(() => (hatch ? { __html: paintMask(art, slots, mixSlot, `${prefix}h-`, "white", "black") } : null), [hatch, art, slots, mixSlot, prefix]);
  return (
    <svg className={cn("fm-art", className)} viewBox={`0 0 ${ART_WIDTH} ${ART_HEIGHT}`} role="img" aria-label={label} style={{ color: colour }}>
      <svg className="fm-art-box" width={ART_WIDTH} height={ART_HEIGHT} viewBox={`0 0 ${ART_WIDTH} ${ART_HEIGHT}`} overflow="hidden" dangerouslySetInnerHTML={markup} />
      {mask ? (
        <svg className="fm-art-box fm-art-hatch" width={ART_WIDTH} height={ART_HEIGHT} viewBox={`0 0 ${ART_WIDTH} ${ART_HEIGHT}`} overflow="hidden" aria-hidden="true">
          <defs>
            <pattern id={`${prefix}h-hatch`} width={STRIPE} height={STRIPE} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width={STRIPE / 2} height={STRIPE} fill="currentColor" />
            </pattern>
            <mask id={`${prefix}h-mask`} maskUnits="userSpaceOnUse" x="0" y="0" width={ART_WIDTH} height={ART_HEIGHT} dangerouslySetInnerHTML={mask} />
          </defs>
          <rect width={ART_WIDTH} height={ART_HEIGHT} fill={`url(#${prefix}h-hatch)`} mask={`url(#${prefix}h-mask)`} />
        </svg>
      ) : null}
      <rect className="fm-art-edge" x="1" y="1" width={ART_WIDTH - 2} height={ART_HEIGHT - 2} />
    </svg>
  );
}
