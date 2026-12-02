// Delivery ticks on my own messages (DEC-21):
// sending = one grey tick, sent = two grey ticks, seen = two blue ticks once every
// other current member has read up to the message.
import type { ChatRead } from './api';

export type TickState = 'sending' | 'sent' | 'seen';

export function tickState(
  message: { created_at: string; pending?: boolean },
  meId: string,
  memberIds: string[],
  reads: ChatRead[],
): TickState {
  if (message.pending) return 'sending';
  const others = memberIds.filter((id) => id !== meId);
  if (others.length === 0) return 'sent';
  const readUpTo = new Map(reads.map((r) => [r.user_id, r.last_read_at]));
  const at = Date.parse(message.created_at);
  const everyone = others.every((id) => {
    const r = readUpTo.get(id);
    return r !== undefined && Date.parse(r) >= at;
  });
  return everyone ? 'seen' : 'sent';
}

/** Names of the other members who have read the message, for the tick's label. */
export function seenBy(
  createdAt: string,
  meId: string,
  reads: ChatRead[],
  nameOf: (id: string) => string,
): string[] {
  const at = Date.parse(createdAt);
  return reads.filter((r) => r.user_id !== meId && Date.parse(r.last_read_at) >= at).map((r) => nameOf(r.user_id));
}
