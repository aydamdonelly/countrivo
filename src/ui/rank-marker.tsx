import type { Locale } from "@/i18n/locale";

function podiumPlace(rank: number | null | undefined): 1 | 2 | 3 | undefined {
  return rank === 1 || rank === 2 || rank === 3 ? rank : undefined;
}

/** Places 1 to 3 each have their own clay award; tied places share the same art. */
const MEDAL: Record<1 | 2 | 3, string> = { 1: "cl-20", 2: "cl-21", 3: "cl-22" };

/**
 * The rank cell of every leaderboard row (design pass 25 November 2026, section 4): an Erode
 * numeral, mute below the podium, then a 26 px clay medal for places 1 to 3 only. Rows stay
 * neutral; the medal alone marks the podium.
 *
 * A label on a plain span is not read out. `spoken` puts the place into the row as text only a screen reader gets,
 * for rows that do not say their place themselves (the rows of the leaderboard page carry it in their own label).
 */
export function RankMarker({ rank, className = "", locale = "en", spoken }: { rank: number | null | undefined; className?: string; locale?: Locale; spoken?: boolean }) {
  const podium = podiumPlace(rank);
  const label = rank ? `${locale === "de" ? "Platz" : "Place"} ${rank}` : locale === "de" ? "Ohne Platz" : "No place";
  return <span className={`rank-marker ${className}`} data-podium={podium} aria-label={spoken ? undefined : label}>
    {spoken ? <span className="sr-only">{label}, </span> : null}
    <span className="rank-num" aria-hidden="true">{rank ?? "–"}</span>
    {podium ? <>
      {/* eslint-disable-next-line @next/next/no-img-element -- local decorative clay award */}
      <img className="rank-medal" src={`/clay/${MEDAL[podium]}/rest.128.webp`} alt="" width={26} height={26} loading="lazy" data-medal={podium} />
    </> : null}
  </span>;
}
