import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { rpc, unwrap } from '@/lib/rpc';

export type LocationViewer = { owner_id: string; viewer_id: string };
export type LocationShare = {
  user_id: string;
  family_id: string;
  lat: number;
  lng: number;
  accuracy_m: number;
  updated_at: string;
  expires_at: string | null;
  started_at: string;
};
export type Duration = '1h' | '4h' | 'midnight' | 'until_stopped';

/** Who can see my location while I share it (D.7). */
export function useMyViewers(meId: string) {
  return useQuery({
    queryKey: ['location', 'viewers', meId],
    queryFn: async () =>
      unwrap(await supabase.from('location_viewers').select('owner_id, viewer_id').eq('owner_id', meId)) as LocationViewer[],
  });
}

/** Every share I may read: my own and those whose owners chose me (FR-084, RLS). */
export function useShares() {
  return useQuery({
    queryKey: ['location', 'shares'],
    queryFn: async () => unwrap(await supabase.from('location_shares').select('*')) as LocationShare[],
    refetchInterval: 60_000,
  });
}

export const setLocationViewers = (viewerIds: string[]) =>
  rpc<void>('set_location_viewers', { p_viewer_ids: viewerIds });

export const startShare = (viewerIds: string[], duration: Duration, pos: GeolocationPosition) =>
  rpc<LocationShare>('start_location_share', {
    p_viewer_ids: viewerIds,
    p_duration: duration,
    p_lat: pos.coords.latitude,
    p_lng: pos.coords.longitude,
    p_accuracy: Math.round(pos.coords.accuracy),
  });

export const updateLocation = (pos: GeolocationPosition) =>
  rpc<void>('update_location', {
    p_lat: pos.coords.latitude,
    p_lng: pos.coords.longitude,
    p_accuracy: Math.round(pos.coords.accuracy),
  });

export const stopShare = () => rpc<void>('stop_location_share');

/** One position, with the E.7 reasons when it cannot be read. */
export function currentPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('unavailable'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      resolve,
      (e) => reject(new Error(e.code === e.PERMISSION_DENIED ? 'denied' : 'unavailable')),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    );
  });
}
