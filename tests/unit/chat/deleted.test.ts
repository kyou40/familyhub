import { describe, expect, it } from 'vitest';
import { deletionOf } from '@/features/chat/deleted';

// DEC-53: a message its author deleted leaves the chat for everyone; one deleted by
// someone else stays as "Message deleted by …".
const m = (deleted_at: string | null, author_id: string | null, deleted_by: string | null) => ({ deleted_at, author_id, deleted_by });

describe('deletionOf (DEC-53)', () => {
  it('a message that is not deleted shows as it is', () => {
    expect(deletionOf(m(null, 'mum', null))).toBe('none');
  });
  it('a message its author deleted is gone, for everyone', () => {
    expect(deletionOf(m('2026-12-07T12:00:00Z', 'mum', 'mum'))).toBe('gone');
  });
  it('a message someone else deleted names who deleted it', () => {
    expect(deletionOf(m('2026-12-07T12:00:00Z', 'mum', 'dad'))).toEqual({ by: 'dad' });
  });
  it('a deleted message whose deleter has left says only Message deleted', () => {
    expect(deletionOf(m('2026-12-07T12:00:00Z', 'mum', null))).toEqual({ by: null });
  });
  it('a message from a former member that they deleted is gone', () => {
    expect(deletionOf(m('2026-12-07T12:00:00Z', null, null))).toBe('gone');
  });
});
