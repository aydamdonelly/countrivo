// Centroids from Natural Earth 1:50m (world-atlas 2), the atlas the map games draw.
// Used by fetch-centroids.ts for sovereign states the gavinr CSV leaves out (Taiwan).
// Each centroid is the area-weighted centre of the country's largest polygon, so outlying
// islands do not pull it into the sea.
import { geoArea, geoCentroid } from 'd3-geo';
import { feature } from 'topojson-client';

/** @param {string[]} names Natural Earth names. @returns {Promise<Map<string, [number, number]>>} name to [lat, lng]. */
export async function naturalEarthCentroids(names) {
  const response = await fetch('https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json');
  if (!response.ok) throw new Error(`Atlas download failed: ${response.status}`);
  const topo = await response.json();
  const wanted = new Set(names);
  const out = new Map();
  for (const f of feature(topo, topo.objects.countries).features) {
    if (!wanted.has(f.properties.name)) continue;
    const polygons = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    const largest = polygons.map((coordinates) => ({ type: 'Polygon', coordinates })).sort((a, b) => geoArea(b) - geoArea(a))[0];
    const [lng, lat] = geoCentroid(largest);
    out.set(f.properties.name, [Number(lat.toFixed(3)), Number(lng.toFixed(3))]);
  }
  return out;
}
