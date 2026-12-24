import { cabinetMap } from "@/lib/data/draft-map";

interface DraftMapProps {
  /** The countries that gave a cabinet its people, by ISO 3166-1 alpha-3. */
  countries: readonly string[];
  /** What the picture is called for a screen reader, in the reader's language. */
  label: string;
}

/**
 * The world with the countries of a cabinet in ink. The shapes lie in a file that is fetched when a result is told and
 * kept from then on. The 22 states smaller than a pixel at this scale (the Caribbean and Pacific micro-states, Malta,
 * Monaco, San Marino, the Vatican) have no shape there: a `<use>` that finds nothing draws nothing, and their name
 * stands under the map like every other.
 */
export function DraftMap({ countries, label }: DraftMapProps) {
  const shape = (id: string) => `${cabinetMap.file}#${id}`;
  return <svg className="dr-map" viewBox={cabinetMap.viewBox} preserveAspectRatio="xMidYMid meet" role="img" aria-label={label}>
    <use className="dr-map-land" href={shape("land")} xlinkHref={shape("land")} fill="var(--color-wait)" />
    {countries.map(iso3 => <use className="dr-map-taken" key={iso3} href={shape(iso3)} xlinkHref={shape(iso3)} fill="var(--color-ink)" />)}
  </svg>;
}
