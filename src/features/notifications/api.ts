import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { rpc, unwrap } from '@/lib/rpc';

export type NotificationItem = {
  id: string;
  type: 'reminder_due' | 'reminder_missed' | 'chat_message' | 'chat_mention' | 'event_reminder';
  title: string;
  body: string;
  target_url: string;
  created_at: string;
  read_at: string | null;
};

/** The member's notifications, newest first (FR-089), with the unread count (FR-090). */
export function useNotifications() {
  const q = useQuery({
    queryKey: ['notifications'],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('notifications')
          .select('id, type, title, body, target_url, created_at, read_at')
          .order('created_at', { ascending: false })
          .limit(100),
      ) as NotificationItem[],
  });
  const items = q.data ?? [];
  return { items, unreadCount: items.filter((n) => !n.read_at).length };
}

export async function markRead(id: string): Promise<void> {
  unwrap(await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id));
}

export const markAllRead = () => rpc<void>('mark_all_read');

export type Device = {
  id: string;
  endpoint: string;
  label: string;
  created_at: string;
  last_used_at: string | null;
  /** Find my device is on for it (DEC-29). */
  findable: boolean;
  /** Phone, tablet or computer (DEC-32); unknown for devices registered before. */
  kind: 'phone' | 'tablet' | 'computer' | null;
};

export async function listDevices(): Promise<Device[]> {
  return unwrap(
    await supabase.from('push_subscriptions').select('id, endpoint, label, created_at, last_used_at, findable, kind').order('created_at'),
  ) as Device[];
}
