/**
 * Delivery ETA = prep time + distance-based travel time.
 * travel = 5 min pickup + road distance / city speed.
 * Road distance ~ straight-line (haversine) x 1.3; city speed 25 km/h.
 */
export const PICKUP_MINUTES = 5;
export const ROAD_FACTOR = 1.3;
export const CITY_SPEED_KMH = 25;

export type LatLng = { lat: number; lng: number };

export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function travelMinutes(from: LatLng, to: LatLng): number {
  const km = haversineKm(from, to);
  return Math.ceil(PICKUP_MINUTES + ((km * ROAD_FACTOR) / CITY_SPEED_KMH) * 60);
}

export function etaMinutes(prepMinutes: number, restaurant: LatLng, user: LatLng): number {
  return prepMinutes + travelMinutes(restaurant, user);
}

/** An order is ready when its slowest dish is ready. */
export function orderPrepMinutes(prepMinutesPerLine: readonly number[]): number {
  return prepMinutesPerLine.length ? Math.max(...prepMinutesPerLine) : 0;
}
