/**
 * Pinpoint's round score, in a module without data so the board can explain a reveal with
 * the same arithmetic the server scored it with. Inside 25 km is a full 200. Otherwise the
 * distance alone is worth up to 170, falling to 0 at 3,000 km, and every country nearer the
 * pin than the target lowers that ceiling by 30.
 */
const PINPOINT_FULL_KM = 25;
const PINPOINT_ZERO_KM = 3000;
const PINPOINT_AWAY_COST = 30;

export function distancePoints(distanceKm: number): number {
  return distanceKm <= PINPOINT_FULL_KM ? 200 : Math.max(0, Math.round(170 * (1 - distanceKm / PINPOINT_ZERO_KM)));
}

/** The ceiling the countries nearer the pin leave: 170 less 30 for each. */
function awayCeiling(away: number): number {
  return Math.max(0, 170 - PINPOINT_AWAY_COST * away);
}

export function pinpointPoints(distanceKm: number, away: number): number {
  return distanceKm <= PINPOINT_FULL_KM ? 200 : Math.min(awayCeiling(away), distancePoints(distanceKm));
}
