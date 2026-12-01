import { describe, expect, it } from 'vitest';
import { pinState } from '@/features/location/staleness';

const now = '2026-12-01T10:00:00Z';
const ago = (min: number) => new Date(Date.parse(now) - min * 60_000).toISOString();

describe('pinState (FR-085)', () => {
  it('a fresh position says Updated N minutes ago', () => {
    expect(pinState(ago(3), now)).toEqual({ stale: false, label: 'Updated 3 minutes ago' });
    expect(pinState(ago(0), now)).toEqual({ stale: false, label: 'Updated just now' });
    expect(pinState(ago(1), now)).toEqual({ stale: false, label: 'Updated 1 minute ago' });
  });
  it('over 15 minutes is stale: Last seen N minutes ago', () => {
    expect(pinState(ago(16), now)).toEqual({ stale: true, label: 'Last seen 16 minutes ago' });
    expect(pinState(ago(15), now).stale).toBe(false);
  });
});
