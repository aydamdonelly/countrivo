import Link from "next/link";
import { guessLine, heldName } from "@/lib/game-logic/size-up/rules";
import type { SizeUpView } from "@/lib/game-logic/size-up/view";
import { Flag } from "@/ui/flag";
import { pointsTone } from "./format";
import "./size-up.css";

/**
 * The answers review inside the result: one row per pair with the country that was sized, the
 * one it stood beside, what the player said, the fact and the points it earned (the last pair
 * doubled). Each row leads to the country page. It renders the view's history and nothing else.
 */
export function Review({ view }: { view: SizeUpView }) {
  return (
    <ol className="su-review-list">
      {view.history.map((row, i) => (
        <li key={`${i}:${row.target.name}`}>
          <Link href={`/countries/${row.target.slug}`} className="su-review-row">
            <Flag iso2={row.target.iso2} size="xs" alt="" />
            <span className="su-review-body">
              <span className="su-review-country">
                <span className="su-review-name">{row.target.name}</span> <small className="t-meta">next to {heldName(row.reference.called)}</small>
              </span>
              <span className="su-review-fact t-meta">You said {guessLine(heldName(row.reference.called), row.guess)}. {row.fact}</span>
            </span>
            {/* the points as the review rows of Flag Mixer and of the other dailies print them: one quiet line, ember when the round went wrong */}
            <span className="su-review-points t-meta num" data-tone={pointsTone(row.points)}>
              {row.points * row.weight} of {100 * row.weight}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
