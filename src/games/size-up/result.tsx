import Link from "next/link";
import { ROUND_WEIGHTS, factLine } from "@/lib/game-logic/size-up/engine";
import type { ResultProps } from "@/games/types";
import { Flag } from "@/ui/flag";
import type { SizeUpState } from "./module";
import "./size-up.css";

/**
 * Under the score: the five targets in board order, each with its fact line and its points
 * (the last doubled). Each row links to the country page.
 */
export function Result({ state }: ResultProps<SizeUpState>) {
  return (
    <section className="su-review" aria-labelledby="su-review-title">
      <h2 id="su-review-title" className="t-h3">Your five sizes</h2>
      <ol className="su-review-list">
        {state.rounds.map((round, i) => (
          <li key={round.target.iso3}>
            <Link href={`/countries/${round.target.slug}`} className="su-review-row">
              <Flag iso2={round.target.iso2} size="xs" alt="" />
              <span className="su-review-body">
                <span className="su-review-country">{round.target.name}</span>
                <span className="su-review-fact t-meta">{factLine(round)}</span>
              </span>
              <span className="su-review-points">
                {(round.points ?? 0) * ROUND_WEIGHTS[i]}
                <small>{ROUND_WEIGHTS[i] > 1 ? "of 200" : "of 100"}</small>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
