import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { rpc, unwrap } from '@/lib/rpc';
import { LIMITS } from '@shared/limits';

export type ChatMessage = {
  id: string;
  family_id: string;
  kind: 'message' | 'system';
  body: string | null;
  author_id: string | null;
  pinned: boolean;
  pinned_at: string | null;
  created_at: string;
  deleted_at: string | null;
};

const COLUMNS = 'id,family_id,kind,body,author_id,pinned,pinned_at,created_at,deleted_at';

/** Pages of 30, newest first; the next page is older than the last row (FR-024). */
export function useMessages() {
  return useInfiniteQuery({
    queryKey: ['chat_messages'],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      let q = supabase
        .from('chat_messages')
        .select(COLUMNS)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(LIMITS.chatPageSize);
      if (pageParam) q = q.lt('created_at', pageParam);
      return unwrap(await q) as ChatMessage[];
    },
    getNextPageParam: (last) =>
      last.length === LIMITS.chatPageSize ? (last[last.length - 1]?.created_at ?? null) : null,
  });
}

export function usePinned() {
  return useQuery({
    queryKey: ['chat_messages', 'pinned'],
    queryFn: async () =>
      unwrap(
        await supabase.from('chat_messages').select(COLUMNS).eq('pinned', true).order('pinned_at'),
      ) as ChatMessage[],
  });
}

/** My read marker when the chat opened, for the New messages divider. */
export function useLastRead(userId: string) {
  return useQuery({
    queryKey: ['chat_reads', userId],
    staleTime: Infinity,
    queryFn: async () => {
      const row = unwrap(
        await supabase
          .from('chat_reads')
          .select('last_read_at')
          .eq('user_id', userId)
          .maybeSingle(),
      ) as { last_read_at: string } | null;
      return row?.last_read_at ?? null;
    },
  });
}

export async function sendMessage(familyId: string, body: string): Promise<void> {
  unwrap(await supabase.from('chat_messages').insert({ family_id: familyId, body }));
}

export function deleteMessage(id: string) {
  return rpc<void>('delete_message', { p_id: id });
}

export function setPin(id: string, pinned: boolean, unpinId?: string) {
  return rpc<ChatMessage>('set_pin', { p_id: id, p_pinned: pinned, p_unpin_id: unpinId ?? null });
}

export function markRead(upTo: string) {
  return rpc<void>('mark_chat_read', { p_up_to: upTo });
}
