import { getCountryByIso3 } from "@/lib/data/countries";
import { cssRgb, unpackRgb } from "@/lib/game-logic/flag-mixer/colour";
import type { RunDetailProps } from "@/games/types";
import { Flag } from "@/ui/flag";
import { gradeWord, pointsTone } from "./format";
import "./swatch.css";

/** Round 5 counts double. Spelled out here so this server component does not load the flag data. */
const WEIGHTS: readonly number[] = [1, 1, 1, 1, 2];

function numbers(value: unknown): (number | null)[] {
  return Array.isArray(value) ? value.map((x) => (typeof x === "number" && Number.isInteger(x) ? x : null)) : [];
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((x): x is string => typeof x === "string") : [];
}

function swatch(packed: number | null): string | undefined {
  return packed === null || packed < 0 || packed > 0xffffff ? undefined : cssRgb(unpackRgb(packed));
}

/**
 * The rows behind a shared Flag Mixer run. A run page exists for daily runs only, so it shows
 * nothing before the game is listed as a daily. It reads nothing but the stored result, and
 * the server hands that to another device only once the day is over (anonymousRunDetail in
 * src/server/anonymous-runs.ts), so today's shades are never read from a shared run.
 */
export function RunDetail({ run }: RunDetailProps) {
  const json = run.resultJson ?? {};
  const flags = strings(json.flags);
  if (json.v !== 1 || flags.length === 0) return null;
  const families = strings(json.families);
  const points = numbers(json.points);
  const guesses = numbers(json.guesses);
  const targets = numbers(json.targets);
  const total = typeof json.total === "number" ? json.total : null;
  return (
    <div>
      {total !== null ? (
        <div className="rhead">
          <b className="t-h3">{gradeWord(total)}</b>
          <span className="rfacts t-body">
            <b className="num">{total}</b> of 600
          </span>
        </div>
      ) : null}
      <div className="rrows t-row">
        {flags.map((iso3, i) => {
          const country = getCountryByIso3(iso3);
          const p = points[i] ?? null;
          const w = WEIGHTS[i] ?? 1;
          return (
            <div key={`${iso3}-${i}`} className="rrow cols4">
              <Flag iso2={country?.iso2 ?? null} size="xs" alt="" />
              <span className="nm">
                {country?.displayName ?? iso3}
                {families[i] ? <small className="t-meta">{families[i]}</small> : null}
              </span>
              <span className="v fm-swatch" role="img" aria-label="The mix beside the shade in our flag set">
                <i style={{ backgroundColor: swatch(guesses[i] ?? null) }} />
                <i style={{ backgroundColor: swatch(targets[i] ?? null) }} />
              </span>
              <span className={`v fm-rowpts t-meta num ${p !== null && pointsTone(p) === "bad" ? "bad" : "mute"}`}>{p === null ? "" : `${p * w} of ${100 * w}`}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
