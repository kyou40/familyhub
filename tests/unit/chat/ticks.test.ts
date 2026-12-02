import { describe, expect, it } from 'vitest';
import { seenBy, tickState } from '@/features/chat/ticks';

const msg = { created_at: '2026-12-02T10:00:00Z' };
const members = ['me', 'dad', 'kid'];

describe('message ticks', () => {
  it('shows one tick while the message is still sending', () => {
    expect(tickState({ ...msg, pending: true }, 'me', members, [])).toBe('sending');
  });

  it('shows two grey ticks once saved, until every other member has read it', () => {
    expect(tickState(msg, 'me', members, [])).toBe('sent');
    expect(
      tickState(msg, 'me', members, [{ user_id: 'dad', last_read_at: '2026-12-02T10:01:00Z' }]),
    ).toBe('sent');
    expect(
      tickState(msg, 'me', members, [
        { user_id: 'dad', last_read_at: '2026-12-02T10:01:00Z' },
        { user_id: 'kid', last_read_at: '2026-12-02T09:59:00Z' },
      ]),
    ).toBe('sent');
  });

  it('turns blue when everyone else has read up to the message', () => {
    expect(
      tickState(msg, 'me', members, [
        { user_id: 'dad', last_read_at: '2026-12-02T10:00:00Z' },
        { user_id: 'kid', last_read_at: '2026-12-02T10:05:00Z' },
        { user_id: 'me', last_read_at: '2026-12-01T00:00:00Z' },
      ]),
    ).toBe('seen');
  });

  it('stays grey in a family of one', () => {
    expect(tickState(msg, 'me', ['me'], [])).toBe('sent');
  });

  it('names who has seen it', () => {
    const reads = [
      { user_id: 'dad', last_read_at: '2026-12-02T10:01:00Z' },
      { user_id: 'kid', last_read_at: '2026-12-02T09:00:00Z' },
    ];
    expect(seenBy(msg.created_at, 'me', reads, (id) => id.toUpperCase())).toEqual(['DAD']);
  });
});
