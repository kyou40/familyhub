import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { rpc, unwrap } from '@/lib/rpc';
import type { LogRow, ReminderRow, Visibility } from './selectors';
import type { ReminderPayload } from './schema';

/** Every reminder the member may read (RLS, FR-045). */
export function useReminders() {
  return useQuery({
    queryKey: ['reminders'],
    queryFn: async () =>
      unwrap(await supabase.from('reminders').select('*').order('starts_at')) as ReminderRow[],
  });
}

/** Occurrence logs since `sinceIso` (the panel uses the last 8 days). */
export function useReminderLogs(sinceIso: string) {
  return useQuery({
    queryKey: ['reminder_logs', sinceIso],
    queryFn: async () =>
      unwrap(
        await supabase.from('reminder_logs').select('*').gte('scheduled_for', sinceIso).order('scheduled_for'),
      ) as LogRow[],
  });
}

export const createReminder = (payload: ReminderPayload, suggestionId?: string) =>
  rpc<ReminderRow>('create_reminder', { p_reminder: payload, p_suggestion_id: suggestionId ?? null });

export const updateReminder = (id: string, payload: ReminderPayload, ifUpdatedAt: string) =>
  rpc<ReminderRow>('update_reminder', { p_id: id, p_reminder: payload, p_if_updated_at: ifUpdatedAt });

export const setReminderVisibility = (id: string, visibility: Visibility) =>
  rpc<ReminderRow>('set_reminder_visibility', { p_id: id, p_visibility: visibility });

export const actOnOccurrence = (logId: string, action: 'done' | 'skip') =>
  rpc<{ log: LogRow; already_recorded: boolean }>('act_on_occurrence', { p_log_id: logId, p_action: action });

/** DEC-39: for an occurrence the Scheduler has not logged yet (it logs one when it falls due). */
export const actOnOccurrenceAt = (reminderId: string, at: string, action: 'done' | 'skip') =>
  rpc<{ log: LogRow; already_recorded: boolean }>('act_on_occurrence_at', { p_reminder: reminderId, p_at: at, p_action: action });

export const clearDone = () => rpc<number>('clear_done');

export async function deleteReminder(id: string): Promise<void> {
  unwrap(await supabase.from('reminders').delete().eq('id', id));
}
