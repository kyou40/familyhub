import { renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

type Handler = (msg: { payload: { table: string; op: string } }) => void;
const channels: { topic: string; handler?: Handler; status?: (s: string) => void }[] = [];

vi.mock('@/lib/supabase', () => ({
  supabase: {
    realtime: { setAuth: vi.fn(async () => {}) },
    channel: (topic: string) => {
      const entry: (typeof channels)[number] = { topic };
      channels.push(entry);
      const ch = {
        on: (_type: string, _filter: unknown, h: Handler) => {
          entry.handler = h;
          return ch;
        },
        subscribe: (cb: (s: string) => void) => {
          entry.status = cb;
          cb('SUBSCRIBED');
          return ch;
        },
      };
      return ch;
    },
    removeChannel: vi.fn(),
  },
}));

import { SIGNAL_KEYS, useLiveSignals } from '@/lib/signals';
import { getConnectionState } from '@/lib/connection';

describe('useLiveSignals', () => {
  beforeEach(() => {
    channels.length = 0;
  });

  it('maps every signalling table to query keys', () => {
    expect(SIGNAL_KEYS.reminders).toEqual([['reminders'], ['reminder_logs']]);
    expect(SIGNAL_KEYS.chat_messages).toEqual([['chat_messages'], ['chat_unread']]);
  });

  it('invalidates exactly the mapped keys on a signal', async () => {
    const qc = new QueryClient();
    const spy = vi.spyOn(qc, 'invalidateQueries');
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: qc }, children);
    renderHook(() => useLiveSignals('fam-1', 'user-1'), { wrapper });
    await vi.waitFor(() =>
      expect(channels.map((c) => c.topic)).toEqual(['family:fam-1', 'user:user-1']),
    );
    channels[0]!.handler!({ payload: { table: 'reminders', op: 'UPDATE' } });
    expect(spy.mock.calls.map((c) => c[0]?.queryKey)).toEqual([['reminders'], ['reminder_logs']]);
  });

  it('falls back to 30 s polling while the channel is down', async () => {
    const qc = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: qc }, children);
    renderHook(() => useLiveSignals('fam-1', 'user-1'), { wrapper });
    await vi.waitFor(() => expect(channels).toHaveLength(2));
    channels[0]!.status!('CHANNEL_ERROR');
    expect(getConnectionState()).toBe('reconnecting');
    expect(qc.getDefaultOptions().queries?.refetchInterval).toBe(30_000);
    channels[0]!.status!('SUBSCRIBED');
    expect(getConnectionState()).toBe('connected');
    expect(qc.getDefaultOptions().queries?.refetchInterval).toBe(false);
  });
});
