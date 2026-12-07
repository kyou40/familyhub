import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { rpc, unwrap } from '@/lib/rpc';

// The family's saved places on the shared map (DEC-25).

export const PLACE_ICONS = {
  pin: '📍',
  home: '🏠',
  school: '🏫',
  work: '💼',
  shop: '🛒',
  food: '🍽️',
  health: '🏥',
  heart: '❤️',
} as const;
export type PlaceIcon = keyof typeof PLACE_ICONS;

export type FamilyPlace = {
  id: string;
  family_id: string;
  name: string;
  icon: PlaceIcon;
  note: string | null;
  lat: number;
  lng: number;
  address: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type PlaceDraft = {
  id: string | null;
  name: string;
  icon: PlaceIcon;
  note: string;
  lat: number;
  lng: number;
  address: string | null;
};

export function usePlaces() {
  return useQuery({
    queryKey: ['family_places'],
    queryFn: async () =>
      unwrap(await supabase.from('family_places').select('*').order('name')) as FamilyPlace[],
  });
}

export const savePlace = (d: PlaceDraft) =>
  rpc<FamilyPlace>('save_place', {
    p_id: d.id,
    p_name: d.name,
    p_icon: d.icon,
    p_note: d.note,
    p_lat: d.lat,
    p_lng: d.lng,
    p_address: d.address,
  });

export const deletePlace = (id: string) => rpc<void>('delete_place', { p_id: id });

export type SearchHit = { label: string; lat: number; lng: number };

/** Address search with OpenStreetMap Nominatim, biased to Malaysia; only the typed words are sent. */
export async function searchAddress(query: string, signal?: AbortSignal): Promise<SearchHit[]> {
  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.search = new URLSearchParams({
    format: 'jsonv2',
    q: query,
    limit: '5',
    countrycodes: 'my',
    'accept-language': 'en',
  }).toString();
  const res = await fetch(url, { signal: signal ?? AbortSignal.timeout(8000) });
  if (!res.ok) return [];
  const rows = (await res.json()) as { display_name: string; lat: string; lon: string }[];
  return rows.map((r) => ({
    label: r.display_name.split(', ').slice(0, 3).join(', ').slice(0, 200),
    lat: Number(r.lat),
    lng: Number(r.lon),
  }));
}

/**
 * Find a named place: the name with its full address, the address alone, the name in its
 * area (the last two parts of the address, then its last three words), then the name alone.
 */
export async function findPlace(name: string, address: string): Promise<SearchHit | undefined> {
  const area = address.split(',').map((x) => x.trim()).filter(Boolean).slice(-2).join(', ');
  const tail = address.split(/[\s,]+/).filter(Boolean).slice(-3).join(' ');
  const tries = [
    name && address && `${name}, ${address}`,
    address,
    name && area && `${name}, ${area}`,
    name && tail && `${name}, ${tail}`,
    name,
  ].filter(Boolean) as string[];
  for (const q of tries) {
    const hit = (await searchAddress(q).catch(() => [] as SearchHit[]))[0];
    if (hit) return hit;
  }
  return undefined;
}
