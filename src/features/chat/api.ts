import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { invokeFunction, rpc, unwrap } from '@/lib/rpc';
import { LIMITS } from '@shared/limits';

export type ChatMessage = {
  id: string;
  family_id: string;
  kind: 'message' | 'system';
  body: string | null;
  author_id: string | null;
  /** Posted by FamilyHub AI in answer to an @AI request (DEC-25). */
  ai?: boolean;
  pinned: boolean;
  pinned_at: string | null;
  created_at: string;
  deleted_at: string | null;
  /** When its author last edited the words (DEC-56). */
  edited_at?: string | null;
  /** Who deleted it (DEC-53): its author, or another member. */
  deleted_by?: string | null;
  reply_to_id: string | null;
  voice_path?: string | null;
  voice_ms?: number | null;
  /** The words of a voice message, written by the server (DEC-24). */
  voice_text?: string | null;
  /** Members @mentioned in the message (DEC-22). */
  mentions?: string[];
  /** A shared location (DEC-23). */
  loc_lat?: number | null;
  loc_lng?: number | null;
  loc_label?: string | null;
  /** A photo (DEC-23): files in the chat-photo bucket. */
  photo_path?: string | null;
  photo_thumb_path?: string | null;
  photo_w?: number | null;
  photo_h?: number | null;
  /** A video (DEC-25): the file and its poster in the chat-video bucket. */
  video_path?: string | null;
  video_thumb_path?: string | null;
  video_ms?: number | null;
  video_w?: number | null;
  video_h?: number | null;
};

const COLUMNS =
  'id,family_id,kind,body,author_id,pinned,pinned_at,created_at,deleted_at,deleted_by,edited_at,reply_to_id,voice_path,voice_ms,mentions,loc_lat,loc_lng,loc_label,photo_path,photo_thumb_path,photo_w,photo_h,voice_text,ai,video_path,video_thumb_path,video_ms,video_w,video_h';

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

export async function sendMessage(
  familyId: string,
  body: string,
  replyTo?: string | null,
  mentions: string[] = [],
): Promise<void> {
  unwrap(
    await supabase
      .from('chat_messages')
      .insert({ family_id: familyId, body, reply_to_id: replyTo ?? null, mentions }),
  );
}

/** Posts my location in the chat, as a reply when it answers a question (DEC-23). */
export async function sendLocationMessage(
  familyId: string,
  spot: { lat: number; lng: number; label: string },
  replyTo?: string | null,
): Promise<void> {
  unwrap(
    await supabase.from('chat_messages').insert({
      family_id: familyId,
      loc_lat: spot.lat,
      loc_lng: spot.lng,
      loc_label: spot.label,
      reply_to_id: replyTo ?? null,
    }),
  );
}

/** One message by id (a quoted message that is not on a loaded page). */
export function useMessage(id: string | null) {
  return useQuery({
    queryKey: ['chat_messages', 'one', id],
    enabled: Boolean(id),
    staleTime: 60_000,
    queryFn: async () =>
      unwrap(await supabase.from('chat_messages').select(COLUMNS).eq('id', id!).maybeSingle()) as ChatMessage | null,
  });
}

export type ChatRead = { user_id: string; last_read_at: string };

/** How far every member of my family has read: drives the seen ticks (DEC-21). */
export function useReads() {
  return useQuery({
    queryKey: ['chat_reads', 'family'],
    queryFn: async () =>
      unwrap(await supabase.from('chat_reads').select('user_id,last_read_at')) as ChatRead[],
  });
}

export const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'] as const;
export type Reaction = { message_id: string; user_id: string; emoji: string };

export function useReactions() {
  return useQuery({
    queryKey: ['chat_reactions'],
    queryFn: async () =>
      unwrap(await supabase.from('chat_reactions').select('message_id,user_id,emoji')) as Reaction[],
  });
}

export function setReaction(messageId: string, emoji: string | null) {
  return rpc<string | null>('set_reaction', { p_message: messageId, p_emoji: emoji });
}

export function useStars() {
  return useQuery({
    queryKey: ['chat_stars'],
    queryFn: async () =>
      unwrap(await supabase.from('chat_stars').select('message_id,created_at').order('created_at', { ascending: false })) as {
        message_id: string;
        created_at: string;
      }[],
  });
}

/** Starred messages with their text, newest star first. */
export function useStarredMessages(enabled: boolean) {
  const stars = useStars();
  const ids = (stars.data ?? []).map((s) => s.message_id);
  return useQuery({
    queryKey: ['chat_messages', 'starred', ids],
    enabled: enabled && ids.length > 0,
    queryFn: async () => {
      const rows = unwrap(await supabase.from('chat_messages').select(COLUMNS).in('id', ids)) as ChatMessage[];
      return ids.map((id) => rows.find((r) => r.id === id)).filter((r): r is ChatMessage => Boolean(r));
    },
  });
}

export function toggleStar(messageId: string) {
  return rpc<boolean>('toggle_star', { p_message: messageId });
}

export const TRANSLATE_TARGETS = ['en', 'ms', 'zh', 'ta'] as const;
export type TranslateTarget = (typeof TRANSLATE_TARGETS)[number];

/** Voice to text on demand; the transcript is also stored on the message (DEC-24). */
export function transcribeMessage(messageId: string) {
  return invokeFunction<{ text: string }>('transcribe', { message_id: messageId });
}

export function translateMessage(messageId: string, target: TranslateTarget) {
  return invokeFunction<{ text: string; target: TranslateTarget }>('translate', { message_id: messageId, target });
}

export function deleteMessage(id: string) {
  return rpc<void>('delete_message', { p_id: id });
}

/** The author changes the words of their message (DEC-56); the AI checks them again. */
export function editMessage(id: string, body: string) {
  return rpc<void>('edit_message', { p_id: id, p_body: body });
}

export function setPin(id: string, pinned: boolean, unpinId?: string) {
  return rpc<ChatMessage>('set_pin', { p_id: id, p_pinned: pinned, p_unpin_id: unpinId ?? null });
}

export function markRead(upTo: string) {
  return rpc<void>('mark_chat_read', { p_up_to: upTo });
}
