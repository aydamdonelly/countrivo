import { cssRgb, unpackRgb } from "@/lib/game-logic/flag-mixer/colour";
import { PAR, mixerView, type FlagMixerState } from "@/lib/game-logic/flag-mixer/engine";
import type { ResultProps } from "@/games/types";
import { Flag } from "@/ui/flag";
import { gradeWord, pointsTone } from "./format";
import "./swatch.css";

/**
 * The result rows: the read against par, then one row per flag with the colour that was mixed,
 * the mix beside the shade in our flag set, and the points it earned (round 5 doubled).
 */
export function Result({ state }: ResultProps<FlagMixerState>) {
  const { history, total } = mixerView(state);
  const best = Math.max(0, ...history.map((row) => row.points));
  return (
    <div>
      <div className="rhead">
        <b className="t-h3">{gradeWord(total)}</b>
        <span className="rfacts t-body">
          par <b className="num">{PAR}</b>, best flag <b className="num">{best}</b>
        </span>
      </div>
      <div className="rrows t-row">
        {history.map((row) => (
          <div key={row.iso3} className="rrow cols4">
            <Flag iso2={row.iso2} size="xs" alt="" />
            <span className="nm">
              {row.name}
              <small className="t-meta">{row.family}</small>
            </span>
            <span className="v fm-swatch" role="img" aria-label="Your mix beside the shade in our flag set">
              <i style={{ backgroundColor: cssRgb(unpackRgb(row.guess)) }} />
              <i style={{ backgroundColor: cssRgb(unpackRgb(row.target)) }} />
            </span>
            <span className={`v fm-rowpts t-meta num ${pointsTone(row.points) === "bad" ? "bad" : "mute"}`}>
              {row.points * row.weight} of {100 * row.weight}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
