import { getCountryByIso3 } from "@/lib/data/countries";
import { calledName, formatArea, guessLine, heldName, sentenceStart, timesWord } from "@/lib/game-logic/size-up/rules";
import type { RunDetailProps } from "@/games/types";
import { gradeWord, pointsTone } from "./format";
import "./size-up.css";

function strings(v: unknown): string[] | null {
  return Array.isArray(v) && v.every((s) => typeof s === "string") ? v : null;
}

function numbers(v: unknown): number[] | null {
  return Array.isArray(v) && v.every((n) => typeof n === "number" && Number.isFinite(n)) ? v : null;
}

/**
 * The rows behind a shared Size Up run. A run page exists for daily runs only, so it shows
 * nothing before the game is listed as a daily. It reads nothing but the stored result,
 * `{ v: 1, total, points, weights, guesses, references, targets, areas, referenceAreas }`, and
 * the server hands that to another device only once the day is over (anonymousRunDetail in
 * src/server/anonymous-runs.ts), so today's sizes are never read from a shared run. Both areas
 * of a round come from the board that was dealt; a run saved without the reference areas
 * prints its rows without the two lines on the relation.
 */
export function RunDetail({ run }: RunDetailProps) {
  const json = run.resultJson ?? {};
  const targets = strings(json.targets);
  const references = strings(json.references);
  const points = numbers(json.points);
  if (json.v !== 1 || !targets || !references || !points || targets.length !== references.length || points.length !== targets.length) return null;
  const weights = numbers(json.weights);
  const guesses = numbers(json.guesses);
  const areas = numbers(json.areas);
  const referenceAreas = numbers(json.referenceAreas);
  const total = typeof json.total === "number" ? json.total : null;
  const name = (iso3: string) => getCountryByIso3(iso3)?.displayName ?? iso3;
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
        {targets.map((iso3, i) => {
          const reference = references[i];
          const called = calledName(reference, name(reference));
          const weight = weights?.[i] ?? 1;
          const guess = guesses?.[i];
          const area = areas?.[i];
          const referenceArea = referenceAreas?.[i];
          const related = guess !== undefined && Number.isInteger(guess) && area !== undefined && area > 0 && referenceArea !== undefined && referenceArea > 0;
          const ratio = related ? area / referenceArea : 1;
          return (
            <div key={`${iso3}-${i}`} className="rrow su-run">
              <span className="nm">
                {name(iso3)}
                <small className="t-meta">next to {heldName(called)}</small>
                {related ? <small className="t-meta">Guess: {guessLine(heldName(called), guess)}</small> : null}
                {related ? <small className="t-meta">True: {formatArea(area)}, {ratio >= 1 ? `${timesWord(ratio)} ${heldName(called)}` : `${sentenceStart(heldName(called))} is ${timesWord(1 / ratio)} as big`}</small> : null}
              </span>
              <span className={`v t-meta num ${pointsTone(points[i]) === "bad" ? "bad" : "mute"}`}>{points[i] * weight} of {100 * weight}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
