import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { rpc, unwrap } from '@/lib/rpc';
import type { EventRow } from './expand';
import type { EventPayload } from './schema';

/** Every family event with its participants; families are small, so the client expands repeats. */
export function useEvents() {
  return useQuery({
    queryKey: ['events'],
    queryFn: async () =>
      unwrap(
        await supabase.from('events').select('*, event_participants(user_id)').order('created_at'),
      ) as EventRow[],
  });
}

export function createEvent(
  payload: EventPayload,
  participantIds: string[],
  suggestionId?: string,
) {
  return rpc<EventRow>('create_event', {
    p_event: payload,
    p_participant_ids: participantIds,
    p_suggestion_id: suggestionId ?? null,
  });
}

export function updateEvent(
  id: string,
  payload: EventPayload,
  participantIds: string[],
  ifUpdatedAt: string,
) {
  return rpc<EventRow>('update_event', {
    p_id: id,
    p_event: payload,
    p_participant_ids: participantIds,
    p_if_updated_at: ifUpdatedAt,
  });
}

export async function deleteEvent(id: string): Promise<void> {
  unwrap(await supabase.from('events').delete().eq('id', id));
}
