import { describe, expect, it } from 'vitest';
import { showsSystemNotification } from '@/features/notifications/pushRouting';

describe('which pushes become a system notification (DEC-63)', () => {
  it('shows one when the app is not on screen', () => {
    expect(showsSystemNotification('chat', false)).toBe(true);
  });
  it('leaves it to the open app otherwise', () => {
    expect(showsSystemNotification('chat', true)).toBe(false);
    expect(showsSystemNotification(undefined, true)).toBe(false);
  });
  it('always shows Find my device, so a computer makes a sound even with the app open', () => {
    expect(showsSystemNotification('find_device', true)).toBe(true);
  });
});
