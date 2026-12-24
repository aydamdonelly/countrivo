import type { Locale } from "@/i18n/locale";
import { areaForStep } from "@/lib/game-logic/size-up/rules";
import type { SizeUpView } from "@/lib/game-logic/size-up/view";
import { SIZE_WORDS, gapOf, gapText, held } from "@/lib/game-logic/size-up/words";
import { Flag } from "@/ui/flag";
import { Link } from "@/ui/link";
import { pointsTone } from "./format";
import "@/games/games.css";

const BESIDE: Readonly<Record<Locale, string>> = { en: "next to", de: "neben" };

/**
 * The answers review inside the result: one row per pair with the country that was sized, the
 * one it stood beside, how far the guess was off, the fact and the points it earned (the last pair
 * doubled). Each row leads to the country page. It renders the view's history and nothing else.
 */
export function Review({ view, locale }: { view: SizeUpView; locale: Locale }) {
  const t = SIZE_WORDS[locale];
  return (
    <ol className="rrows t-row su-review">
      {view.history.map((row, i) => (
        <li key={`${i}:${row.target.iso2}`}>
          <Link href={`/countries/${row.target.slug}`} className="rrow su-review-row">
            <Flag iso2={row.target.iso2} size="xs" alt="" />
            <span className="nm">
              <span className="su-review-name">{row.target.name}</span> <small className="su-review-beside t-meta">{BESIDE[locale]} {held(row.reference.beside)}</small>
              <small className="t-meta"><b>{gapText(gapOf(areaForStep(row.reference.area, row.guess), row.target.area), locale)}.</b> {row.fact}</small>
            </span>
            {/* the points as the review rows of the other dailies print them: one quiet line, ember when the round went wrong */}
            <span className={`v t-meta num ${pointsTone(row.points) === "bad" ? "bad" : "mute"}`}>
              {row.points * row.weight} {t.of(100 * row.weight)}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
