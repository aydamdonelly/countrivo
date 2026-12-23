import { getCountryByIso3 } from "@/lib/data/countries";
import type { RunDetailProps } from "@/games/types";

function strings(v: unknown): string[] | null {
  return Array.isArray(v) && v.every((s) => typeof s === "string") ? v : null;
}

function numbers(v: unknown): number[] | null {
  return Array.isArray(v) && v.every((n) => typeof n === "number" && Number.isFinite(n)) ? v : null;
}

/**
 * The rows behind a saved Size Up run. The saved resultJson is
 * `{ v: 1, total, points, weights, guesses, references, targets, areas }`: one row per round with
 * the target, the reference it stood beside and the points (the last doubled). Practice boards
 * are never shared with anyone else, so naming the countries spoils nothing.
 */
export function RunDetail({ run }: RunDetailProps) {
  const json = run.resultJson ?? {};
  const targets = strings(json.targets);
  const references = strings(json.references);
  const points = numbers(json.points);
  const weights = numbers(json.weights);
  if (!targets || !references || !points || targets.length !== references.length || points.length !== targets.length) return null;
  const name = (iso3: string) => getCountryByIso3(iso3)?.displayName ?? iso3;
  return (
    <div className="rrows t-row">
      {targets.map((iso3, i) => (
        <div key={`${iso3}-${i}`} className="rrow" style={{ gridTemplateColumns: "1fr auto" }}>
          <span className="nm">{name(iso3)}<small className="t-meta">beside {name(references[i])}</small></span>
          <b className="v t-body">{points[i] * (weights?.[i] ?? 1)}</b>
        </div>
      ))}
    </div>
  );
}
