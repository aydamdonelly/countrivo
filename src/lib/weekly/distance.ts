/* This week's place: how far a pin is from the place. Pure. */

export interface LatLon { lat: number; lon: number }

const RADIANS = Math.PI / 180;
/** Mean radius of the Earth in km (IUGG). */
const EARTH_KM = 6371.0088;

/** A pin the map can make: finite, inside the world. */
export function isPin(lat: unknown, lon: unknown): boolean {
  return typeof lat === "number" && typeof lon === "number" && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
}

/** Great-circle distance in km. */
export function distanceKm(a: LatLon, b: LatLon): number {
  const dLat = (b.lat - a.lat) * RADIANS, dLon = (b.lon - a.lon) * RADIANS;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RADIANS) * Math.cos(b.lat * RADIANS) * Math.sin(dLon / 2) ** 2;
  return EARTH_KM * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The distance as it is told: whole km, and never 0 for a pin that is not exactly on the place. */
export function shownKm(km: number): number {
  return km < 1 ? (km > 0 ? 1 : 0) : Math.round(km);
}

/** Within this many km the pin counts as on the spot: the place itself is larger than a point. */
export const ON_THE_SPOT_KM = 25;

/**
 * Whether a pin this far from the stored point counts as on the spot. A place wider than the default (an atoll, a
 * national park, a long lake) carries its own radius in the content file; the distance is judged as it is told.
 */
export function onTheSpot(km: number, spotKm: number = ON_THE_SPOT_KM): boolean {
  return shownKm(km) <= Math.max(ON_THE_SPOT_KM, spotKm);
}
