export const SERVICE_RADIUS_KM = 20;

/** GPS·지역 모두 없을 때 기본 중심 = KAIST (대전) */
export const KAIST_CENTER = {
  lat: 36.3721,
  lng: 127.3604,
  name: 'KAIST',
} as const;

/** @deprecated 이름 호환 — KAIST로 통일 */
export const SEOUL_FALLBACK = KAIST_CENTER;

export type LatLng = { lat: number; lng: number };

/** Haversine distance in kilometers */
export function distanceKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function isWithinRadius(
  point: LatLng,
  center: LatLng,
  radiusKm = SERVICE_RADIUS_KM
): boolean {
  return distanceKm(center, point) <= radiusKm;
}

export function formatDistanceKm(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)}m`;
  return `${km.toFixed(1)}km`;
}
