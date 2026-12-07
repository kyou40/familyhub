import { addressFromMapsUrl, coordsFromMapsUrl, nameFromMapsUrl, parseShareText, type MapsPlace } from '@shared/mapLink';
import { invokeFunction } from '@/lib/rpc';
import { findPlace } from './places';

export type SharedPlace = { name: string | null; address: string | null; lat: number | null; lng: number | null };

/**
 * A place pasted from Google Maps' Share (DEC-46): its name and address come from the
 * share text, its point from the link (a long link is read here, a short one by the
 * place-link function), else from looking the address up. Null when there is no link.
 */
export async function placeFromShare(text: string): Promise<SharedPlace | null> {
  const share = parseShareText(text);
  if (!share.url) return null;
  let found: MapsPlace | null = null;
  const point = coordsFromMapsUrl(share.url);
  if (point) found = { ...point, name: nameFromMapsUrl(share.url), address: addressFromMapsUrl(share.url) };
  else found = await invokeFunction<MapsPlace>('place-link', { url: share.url }).catch(() => null);
  const name = share.name ?? found?.name ?? null;
  // A link alone (an iPhone share) may still name the address: it is looked up when there is no point.
  const address = share.address ?? found?.address ?? null;
  if (found?.lat != null && found.lng != null) return { name, address, lat: found.lat, lng: found.lng };
  const hit = name || address ? await findPlace(name ?? '', address ?? '') : undefined;
  return { name, address, lat: hit?.lat ?? null, lng: hit?.lng ?? null };
}
