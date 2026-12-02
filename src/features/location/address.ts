// One-line addresses for shared locations (DEC-23). The position is looked up with
// OpenStreetMap's Nominatim only after the member chooses to share it.

export type NominatimAddress = Partial<
  Record<
    | 'house_number'
    | 'road'
    | 'pedestrian'
    | 'neighbourhood'
    | 'suburb'
    | 'quarter'
    | 'village'
    | 'town'
    | 'city'
    | 'municipality'
    | 'county'
    | 'state'
    | 'amenity'
    | 'building'
    | 'shop',
    string
  >
>;

/** "Jalan Ampang, Kuala Lumpur": a place or street, then the area or town. */
export function simplestAddress(a: NominatimAddress | null | undefined, lat: number, lng: number): string {
  const fallback = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  if (!a) return fallback;
  const place = a.amenity ?? a.shop ?? a.building ?? a.road ?? a.pedestrian ?? a.neighbourhood ?? a.suburb ?? null;
  const area = a.suburb ?? a.neighbourhood ?? a.quarter ?? a.village ?? a.town ?? a.city ?? a.municipality ?? null;
  const town = a.city ?? a.town ?? a.village ?? a.municipality ?? a.county ?? a.state ?? null;
  const parts: string[] = [];
  for (const p of [place, area !== place ? area : null, town]) {
    if (p && !parts.includes(p)) parts.push(p);
  }
  const line = parts.slice(0, 2).join(', ');
  return line ? line.slice(0, 200) : fallback;
}

export async function reverseGeocode(lat: number, lng: number, signal?: AbortSignal): Promise<string> {
  const url = new URL('https://nominatim.openstreetmap.org/reverse');
  url.search = new URLSearchParams({
    format: 'jsonv2',
    lat: String(lat),
    lon: String(lng),
    zoom: '17',
    addressdetails: '1',
    'accept-language': 'en',
  }).toString();
  try {
    const res = await fetch(url, { signal: signal ?? AbortSignal.timeout(6000) });
    if (!res.ok) return simplestAddress(null, lat, lng);
    const body = (await res.json()) as { address?: NominatimAddress };
    return simplestAddress(body.address, lat, lng);
  } catch {
    return simplestAddress(null, lat, lng);
  }
}

/** Opens the position in the phone's maps app (Google Maps link works everywhere). */
export const mapsLink = (lat: number, lng: number) =>
  `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;
