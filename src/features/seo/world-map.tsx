"use client";

import { pageAtlas } from "@/lib/data/page-atlas";

/*
 * The world map of /countries and /world-map-quiz: every outline is written into the page, so the
 * map is there in the first paint (scripts/check-seo-source.ts, step 6, says why no sprite).
 * A client component on purpose: a server component is sent twice, once as HTML and once in the
 * payload React reads the page from, and the map was the largest thing sent twice. Here the
 * outlines travel once in the HTML and once in a script the browser keeps between visits. It has
 * no state and no handlers; the links are plain anchors that work without the script.
 */
export function WorldMap({ continent }: { continent?: string }) {
  return <svg className="world-map" viewBox={pageAtlas.viewBox} aria-label="World map, choose a country" role="group">
    {Object.entries(pageAtlas.shapes).map(([iso3, path]) => {
      const [slug, name, place] = pageAtlas.places[iso3] ?? [];
      if (!slug || (continent && place !== continent)) return <path key={iso3} d={path} />;
      return <a key={iso3} href={`/countries/${slug}`} aria-label={name}><title>{name}</title><path d={path} /></a>;
    })}
    {Object.entries(pageAtlas.points).map(([iso3, point]) => {
      const [slug, name, place] = pageAtlas.places[iso3] ?? [];
      if (!slug || (continent && place !== continent)) return null;
      return <a key={iso3} href={`/countries/${slug}`} aria-label={name}><title>{name}</title><circle cx={point[0]} cy={point[1]} r={2} /></a>;
    })}
  </svg>;
}
