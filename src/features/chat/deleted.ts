import type { ChatMessage } from './api';

/**
 * DEC-53: what a deleted message leaves behind. Deleted by its own author: nothing, for
 * everyone ('gone'). Deleted by someone else: "Message deleted by …" (by is null when the
 * one who deleted it has left the family).
 */
export type Deletion = 'none' | 'gone' | { by: string | null };

export function deletionOf(m: Pick<ChatMessage, 'deleted_at' | 'author_id' | 'deleted_by'>): Deletion {
  if (!m.deleted_at) return 'none';
  const by = m.deleted_by ?? null;
  return by === m.author_id ? 'gone' : { by };
}
