import { mediaErrorKey } from '@/features/space/media';
import { batchSignals, presenceMembers } from '@/features/space/presence';
import type { Signal, SpaceMember } from '@/features/space/mesh';

const err = (name: string) => Object.assign(new Error(name), { name });

describe('mediaErrorKey', () => {
  it.each([
    ['NotAllowedError', 'denied'],
    ['SecurityError', 'denied'],
    ['NotFoundError', 'notFound'],
    ['OverconstrainedError', 'notFound'],
    ['NotReadableError', 'busy'],
    ['AbortError', 'busy'],
    ['TypeError', 'failed'],
  ])('maps %s to %s', (name, key) => {
    expect(mediaErrorKey(err(name))).toBe(key);
  });

  it('says the browser cannot do calls when there is no media support', () => {
    expect(mediaErrorKey(new Error('unsupported'))).toBe('unsupported');
  });
});

const m = (sid: string, name: string, extra: Partial<SpaceMember> = {}): SpaceMember => ({
  sid,
  userId: `u-${sid}`,
  name,
  color: 'sky',
  muted: false,
  camera: false,
  ...extra,
});

describe('presenceMembers', () => {
  it('lists everyone in the room once, by name, ignoring anything that is not a member', () => {
    const state = {
      k1: [{ ...m('s2', 'Mum'), presence_ref: 'r1' }],
      k2: [
        { ...m('s1', 'Dad', { muted: true }), presence_ref: 'r2' },
        { ...m('s1', 'Dad', { muted: false }), presence_ref: 'r3' },
      ],
      k3: [{ presence_ref: 'r4' }],
    };
    expect(presenceMembers(state as never)).toEqual([m('s1', 'Dad'), m('s2', 'Mum')]);
  });
});

describe('batchSignals', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('sends signals made close together as one message', () => {
    const send = vi.fn();
    const push = batchSignals(send, 50);
    const s = (n: number): Signal => ({ from: 'a', to: 'b', kind: 'ice', candidate: { candidate: `c${n}` } });
    push(s(1));
    push(s(2));
    expect(send).not.toHaveBeenCalled();
    vi.advanceTimersByTime(50);
    expect(send).toHaveBeenCalledWith([s(1), s(2)]);
    push(s(3));
    vi.advanceTimersByTime(50);
    expect(send).toHaveBeenLastCalledWith([s(3)]);
  });
});
