import { Borders, Land } from "@/games/_shared/map-defs";
import { pathBox } from "@/games/_shared/map-view";
import { useLocale, useText } from "@/i18n/context";
import type { Localized } from "@/i18n/locale";
import { projectPoint } from "@/lib/game-logic/map-projection";
import type { PinpointReveal } from "@/lib/game-logic/pinpoint/engine";
import { Flag } from "@/ui/flag";
import { km } from "./text";
import "@/games/games.css";

const TEXT: Localized<{ inside: string; away: (distance: string) => string; nearer: (n: number) => string; double: string }> = {
  en: { inside: "inside", away: distance => `${distance} away`, nearer: n => `${n} ${n === 1 ? "country" : "countries"} nearer`, double: "counted double" },
  de: { inside: "im Land", away: distance => `${distance} daneben`, nearer: n => `${n === 1 ? "1 Land" : `${n} Länder`} näher`, double: "zählte doppelt" },
};

/** The five places on one world map: each country in colour with its number, your pin, and the way from the pin to the country. */
export function PlacesMap({ results, label }: { results: readonly PinpointReveal[]; label: string }) {
  return <svg className="pp-places" viewBox="0 0 720 300" role="img" aria-label={label}>
    <Land className="map-land pp-ground" /><Borders />
    {results.map(r => <path key={`land-${r.iso3}`} className="pp-answer" d={r.path} vectorEffect="non-scaling-stroke" />)}
    {results.map((r, i) => {
      const pin = projectPoint(r), near = projectPoint(r.nearest), box = pathBox(r.path);
      const centre = box ? { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 } : near;
      // The number stands beside a country too small to carry it.
      const small = !box || Math.max(box.maxX - box.minX, box.maxY - box.minY) < 14;
      return <g key={`pin-${r.iso3}`}>
        {!r.inside && Math.abs(pin.x - near.x) < 360 ? <line className="pp-route" x1={pin.x} y1={pin.y} x2={near.x} y2={near.y} vectorEffect="non-scaling-stroke" /> : null}
        {small ? <circle className="pp-place-dot" cx={centre.x} cy={centre.y} r="5" vectorEffect="non-scaling-stroke" /> : null}
        <circle className="pp-place-pin" cx={pin.x} cy={pin.y} r="3.5" vectorEffect="non-scaling-stroke" />
        <text className="pp-place-number" x={centre.x + (small ? 11 : 0)} y={centre.y + 6} textAnchor="middle">{i + 1}</text>
      </g>;
    })}
  </svg>;
}

/** Five rows: the country, how far the pin was, what was nearer, the points. */
export function PinReview({ results }: { results: readonly PinpointReveal[] }) {
  const t = useText(TEXT), locale = useLocale();
  return <div className="rrows t-row pp-review">
    {results.map((r, i) => <div className="rrow" key={r.iso3}>
      <span className="num">{i + 1}</span>
      <span className="nm pp-review-name"><Flag iso2={r.iso2} size="xs" alt="" /><span><b>{r.name}</b>
        <small>{[r.inside ? t.inside : t.away(km(r.distanceKm, locale)), r.cost > 0 ? t.nearer(r.away) : null, i === results.length - 1 && results.length === 5 ? t.double : null].filter(Boolean).join(" · ")}</small></span></span>
      <b className="v t-score num">{r.points}</b>
    </div>)}
  </div>;
}
