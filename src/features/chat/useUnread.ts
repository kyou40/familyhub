import { useQuery } from '@tanstack/react-query';
import { rpc } from '@/lib/rpc';

/** Unread chat messages for the Home badge (FR-025). */
export function useUnreadCount(enabled = true): number {
  const q = useQuery({
    queryKey: ['chat_unread'],
    enabled,
    queryFn: () => rpc<number>('chat_unread_count'),
  });
  return q.data ?? 0;
}
