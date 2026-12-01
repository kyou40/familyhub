import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { rpc, unwrap } from '@/lib/rpc';

export type LocationViewer = { owner_id: string; viewer_id: string };

/** Who can see my location while I share it (D.7). */
export function useMyViewers(meId: string) {
  return useQuery({
    queryKey: ['location', 'viewers', meId],
    queryFn: async () =>
      unwrap(await supabase.from('location_viewers').select('owner_id, viewer_id').eq('owner_id', meId)) as LocationViewer[],
  });
}

export const setLocationViewers = (viewerIds: string[]) =>
  rpc<void>('set_location_viewers', { p_viewer_ids: viewerIds });
