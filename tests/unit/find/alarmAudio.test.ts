import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { alarmAudio, resetAlarmAudio, unlockAlarmOnGesture } from '@/features/find/alarmAudio';

const made: { resume: ReturnType<typeof vi.fn> }[] = [];
class FakeAudio {
  state = 'suspended';
  resume = vi.fn(async () => {
    this.state = 'running';
  });
  constructor() {
    made.push(this);
  }
}

// DEC-63: a desktop browser only plays sound after a tap on the page, so the first tap
// anywhere in FamilyHub unlocks the alarm for a later ring.
describe('alarm audio', () => {
  beforeEach(() => {
    made.length = 0;
    resetAlarmAudio();
    vi.stubGlobal('AudioContext', FakeAudio);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('unlocks the alarm on the first tap or key press, once', async () => {
    const stop = unlockAlarmOnGesture();
    expect(made).toHaveLength(0);
    window.dispatchEvent(new Event('pointerdown'));
    window.dispatchEvent(new Event('keydown'));
    expect(made).toHaveLength(1);
    expect(made[0]!.resume).toHaveBeenCalledTimes(1);
    expect(alarmAudio()).toBe(made[0]);
    stop();
  });

  it('stops listening when switched off', () => {
    const stop = unlockAlarmOnGesture();
    stop();
    window.dispatchEvent(new Event('pointerdown'));
    expect(made).toHaveLength(0);
  });
});
