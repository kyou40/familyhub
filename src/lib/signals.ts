import { useEffect } from 'react';
import { useQueryClient, type QueryClient, type QueryKey } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { setConnectionState } from '@/lib/connection';

/**
 * Live updates (spec H.5): the database sends content-free signals
 * ({table, op}) to private channels family:<id> and user:<id>. On a signal
 * the app refetches the affected queries through row-level security.
 */
export const SIGNAL_KEYS: Record<string, QueryKey[]> = {
  chat_messages: [['chat_messages'], ['chat_unread']],
  chat_reads: [['chat_unread'], ['chat_reads', 'family']],
  chat_reactions: [['chat_reactions']],
  chat_stars: [['chat_stars'], ['chat_messages', 'starred']],
  reminders: [['reminders'], ['reminder_logs']],
  reminder_logs: [['reminders'], ['reminder_logs']],
  reminder_tear_offs: [['reminder_tear_offs']],
  events: [['events']],
  event_participants: [['events']],
  ai_suggestions: [['ai_suggestions']],
  families: [['families'], ['family_members'], ['me']],
  family_members: [['families'], ['family_members'], ['me']],
  invites: [['invites']],
  notifications: [['notifications']],
  profiles: [['me']],
  location_shares: [['location']],
  location_viewers: [['location']],
  album_photos: [['album_photos']],
  album_folders: [['album_folders']],
  family_places: [['family_places']],
  family_vault_items: [['family_vault_items']],
  device_finds: [['device_finds'], ['findable_devices']],
};

export const POLL_INTERVAL_MS = 30_000;

export function handleSignal(qc: QueryClient, payload: { table?: string } | undefined): void {
  const keys = (payload?.table && SIGNAL_KEYS[payload.table]) || [];
  for (const queryKey of keys) void qc.invalidateQueries({ queryKey });
}

function setPolling(qc: QueryClient, on: boolean): void {
  const current = qc.getDefaultOptions();
  qc.setDefaultOptions({
    ...current,
    queries: { ...current.queries, refetchInterval: on ? POLL_INTERVAL_MS : false },
  });
}

export function useLiveSignals(familyId: string | null, userId: string | null): void {
  const qc = useQueryClient();

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const subscribed: ReturnType<typeof supabase.channel>[] = [];
    const down = new Set<string>();

    const onStatus = (topic: string) => (status: string) => {
      const wasReconnecting = down.size > 0;
      if (status === 'SUBSCRIBED') down.delete(topic);
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        down.add(topic);
      } else return;
      const reconnecting = down.size > 0;
      setConnectionState(reconnecting ? 'reconnecting' : 'connected');
      setPolling(qc, reconnecting); // NFR-13: refresh every 30 s while live updates are down
      if (wasReconnecting && !reconnecting) {
        // Catch up on anything missed while disconnected.
        void qc.invalidateQueries();
      }
    };

    void (async () => {
      await supabase.realtime.setAuth();
      if (cancelled) return;
      const topics = [familyId ? `family:${familyId}` : null, `user:${userId}`].filter(
        (t): t is string => Boolean(t),
      );
      for (const topic of topics) {
        const channel = supabase
          .channel(topic, { config: { private: true } })
          .on('broadcast', { event: 'change' }, (msg: { payload?: { table?: string } }) =>
            handleSignal(qc, msg.payload),
          )
          .subscribe(onStatus(topic));
        subscribed.push(channel);
      }
    })();

    return () => {
      cancelled = true;
      for (const ch of subscribed) void supabase.removeChannel(ch);
      setConnectionState('connected');
    };
  }, [familyId, userId, qc]);
}
