import type { Locale } from "@/i18n/locale";
import { cssRgb, hslToRgb, unpackRgb } from "@/lib/game-logic/flag-mixer/colour";
import type { MixerView } from "@/lib/game-logic/flag-mixer/view";
import { MIX_WORDS, familyNoun } from "@/lib/game-logic/flag-mixer/words";
import { Flag } from "@/ui/flag";
import { pointsTone } from "./format";
import "@/games/games.css";

/**
 * The answers review inside the result: one row per flag with the colour that was asked for,
 * the mix beside the shade in our flag set, the points it earned (the last flag doubled) and
 * the sentence on the difference. It renders the view's history and nothing else.
 */
export function Review({ view, locale }: { view: MixerView; locale: Locale }) {
  const t = MIX_WORDS[locale];
  return (
    <div className="rrows t-row">
      {view.history.map((row, i) => (
        <div key={`${i}:${row.iso2}`} className="rrow cols4 fm-review">
          <Flag iso2={row.iso2} size="xs" alt="" />
          <span className="nm">
            {row.name}
            <small className="t-meta">{familyNoun(row.family, locale)}</small>
          </span>
          <span className="v fm-swatch" role="img" aria-label={t.swatch}>
            <i style={{ backgroundColor: cssRgb(hslToRgb(row.guess)) }} />
            <i style={{ backgroundColor: cssRgb(unpackRgb(row.target)) }} />
          </span>
          <span className={`v fm-rowpts t-meta num ${pointsTone(row.points) === "bad" ? "bad" : "mute"}`}>
            {row.points * row.weight} {t.of(100 * row.weight)}
          </span>
          <small className="fm-rowdiff t-meta">{row.difference}</small>
        </div>
      ))}
    </div>
  );
}
